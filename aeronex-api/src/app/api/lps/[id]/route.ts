import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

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
  name:        z.string().min(1).optional(),
  region:      z.string().min(1).optional(),
  bridge:      z.enum(["FIX_4_4", "FIX_5_0", "PROPRIETARY", "REST"]).optional(),
  environment: z.enum(["PROD", "STAGE", "DEV"]).optional(),
  state:       z.enum(["RUNNING", "DEGRADED", "DOWN", "FAILOVER_ACTIVE", "UNKNOWN"]).optional(),
  enabled:     z.boolean().optional(), // governance toggle: maps to state RUNNING/DOWN since no dedicated column yet
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchLP.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.liquidityProvider.findUnique({ where: { id } });
  if (!existing) return json404("Liquidity provider not found");

  // Map governance `enabled` toggle onto state until a dedicated column exists.
  const { enabled, ...rest } = parsed.data;
  const data: Record<string, unknown> = { ...rest };
  if (enabled !== undefined) {
    data.state = enabled ? "RUNNING" : "DOWN";
  }

  const updated = await prisma.liquidityProvider.update({
    where: { id },
    data,
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: enabled === false
      ? `LP disabled: ${id}`
      : enabled === true
        ? `LP enabled: ${id}`
        : `LP updated: ${id} — ${Object.keys(rest).join(", ")}`,
    targetType: "LP", targetId: id,
    severity: enabled === false || data.state === "DOWN" ? "WARN" : "INFO",
    payload: { prev: existing, next: updated, enabledToggle: enabled ?? null },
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
