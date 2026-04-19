import { authorize, isCtx, json } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/me/sessions
 * List all active sessions for the caller — shows IP, user agent, expiry.
 * Used by the "Signed-in devices" card on each portal's security page.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const now = new Date();
  const rows = await prisma.session.findMany({
    where: { userId: ctx.userId, expires: { gt: now } },
    orderBy: { expires: "desc" },
    select: { id: true, sessionToken: true, expires: true, ip: true, userAgent: true },
  });
  // Never leak the token itself — return a short prefix for UI disambiguation.
  return json(
    rows.map((r) => ({
      id: r.id,
      tokenPrefix: r.sessionToken.slice(0, 8),
      expires: r.expires,
      ip: r.ip,
      userAgent: r.userAgent,
    }))
  );
}
