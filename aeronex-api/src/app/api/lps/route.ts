import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { auditSafeLpPayload } from "@/lib/lp/governance";
import { encryptCredential } from "@/lib/crypto/credential-cipher";
import { z } from "zod";

/**
 * Strip the encrypted ciphertext from the wire payload and surface a boolean
 * `credentialSet` so the UI can render "SET / NOT SET" for both pointer-based
 * (`credentialRef`) and inline-encrypted (`credentialSecret`) credentials.
 *
 * Returning the ciphertext is harmless cryptographically (it requires the
 * master key to decrypt) but it's a needless surface area expansion — strip
 * it as a defense-in-depth measure.
 */
function sanitizeLp<T extends { credentialRef?: string | null; credentialSecret?: string | null }>(lp: T) {
  const credentialSet = Boolean(lp.credentialRef) || Boolean(lp.credentialSecret);
  // Discard ciphertext from the response shape.
  const { credentialSecret: _ciphertext, ...rest } = lp;
  void _ciphertext;
  return { ...rest, credentialSet };
}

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
    return json(
      bindings.map(b => ({
        ...sanitizeLp(b.lp),
        routePolicy: b.routePolicy,
        executionMode: b.executionMode ?? null,
      })),
    );
  }
  const lps = await prisma.liquidityProvider.findMany({ orderBy: { name: "asc" } });
  return json(lps.map(sanitizeLp));
}

/**
 * NewLP — accepts the identity quartet plus optional governance fields so the
 * Create-LP modal in InfraOS can capture providerKey / credentialRef /
 * credentialSecret / runtimeConfig / capabilityFlags atomically (no follow-up
 * PATCH required).
 *
 * Credentials can be supplied two ways:
 *   - `credentialSecret`: raw API key pasted into the form. Encrypted on the
 *     server with AES-256-GCM (credential-cipher.ts) before writing to the DB.
 *     The raw value never leaves this handler — it's never logged, never
 *     echoed back, never persisted in plaintext.
 *   - `credentialRef`: pointer (`env:…`, `secret://…`, `file://…`, bare). The
 *     legacy path; useful for Docker secrets / K8s projected volumes.
 *
 * When either is provided we stamp `credentialUpdatedAt` for the rotation counter.
 */
const NewLP = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  region: z.string().min(1),
  environment: z.enum(["PROD", "STAGE", "DEV"]).default("PROD"),
  bridge: z.enum(["FIX_4_4", "FIX_5_0", "PROPRIETARY", "REST"]).default("FIX_4_4"),

  // Optional governance fields — same shape as PATCH /api/lps/:id.
  providerKey:      z.string().min(1).nullable().optional(),
  credentialRef:    z.string().min(1).nullable().optional(),
  credentialSecret: z.string().min(1).nullable().optional(),
  runtimeConfig:    z.record(z.any()).nullable().optional(),
  capabilityFlags:  z.record(z.any()).nullable().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewLP.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.liquidityProvider.findUnique({ where: { id: parsed.data.id } });
  if (existing) return json400(`LP ${parsed.data.id} already exists`);

  const { providerKey, credentialRef, credentialSecret, runtimeConfig, capabilityFlags, ...identity } = parsed.data;

  const data: Record<string, unknown> = { ...identity, state: "RUNNING" };
  if (providerKey !== undefined && providerKey !== null) data.providerKey = providerKey;
  if (runtimeConfig !== undefined && runtimeConfig !== null) data.runtimeConfig = runtimeConfig;
  if (capabilityFlags !== undefined && capabilityFlags !== null) data.capabilityFlags = capabilityFlags;
  // Encrypt the raw key before storage. We only write the column when the
  // operator actively supplied a value — null clears, undefined leaves it alone.
  if (credentialSecret !== undefined) {
    data.credentialSecret = credentialSecret === null ? null : encryptCredential(credentialSecret);
    data.credentialUpdatedAt = credentialSecret === null ? null : new Date();
  }
  if (credentialRef !== undefined && credentialRef !== null) {
    data.credentialRef = credentialRef;
    if (data.credentialUpdatedAt === undefined) {
      data.credentialUpdatedAt = new Date();
    }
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
      // Never log the raw secret itself — only whether it was set.
      credentialSet: credentialRef != null || credentialSecret != null,
      credentialMode: credentialSecret != null ? "inline-encrypted" : credentialRef != null ? "pointer" : null,
    },
  });

  return json(sanitizeLp(lp), { status: 201 });
}
