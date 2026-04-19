import { prisma } from "@/lib/prisma";
import { authorize, BROKER_READ, BROKER_ADMIN, CLIENT_TRADER, INFRAOS_READ, INFRAOS_WRITE, isCtx, json } from "@/lib/rbac";

/**
 * GET /api/me/features
 *   Returns the caller's effective feature map as a flat { [KEY]: state } object.
 *   INFRAOS → defaults only. BROKER/CLIENT → tenant overrides applied.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...INFRAOS_WRITE, ...BROKER_READ, ...BROKER_ADMIN, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;

  const features = await prisma.feature.findMany();
  const map: Record<string, string> = {};
  for (const f of features) map[f.key] = f.defaultState;

  if (ctx.tenantId) {
    const overrides = await prisma.tenantFeature.findMany({
      where: { tenantId: ctx.tenantId },
      include: { feature: { select: { key: true } } },
    });
    for (const o of overrides) map[o.feature.key] = o.state;
  }
  return json(map);
}
