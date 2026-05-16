import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { z } from "zod";
import crypto from "node:crypto";

/**
 * POST /api/auth/password-reset/confirm
 * ─────────────────────────────────────
 * Public (unauthenticated) endpoint that consumes a reset token and sets a
 * new password.
 *
 * Validates:
 *   - rawToken hashes to a row that exists, is not consumed, not expired.
 *   - newPassword passes minimum length.
 *
 * On success: updates User.passwordHash with argon2id, marks
 * mustChangePassword=false (the user has just chosen their own password),
 * tombstones the token so it can't be replayed.
 *
 * We respond with explicit error messages here (unlike the request side,
 * where we deliberately mask). Reason: by this stage the attacker would
 * need to already possess a valid raw token to learn anything — so the
 * usual enumeration arguments don't apply, and clear feedback ("link
 * expired", "already used") is genuinely valuable to legit users.
 */

const Body = z.object({
  token:       z.string().min(20).max(200),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || undefined;
  const userAgent = req.headers.get("user-agent")?.slice(0, 500);

  const tokenHash = sha256(parsed.data.token);
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, email: true, realm: true, tenantId: true } } },
  });

  if (!row) {
    return NextResponse.json({ ok: false, error: "Invalid or unknown reset link." }, { status: 400 });
  }
  if (row.consumedAt) {
    return NextResponse.json({ ok: false, error: "This reset link has already been used. Please request a new one." }, { status: 400 });
  }
  if (row.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ ok: false, error: "This reset link has expired. Please request a new one." }, { status: 400 });
  }

  // Hash & commit atomically — token consumption and password change must
  // either both succeed or both fail, otherwise we risk a replay window.
  const newPasswordHash = await hashPassword(parsed.data.newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: row.userId },
      data: {
        passwordHash: newPasswordHash,
        // The user just chose this password themselves — don't bounce them
        // through /change-password on next login.
        mustChangePassword: false,
      },
    }),
    prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    }),
    // Tombstone any OTHER active tokens for the same user — a successful
    // reset should invalidate every outstanding link, not just the one used.
    prisma.passwordResetToken.updateMany({
      where: {
        userId: row.userId,
        consumedAt: null,
        id: { not: row.id },
      },
      data: { consumedAt: new Date() },
    }),
  ]);

  await audit({
    actorUserId: row.userId,
    actorLabel: "PUBLIC",
    role: "SELF",
    action: `Password reset completed via email link: ${row.user.email}`,
    targetType: "USER",
    targetId: row.userId,
    tenantId: row.user.tenantId ?? undefined,
    severity: "WARN",
    payload: { email: row.user.email, realm: row.user.realm, ip, ua: userAgent },
  });

  return NextResponse.json({
    ok: true,
    message: "Password updated. You can now sign in with your new password.",
    email: row.user.email,
    realm: row.user.realm,
  });
}

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
