import { prisma } from "@/lib/prisma";
import { authorize, INFRAOS_READ, INFRAOS_WRITE, isCtx, json } from "@/lib/rbac";
import { seedFeatures } from "@/lib/features";
import { audit } from "@/lib/audit";

/**
 * GET /api/features  — list all feature definitions (INFRAOS only).
 * Optionally self-seeds if the table is empty.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: [...INFRAOS_READ, ...INFRAOS_WRITE] });
  if (!isCtx(ctx)) return ctx;

  let rows = await prisma.feature.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  if (rows.length === 0) {
    await seedFeatures();
    rows = await prisma.feature.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  }
  return json(rows);
}

/**
 * POST /api/features  — reseed from the FEATURES constant.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  await seedFeatures();
  await audit({
    tenantId: null,
    actorUserId: ctx.userId,
    actorLabel: ctx.userId,
    role: ctx.role,
    targetType: "Feature",
    targetId: "ALL",
    action: "FEATURE_RESEED",
    severity: "INFO",
  });
  const rows = await prisma.feature.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  return json(rows);
}
