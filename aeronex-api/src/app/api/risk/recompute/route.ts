import { authorize, json, json400, isCtx, INFRAOS_WRITE, BROKER_ADMIN } from "@/lib/rbac";
import { recomputeMargins } from "@/lib/margin";
import { audit } from "@/lib/audit";

/**
 * POST /api/risk/recompute
 * Triggers the margin-level recompute job.
 *
 *  body:  { tenantId?: string, autoLiquidate?: boolean }
 *
 * INFRAOS can scan all tenants. BROKER_ADMIN can only scan their own tenant.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  let tenantId: string | undefined = typeof body.tenantId === "string" ? body.tenantId : undefined;
  const autoLiquidate = body.autoLiquidate === true;

  if (ctx.realm === "BROKER") {
    if (!ctx.tenantId) return json400("tenant context required");
    if (tenantId && tenantId !== ctx.tenantId) return json400("cannot scan other tenants");
    tenantId = ctx.tenantId;
  }

  const result = await recomputeMargins({ tenantId, autoLiquidate });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "RISK_RECOMPUTE", targetType: "Tenant", targetId: tenantId ?? "ALL",
    tenantId: tenantId ?? null,
    severity: result.liquidated > 0 ? "CRIT" : result.stopOuts > 0 ? "WARN" : "INFO",
    payload: { autoLiquidate, result },
  });
  return json(result);
}
