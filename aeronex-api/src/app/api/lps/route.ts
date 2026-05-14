import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { auditSafeLpPayload } from "@/lib/lp/governance";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  // Broker realm sees only LPs bound to their tenant; InfraOS sees full catalog.
  if (ctx.realm === "BROKER" && ctx.tenantId) {
    const bindings = await prisma.tenantLPBinding.findMany({
      where: { tenantId: ctx.tenantId },
      include: { lp: true },
    });
    return json(bindings.map(b => ({ ...b.lp, routePolicy: b.routePolicy, executionMode: b.executionMode ?? null })));
  }
  const lps = await prisma.liquidityProvider.findMany({ orderBy: { name: "asc" } });
  return json(lps);
}

/**
 * NewLP — accepts the identity quartet plus optional governance fields so the
 * Create-LP modal in InfraOS can capture providerKey / credentialRef /
 * runtimeConfig / capabilityFlags atomically (no follow-up PATCH required).
 *
 * Credentials are still pointers (`env:…`, `secret://…`, `file://…`, bare). The
 * raw value is never sent over the wire, never written to the DB — only the
 * pointer. When credentialRef is provided we stamp credentialUpdatedAt so the
 * downstream "credentials rotated" UI counter is correct.
 */
const NewLP = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  region: z.string().min(1),
  environment: z.enum(["PROD", "STAGE", "DEV"]).default("PROD"),
  bridge: z.enum(["FIX_4_4", "FIX_5_0", "PROPRIETARY", "REST"]).default("FIX_4_4"),

  // Optional governance fields — same shape as PATCH /api/lps/:id.
  providerKey:     z.string().min(1).nullable().optional(),
  credentialRef:   z.string().min(1).nullable().optional(),
  runtimeConfig:   z.record(z.any()).nullable().optional(),
  capabilityFlags: z.record(z.any()).nullable().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewLP.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.liquidityProvider.findUnique({ where: { id: parsed.data.id } });
  if (existing) return json400(`LP ${parsed.data.id} already exists`);

  const { providerKey, credentialRef, runtimeConfig, capabilityFlags, ...identity } = parsed.data;

  const data: Record<string, unknown> = { ...identity, state: "RUNNING" };
  if (providerKey !== undefined && providerKey !== null) data.providerKey = providerKey;
  if (runtimeConfig !== undefined && runtimeConfig !== null) data.runtimeConfig = runtimeConfig;
  if (capabilityFlags !== undefined && capabilityFlags !== null) data.capabilityFlags = capabilityFlags;
  if (credentialRef !== undefined && credentialRef !== null) {
    data.credentialRef = credentialRef;
    data.credentialUpdatedAt = new Date();
  }

  const lp = await prisma.liquidityProvider.create({ data: data as never });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `LP created: ${lp.name} (${lp.id})`,
    targetType: "LP", targetId: lp.id,
    severity: "INFO",
    payload: {
      created: auditSafeLpPayload({
        providerKey: lp.providerKey,
        credentialRef: lp.credentialRef,
        runtimeConfig: lp.runtimeConfig,
        enabled: lp.enabled,
        capabilityFlags: lp.capabilityFlags,
      }),
      credentialSet: credentialRef != null,
    },
  });

  return json(lp, { status: 201 });
}
