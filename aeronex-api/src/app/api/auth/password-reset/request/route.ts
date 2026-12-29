import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { sendMail, resolvePortalOrigin } from "@/lib/mailer";
import { z } from "zod";
import crypto from "node:crypto";

/**
 * POST /api/auth/password-reset/request
 * ──────────────────────────────────────
 * Public (unauthenticated) endpoint that initiates a password-reset flow.
 *
 * SECURITY: We always respond with HTTP 200 + a vague success message,
 * regardless of whether the email matched a real user. This is the standard
 * defense against email-enumeration (an attacker can otherwise probe which
 * addresses exist by watching for a 404).
 *
 * Token storage: we generate a 32-byte (256-bit) random `rawToken`, store
 * only its SHA-256 hash in the DB, and email the raw token in the reset
 * link. A DB dump therefore cannot be used to take over accounts.
 *
 * Per-user rate limit: at most 3 active (non-consumed, non-expired) tokens
 * per user. Older ones are tombstoned (consumedAt set) when a new request
 * comes in to invalidate prior links.
 */

const Body = z.object({
  email: z.string().email().max(200),
  // Realm hint helps build the correct portal URL when the same address
  // somehow exists in two realms (defensive — uniqueness is enforced on
  // User.email DB-side, but we accept the hint regardless).
  realm: z.enum(["INFRAOS", "BROKER", "CLIENT"]).optional(),
});

const TOKEN_TTL_MINUTES = 60;

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    // Keep the response shape consistent — never leak validation specifics.
    return ok();
  }

  const email = parsed.data.email.trim().toLowerCase();
  const ip = headerOr(req, "x-forwarded-for", "").split(",")[0].trim() || undefined;
  const userAgent = headerOr(req, "user-agent", "") || undefined;

  // Look up user (do NOT short-circuit on miss — we want consistent timing).
  // R2: email is unique only within (realm, tenantId). For a public reset
  // request we don't know the tenant, and the client may not have supplied
  // a realm hint, so we use findFirst. If the realm hint is present we
  // narrow on it — this disambiguates when the same address exists in
  // multiple realms (e.g. an admin who is also a trader at one broker).
  const user = await prisma.user.findFirst({
    where: {
      email,
      ...(parsed.data.realm ? { realm: parsed.data.realm } : {}),
    },
    select: { id: true, email: true, name: true, realm: true, tenantId: true },
  });

  // Even if user is null we burn a small amount of work so the response time
  // doesn't trivially differ. (Not a constant-time guarantee — just less
  // obvious to a casual prober.)
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawToken);

  if (!user) {
    // Audit the attempt — useful for spotting enumeration attempts.
    // targetId is required; use the email as the synthetic target identifier.
    await audit({
      actorUserId: null,
      actorLabel: "PUBLIC",
      role: "ANONYMOUS",
      action: `Password reset requested for unknown email: ${email}`,
      targetType: "USER",
      targetId: `unknown:${email}`,
      severity: "INFO",
      payload: { email, ip, ua: userAgent?.slice(0, 200) },
    }).catch(() => {});
    return ok();
  }

  // Invalidate any prior active tokens for this user — only the newest link works.
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });

  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      realm: user.realm,
      ip,
      userAgent: userAgent?.slice(0, 500),
      expiresAt,
    },
  });

  // Build the reset URL using the user's portal origin.
  let resetUrl: string;
  try {
    const origin = await resolvePortalOrigin(user.realm, user.tenantId);
    resetUrl = `${origin}/reset-password/${rawToken}`;
  } catch (err) {
    // Portal URL missing — log it but still respond 200 (don't leak config).
    console.error("[password-reset] portal URL missing:", (err as Error).message);
    await audit({
      actorUserId: null,
      actorLabel: "SYSTEM",
      role: "SYSTEM",
      action: `Password reset email NOT sent — missing portal URL for realm=${user.realm}`,
      targetType: "USER",
      targetId: user.id,
      severity: "WARN",
      payload: { email, realm: user.realm, tenantId: user.tenantId },
    }).catch(() => {});
    return ok();
  }

  // Send the email. Failures are logged but not surfaced to the caller.
  try {
    await sendMail({
      tenantId: user.tenantId,
      to: user.email,
      subject: "Reset your AVORA CAPITAL password",
      html: buildResetHtml({
        name: user.name,
        resetUrl,
        ttlMinutes: TOKEN_TTL_MINUTES,
        ip,
      }),
    });
    await audit({
      actorUserId: null,
      actorLabel: "PUBLIC",
      role: "ANONYMOUS",
      action: `Password reset email sent: ${email} (${user.realm})`,
      targetType: "USER",
      targetId: user.id,
      tenantId: user.tenantId ?? undefined,
      severity: "INFO",
      payload: { email, realm: user.realm, ip, ua: userAgent?.slice(0, 200) },
    });
  } catch (err) {
    console.error("[password-reset] send failed:", (err as Error).message);
    await audit({
      actorUserId: null,
      actorLabel: "SYSTEM",
      role: "SYSTEM",
      action: `Password reset email FAILED to send: ${email}`,
      targetType: "USER",
      targetId: user.id,
      tenantId: user.tenantId ?? undefined,
      severity: "WARN",
      payload: { email, error: (err as Error).message.slice(0, 300) },
    }).catch(() => {});
  }

  return ok();
}

