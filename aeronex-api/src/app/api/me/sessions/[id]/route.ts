import { authorize, isCtx, json, json400, json404 } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

/**
 * DELETE /api/me/sessions/[id]
 * Revoke a single active session. Caller can only revoke their own sessions.
 * The current session is NOT prevented from revoking itself — the UI should
 * surface a warning before allowing that.
 */
export async function DELETE(req: Request, ctxArg: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;
  const { id } = await ctxArg.params;
  if (!id) return json400("session id required");

  const session = await prisma.session.findUnique({ where: { id } });
  if (!session) return json404("session not found");
  if (session.userId !== ctx.userId) return json404("session not found");

  await prisma.session.delete({ where: { id } });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "SESSION_REVOKED", targetType: "Session", targetId: id,
    tenantId: ctx.tenantId ?? null, severity: "WARN",
    payload: { ip: session.ip, userAgent: session.userAgent },
  });
  return json({ ok: true });
}
