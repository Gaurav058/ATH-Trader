import { authorize, json, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

/**
 * POST /api/lps/:id/connection-test — InfraOS-only LP route-state probe.
 *
 * No synthetic telemetry: we only report the last-known DB state plus the
 * count of active tenant bindings. When a real LP telemetry/FIX heartbeat
 * source is wired, replace this body with a live probe.
 */
export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const { id } = await ctxParams.params;
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id },
    include: { _count: { select: { bindings: true } } },
  });
  if (!lp) return json404("Liquidity provider not found");

  const testedAt = new Date().toISOString();
  const result = {
    ok: lp.state === "RUNNING",
    status: lp.state,
    detail: `LP ${lp.name} (${lp.bridge}) state=${lp.state}; ${lp._count.bindings} tenant binding(s). No live FIX/REST heartbeat source wired — reporting persisted state only.`,
    testedAt,
  };

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `LP connection test: ${lp.name} (${result.status})`,
    targetType: "LP",
    targetId: id,
    severity: result.ok ? "INFO" : "WARN",
    payload: { state: lp.state, bridge: lp.bridge, region: lp.region, testedAt },
  });

  return json(result);
}
