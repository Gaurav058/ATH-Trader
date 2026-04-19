import { authorize, isCtx, json } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/me/login-events?limit=50
 * Returns the caller's own login history — success + failure — with IP,
 * user agent, geo hint, and outcome. Used by every portal's security page
 * to let a user audit their own sign-in activity.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "50");
  const limit = Math.min(200, Math.max(1, isFinite(limitRaw) ? limitRaw : 50));

  const rows = await prisma.loginEvent.findMany({
    where: { userId: ctx.userId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true, outcome: true, ip: true, userAgent: true,
      geoHint: true, realm: true, createdAt: true,
    },
  });
  return json(rows);
}
