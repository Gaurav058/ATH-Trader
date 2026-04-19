import { authorize, isCtx, json, json400 } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { generateBase32Secret, otpauthUrl, verifyTotp } from "@/lib/totp";
import { audit } from "@/lib/audit";

/**
 * GET  /api/me/2fa  — returns { enabled, enrolledAt }
 * POST /api/me/2fa  — action ∈ { enrol, verify, disable }
 *
 *   enrol    → generates a fresh base32 secret, stores it in twoFactorPending,
 *              returns the secret + otpauth:// URI so the caller can render a QR.
 *   verify   → body { code } — if code matches pending secret, promotes it to
 *              twoFactorSecret + flips twoFactorEnabled=true. Audited CRIT.
 *   disable  → body { code } — requires a valid TOTP from the active secret;
 *              clears both secrets + flips enabled=false. Audited CRIT.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { twoFactorEnabled: true, twoFactorEnrolledAt: true },
  });
  return json({
    enabled: !!user?.twoFactorEnabled,
    enrolledAt: user?.twoFactorEnrolledAt ?? null,
  });
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  const action = typeof body?.action === "string" ? body.action : "";

  const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
  if (!user) return json400("user not found");

  if (action === "enrol") {
    const secret = generateBase32Secret();
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorPending: secret },
    });
    await audit({
      actorUserId: user.id, actorLabel: user.email, role: user.role,
      action: "2FA_ENROL_STARTED", targetType: "User", targetId: user.id,
      tenantId: user.tenantId ?? null, severity: "INFO", payload: {},
    });
    return json({
      secret,
      otpauthUrl: otpauthUrl({
        label: user.email,
        issuer: `AeroNex · ${user.realm}`,
        secret,
      }),
    });
  }

  if (action === "verify") {
    const code = typeof body?.code === "string" ? body.code : "";
    if (!user.twoFactorPending) return json400("no pending enrolment — call enrol first");
    if (!verifyTotp(user.twoFactorPending, code)) return json400("invalid code");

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
      actorUserId: user.id, actorLabel: user.email, role: user.role,
      action: "2FA_ENABLED", targetType: "User", targetId: user.id,
      tenantId: user.tenantId ?? null, severity: "CRIT", payload: {},
    });
    return json({ ok: true, enabled: true });
  }

  if (action === "disable") {
    const code = typeof body?.code === "string" ? body.code : "";
    if (!user.twoFactorSecret) return json400("2FA not currently enabled");
    if (!verifyTotp(user.twoFactorSecret, code)) return json400("invalid code");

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
      actorUserId: user.id, actorLabel: user.email, role: user.role,
      action: "2FA_DISABLED", targetType: "User", targetId: user.id,
      tenantId: user.tenantId ?? null, severity: "CRIT", payload: {},
    });
    return json({ ok: true, enabled: false });
  }

  return json400(`unknown action: ${action}`);
}
