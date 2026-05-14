import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { auditSafeLpPayload } from "@/lib/lp/governance";

/** GET /api/lps/:id — single LP detail. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const lp = await prisma.liquidityProvider.findUnique({
    where: { id },
    include: { bindings: { include: { tenant: { select: { id: true, name: true } } } } },
  });
  if (!lp) return json404("Liquidity provider not found");
  return json(lp);
}

/** PATCH /api/lps/:id — update LP settings. */
const PatchLP = z.object({
  // Existing operational fields.
  name:        z.string().min(1).optional(),
  region:      z.string().min(1).optional(),
  bridge:      z.enum(["FIX_4_4", "FIX_5_0", "PROPRIETARY", "REST"]).optional(),
  environment: z.enum(["PROD", "STAGE", "DEV"]).optional(),
  state:       z.enum(["RUNNING", "DEGRADED", "DOWN", "FAILOVER_ACTIVE", "UNKNOWN"]).optional(),
  enabled:     z.boolean().optional(),

  // Credential governance — Phase 2 (migration 20260514000000_lp_credentials_governance).
  providerKey:     z.string().min(1).nullable().optional(),
  credentialRef:   z.string().min(1).nullable().optional(),
  runtimeConfig:   z.record(z.any()).nullable().optional(),
  capabilityFlags: z.record(z.any()).nullable().optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchLP.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.liquidityProvider.findUnique({ where: { id } });
  if (!existing) return json404("Liquidity provider not found");

  const {
    enabled, providerKey, credentialRef, runtimeConfig, capabilityFlags,
    ...rest
  } = parsed.data;

  const data: Record<string, unknown> = { ...rest };

  // Now that the LP schema has a dedicated `enabled` column (migration
  // 20260513000000), wire the governance toggle directly. Keep `state` writes
  // separate — callers who genuinely want to flip state pass `state` explicitly.
  if (enabled !== undefined) {
    data.enabled = enabled;
  }
  if (providerKey !== undefined) data.providerKey = providerKey;
  if (runtimeConfig !== undefined) data.runtimeConfig = runtimeConfig;
  if (capabilityFlags !== undefined) data.capabilityFlags = capabilityFlags;
  if (credentialRef !== undefined) {
    data.credentialRef = credentialRef;
    data.credentialUpdatedAt = credentialRef ? new Date() : null;
  }

  const updated = await prisma.liquidityProvider.update({
    where: { id },
    data,
  });

  const credentialRotated = credentialRef !== undefined && credentialRef !== existing.credentialRef;
  const action =
    enabled === false ? `LP disabled: ${id}` :
    enabled === true  ? `LP enabled: ${id}`  :
    credentialRotated ? `LP credential rotated: ${id}` :
    `LP updated: ${id} — ${Object.keys(rest).join(", ") || "governance fields"}`;

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action,
    targetType: "LP", targetId: id,
    severity: enabled === false || data.state === "DOWN" ? "WARN" : "INFO",
    payload: {
      before: auditSafeLpPayload({
        providerKey: existing.providerKey,
        credentialRef: existing.credentialRef,
        runtimeConfig: existing.runtimeConfig,
        enabled: existing.enabled,
        capabilityFlags: existing.capabilityFlags,
      }),
      after: auditSafeLpPayload({
        providerKey: providerKey === undefined ? existing.providerKey : providerKey,
        credentialRef: credentialRef === undefined ? existing.credentialRef : credentialRef,
        runtimeConfig: runtimeConfig === undefined ? existing.runtimeConfig : runtimeConfig,
        enabled: enabled === undefined ? existing.enabled : enabled,
        capabilityFlags: capabilityFlags === undefined ? existing.capabilityFlags : capabilityFlags,
      }),
      enabledToggle: enabled ?? null,
      credentialRotated,
    },
  });

  return json(updated);
}

/** DELETE /api/lps/:id — remove an LP (only if no tenant bindings). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const lp = await prisma.liquidityProvider.findUnique({
    where: { id },
    include: { bindings: { select: { id: true } } },
  });
  if (!lp) return json404("Liquidity provider not found");
  if (lp.bindings.length > 0) {
    return json400(`Cannot delete LP with ${lp.bindings.length} active tenant binding(s). Remove bindings first.`);
  }

  await prisma.liquidityProvider.delete({ where: { id } });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `LP deleted: ${lp.name} (${id})`,
    targetType: "LP", targetId: id,
    severity: "WARN",
  });

  return json({ ok: true, deleted: id });
}
