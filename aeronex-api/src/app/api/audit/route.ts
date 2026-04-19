import { authorize, json, INFRAOS_READ, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);
  const xTenantId = req.headers.get("x-tenant-id") ?? undefined;

  // Broker sees only their own audit; INFRAOS can pin via X-Tenant-Id header
  const tenantFilter =
    ctx.realm === "BROKER" && ctx.tenantId ? ctx.tenantId
    : ctx.realm === "INFRAOS" && xTenantId ? xTenantId
    : undefined;

  const where = tenantFilter ? { tenantId: tenantFilter } : {};
  const entries = await prisma.auditEntry.findMany({
    where,
    orderBy: { at: "desc" },
    take: limit,
  });
  return json(entries);
}
