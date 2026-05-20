/**
 * GET /api/config/branding/versions — Patch 19 (INFRA-P1-02)
 *
 * Lists the branding version history for the calling tenant.
 * INFRAOS can see any tenant via X-Tenant-Id; BROKER sees only theirs.
 */
import {
  authorize, json, json400,
  INFRAOS_READ, BROKER_READ,
  isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const tenantId = ctx.tenantId;
  if (!tenantId) return json400("Tenant scope required");

  const rows = await (prisma as any).tenantBrandingVersion.findMany({
    where: { tenantId },
    orderBy: { version: "desc" },
    take: 50,
  });

  return json({ items: rows });
}