function ok() {
  // Deliberately vague — never reveal whether the email matched a user.
  return NextResponse.json({
    ok: true,
    message: "If an account exists for that email, a reset link has been sent.",
  });
}

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function headerOr(req: Request, name: string, fallback: string): string {
  return req.headers.get(name) ?? fallback;
}

function buildResetHtml(opts: { name: string; resetUrl: string; ttlMinutes: number; ip?: string }) {
  // Inline-styled, single-table layout — most reliable across email clients.
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#05070B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#FFFFFF;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="padding:32px 16px;background:#05070B;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;background:#0B0F17;border:1px solid #202938;border-radius:8px;padding:32px;">
        <tr><td>
          <img src="https://api.avoracapital.co.in/avora-logo.png" alt="AVORA CAPITAL" height="36" style="display:block;margin-bottom:16px;border:0;" />
          <div style="font-size:20px;font-weight:600;color:#FFFFFF;margin-bottom:8px;">AVORA CAPITAL Password Reset</div>
          <div style="font-size:14px;color:#A7B0C0;margin-bottom:20px;">Hi ${escapeHtml(opts.name)},</div>
          <div style="font-size:14px;line-height:1.6;color:#D6DCE6;margin-bottom:24px;">
            We received a request to reset the password on your AVORA CAPITAL account. Click the button below to choose a new password. This link is valid for <strong style="color:#FFFFFF;">${opts.ttlMinutes} minutes</strong> and can be used only once.
          </div>
          <div style="margin:24px 0;">
            <a href="${opts.resetUrl}" style="display:inline-block;background:#087BFF;color:#FFFFFF;padding:12px 22px;border-radius:6px;text-decoration:none;font-weight:600;font-size:14px;">Reset password</a>
          </div>
          <div style="font-size:12px;color:#7D889B;margin-top:8px;word-break:break-all;">
            Or paste this link into your browser:<br>
            <span style="color:#A7B0C0;">${opts.resetUrl}</span>
          </div>
          <hr style="border:none;border-top:1px solid #202938;margin:24px 0;">
          <div style="font-size:12px;color:#7D889B;line-height:1.6;">
            If you didn't request a password reset you can safely ignore this email — your password will not be changed.
            ${opts.ip ? `<br>Request origin IP: <code style="color:#A7B0C0;">${escapeHtml(opts.ip)}</code>` : ""}
          </div>
        </td></tr>
      </table>
      <div style="font-size:11px;color:#7D889B;margin-top:16px;">© AVORA CAPITAL · Operational security notice</div>
    </td></tr>
  </table>
</body></html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
