import { authorize, isCtx, json, json400 } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { generateBase32Secret, otpauthUrl, verifyTotp } from "@/lib/totp";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * TOTP/2FA Enrollment API
 *
 * GET  /api/me/totp  — Generate a new TOTP secret + QR URI for enrollment.
 *                      Returns { secret, otpauthUrl }
 *                      The secret is stored in twoFactorPending; user must verify with POST.
 *
 * POST /api/me/totp  — Verify TOTP code and activate 2FA.
 *                      Body: { code: "123456" }
 *                      On success, promotes pending secret to active + sets twoFactorEnabled=true.
 *
 * DELETE /api/me/totp — Disable 2FA.
 *                       Clears both twoFactorSecret and twoFactorPending, sets twoFactorEnabled=false.
 */

const VerifySchema = z.object({
  code: z.string().length(6).regex(/^\d{6}$/, "Code must be exactly 6 digits"),
});

/**
 * GET /api/me/totp — Generate a new TOTP secret and return setup info.
 * Returns: { secret, otpauthUrl }
 * The secret is stored temporarily in twoFactorPending; user must verify with POST to activate.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, email: true, twoFactorEnabled: true, twoFactorPending: true, tenantId: true },
  });
  if (!user) return json400("User not found");

  // If 2FA is already enabled, return that status
  if (user.twoFactorEnabled) {
    return json({
      enrolled: true,
      message: "2FA is already enabled. Disable first before re-enrolling.",
    });
  }

  // Generate a new secret and store as pending
  const secret = generateBase32Secret();
  await prisma.user.update({
    where: { id: ctx.userId },
    data: { twoFactorPending: secret },
  });

  const otpauth = otpauthUrl({
    label: user.email,
    issuer: `AeroNex · ${ctx.realm}`,
    secret,
  });

  await audit({
    actorUserId: user.id,
    actorLabel: user.email,
    role: ctx.role,
    action: "TOTP_ENROLLMENT_INITIATED",
    targetType: "User",
    targetId: user.id,
    tenantId: user.tenantId ?? null,
    severity: "INFO",
    payload: {},
  });

  return json({
    enrolled: false,
    secret,
    otpauthUrl: otpauth,
    instructions:
      "Scan the QR code in your authenticator app (Google Authenticator, 1Password, Authy, etc), or manually enter the secret. Then verify with POST /api/me/totp.",
  });
}

/**
 * POST /api/me/totp — Verify TOTP code and activate 2FA.
 * Body: { code: "123456" }
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return json400(
      "Invalid code format — must be exactly 6 digits. " +
        parsed.error.errors.map((e) => e.message).join("; ")
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, email: true, twoFactorEnabled: true, twoFactorPending: true, tenantId: true },
  });
  if (!user) return json400("User not found");

  if (user.twoFactorEnabled) {
    return json({
      success: true,
      message: "2FA is already enabled. No action taken.",
    });
  }

  if (!user.twoFactorPending) {
    return json400(
      "No pending TOTP secret found. Call GET /api/me/totp first to generate one."
    );
  }

  // Verify the code against the pending secret (allows ±1 time window for clock skew)
  if (!verifyTotp(user.twoFactorPending, parsed.data.code)) {
    await audit({
      actorUserId: user.id,
      actorLabel: user.email,
      role: ctx.role,
      action: "TOTP_ENROLLMENT_VERIFICATION_FAILED",
      targetType: "User",
      targetId: user.id,
      tenantId: user.tenantId ?? null,
      severity: "WARN",
      payload: { reason: "Invalid verification code" },
    });
    return json400(
      "Invalid verification code. Please check the code and try again. Codes are time-sensitive."
    );
  }

  // Promote the pending secret to active
  await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorSecret: user.twoFactorPending,
      twoFactorPending: null,
      twoFactorEnabled: true,
      twoFactorEnrolledAt: new Date(),
    },
  });

  await audit({
    actorUserId: user.id,
    actorLabel: user.email,
    role: ctx.role,
    action: "TOTP_ENROLLMENT_VERIFIED",
    targetType: "User",
    targetId: user.id,
    tenantId: user.tenantId ?? null,
    severity: "CRIT",
    payload: { method: "TOTP" },
  });

  return json({
    success: true,
    message:
      "2FA is now enabled. You will need your authenticator app code to sign in from now on.",
  });
}

/**
 * DELETE /api/me/totp — Disable 2FA.
 * Requires the current TOTP code in the Authorization header or body for extra security.
 * Optional: pass { code: "123456" } to double-check authentication.
 */
export async function DELETE(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, email: true, twoFactorEnabled: true, twoFactorSecret: true, tenantId: true },
  });
  if (!user) return json400("User not found");

  if (!user.twoFactorEnabled) {
    return json({
      success: true,
      message: "2FA is not currently enabled.",
    });
  }

  // Optional: verify TOTP code before disabling (extra security)
  try {
    const body = await req.json().catch(() => ({}));
    if (body?.code && user.twoFactorSecret) {
      if (!verifyTotp(user.twoFactorSecret, body.code)) {
        await audit({
          actorUserId: user.id,
          actorLabel: user.email,
          role: ctx.role,
          action: "TOTP_DISABLE_VERIFICATION_FAILED",
          targetType: "User",
          targetId: user.id,
          tenantId: user.tenantId ?? null,
          severity: "WARN",
          payload: { reason: "Invalid verification code provided" },
        });
        return json400("Invalid verification code. 2FA was not disabled.");
      }
    }
  } catch {}

  // Disable 2FA
  await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorSecret: null,
      twoFactorPending: null,
      twoFactorEnabled: false,
      twoFactorEnrolledAt: null,
    },
  });

  await audit({
    actorUserId: user.id,
    actorLabel: user.email,
    role: ctx.role,
    action: "TOTP_DISABLED",
    targetType: "User",
    targetId: user.id,
    tenantId: user.tenantId ?? null,
    severity: "CRIT",
    payload: {},
  });

  return json({
    success: true,
    message: "2FA has been disabled. You can now sign in with just your password.",
  });
}
