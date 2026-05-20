import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { passwordResetLimiter } from "@/lib/rate-limit";
import {
  authorize,
  BROKER_ADMIN,
  INFRAOS_WRITE,
  isCtx,
  json,
  json400,
  json404,
} from "@/lib/rbac";
import bcrypt from "bcryptjs";
import crypto from "crypto";

/**
 * POST /api/clients/:id/reset-password
 * Generates a new random password for the client's User account.
 * Returns a temporary password that should be communicated securely to the client.
 * Rate limited: max 3 resets per client per hour (per-client, via centralised limiter).
 * Additional IP-based rate limiting is enforced by middleware.ts.
 */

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

  // Find the client
  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) return json404("Client not found");
  if (ctx.realm === "BROKER" && client.tenantId !== ctx.tenantId) {
    return json400("Client outside your tenant");
  }

  // Per-client rate limit check (3 resets per hour per client)
  if (!passwordResetLimiter.check(id)) {
    return json400(
      "Rate limit exceeded: max 3 password resets per client per hour. Try again later.",
    );
  }

  // Find the user by client email — R2: scoped to (CLIENT, tenantId, email).
  const user = await prisma.user.findUnique({
    where: { realm_tenantId_email: { realm: "CLIENT", tenantId: client.tenantId, email: client.email } },
  });
  if (!user) return json404("No user account linked to this client email");

  // Generate a secure random temporary password
  const tempPassword = crypto.randomBytes(9).toString("base64url"); // ~12 chars, URL-safe

  // Hash and update — also flag the user to change password on next login
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: true },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    action: "CLIENT_PASSWORD_RESET",
    targetType: "USER",
    targetId: user.id,
    tenantId: ctx.tenantId!,
    severity: "WARN",
    payload: { clientCode: client.code, clientEmail: client.email },
  });

  // Return the temporary password — broker communicates it to client securely.
  // SECURITY NOTE: In production with HTTPS, this is acceptable for broker-to-client
  // credential provisioning. For higher security, implement email-based password reset
  // or one-time magic links instead.
  return json({
    temporaryPassword: tempPassword,
    clientCode: client.code,
    email: client.email,
    message:
      "Password reset successful. Client should change this password on first login.",
  });
}
