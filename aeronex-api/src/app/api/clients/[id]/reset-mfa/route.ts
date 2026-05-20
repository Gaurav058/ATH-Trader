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
 * POST /api/clients/:id/reset-mfa
 * Admin intervention: clears the client's 2FA enrolment (disables 2FA and clears pending + secret).
 * Reason required. Audited CRIT. Client will be prompted to re-enrol on next login.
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

  const wasEnabled = user.twoFactorEnabled;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorPending: null,
      twoFactorEnrolledAt: null,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    action: "CLIENT_MFA_RESET",
    targetType: "USER",
    targetId: user.id,
    tenantId: ctx.tenantId!,
    severity: "CRIT",
    payload: { clientCode: client.code, clientEmail: client.email, wasEnabled, reason },
  });

  return json({
    ok: true,
    wasEnabled,
    clientCode: client.code,
    email: client.email,
    message: "MFA reset. Client will be prompted to re-enrol on next login.",
  });
}
