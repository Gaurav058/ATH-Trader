/**
 * GET /api/agreement-acceptances
 *
 * Patch 11 (M2) — InfraOS / Broker-readable acceptance log.
 *
 * Returns the immutable TraderAgreementAcceptance receipts, scoped by realm:
 *   - INFRAOS:  optionally pinned to a tenant via X-Tenant-Id header
 *   - BROKER:   forced to ctx.tenantId (BROKER can never read another broker)
 *   - CLIENT:   forbidden (clients use GET /api/agreement instead)
 *
 * Pagination: `?limit=N` (default 100, max 500), `?cursor=<id>` for older rows.
 * Filtering:  `?userId=<id>` for a single trader's history.
 */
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
  const cursor = url.searchParams.get("cursor") ?? null;
  const userIdFilter = url.searchParams.get("userId") ?? null;
  const xTenantId = req.headers.get("x-tenant-id") ?? undefined;

  const tenantFilter =
    ctx.realm === "BROKER" && ctx.tenantId ? ctx.tenantId
    : ctx.realm === "INFRAOS" && xTenantId ? xTenantId
    : undefined;

  const where: any = {};
  if (tenantFilter) where.tenantId = tenantFilter;
  if (userIdFilter) where.userId = userIdFilter;

  // Prisma cast: Phase-2B bridge — see /api/agreement/route.ts comments.
  const rows = await (prisma as any).traderAgreementAcceptance.findMany({
    where,
    orderBy: { acceptedAt: "desc" },
    take: limit,
    ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    select: {
      id: true,
      userId: true,
      tenantId: true,
      version: true,
      acceptedAt: true,
      ip: true,
      userAgent: true,
      agreementHash: true,
      user: { select: { email: true, name: true } },
      tenant: { select: { name: true } },
    },
  });

  return json({
    items: rows,
    nextCursor: rows.length === limit ? rows[rows.length - 1]?.id ?? null : null,
  });
}
