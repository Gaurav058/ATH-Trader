import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  authorize,
  BROKER_ADMIN,
  INFRAOS_WRITE,
  isCtx,
  json,
  json400,
  json404,
} from "@/lib/rbac";
import { z } from "zod";

/**
 * POST /api/clients/:id/revoke-sessions
 * Admin intervention: kills every active Session row for the client's user.
 * Forces re-authentication on all devices. Reason required. Audited CRIT.
 */

const Body = z.object({
  reason: z.string().trim().min(4, "reason required").max(500),
});

export async function POST(
  req: Request,
  ctxParams: { params: Promise<{ id: string }> },
) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["BROKER", "INFRAOS"],
    roles: [...BROKER_ADMIN, ...INFRAOS_WRITE],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json400("Body required: { reason }");
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason } = parsed.data;

  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) return json404("Client not found");
  if (ctx.realm === "BROKER" && client.tenantId !== ctx.tenantId) {
    return json400("Client outside your tenant");
  }

  // R2 — User lookup is scoped to (realm=CLIENT, tenantId, email).
  const user = await prisma.user.findUnique({
    where: { realm_tenantId_email: { realm: "CLIENT", tenantId: client.tenantId, email: client.email } },
  });
  if (!user) return json404("No user account linked to this client email");

  const deleted = await prisma.session.deleteMany({ where: { userId: user.id } });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    action: "CLIENT_SESSIONS_REVOKED",
    targetType: "USER",
    targetId: user.id,
    tenantId: ctx.tenantId!,
    severity: "CRIT",
    payload: { clientCode: client.code, clientEmail: client.email, revokedCount: deleted.count, reason },
  });

  return json({
    ok: true,
    revokedCount: deleted.count,
    clientCode: client.code,
    email: client.email,
    message: `Revoked ${deleted.count} session(s). Client must re-authenticate on all devices.`,
  });
}
