/**
 * POST /api/auth/login-mobile
 *
 * Step 2 of the mobile login flow. Verifies email + password (+ TOTP if 2FA
 * enabled) and returns a session token the mobile app stores in Keychain.
 *
 * Consumer: aeronex-mobile-v2 / src/lib/api-client.ts -> loginWithPassword()
 *
 * Response shape MUST match the mobile's LoginResp type.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAndMaybeRehash } from "@/lib/password-hash";
import { verifyTotp } from "@/lib/totp";
import { audit } from "@/lib/audit";
import { createRateLimiter } from "@/lib/rate-limit";
import { z } from "zod";
import { issueMobileSession, CORS_HEADERS } from "@/lib/mobile-auth";

// Per-IP rate limit: 5 attempts / minute.
const ipLimiter = createRateLimiter({ windowMs: 60_000, max: 5 });
// Per-email rate limit: 3 attempts / minute (additional layer).
const emailLimiter = createRateLimiter({ windowMs: 60_000, max: 3 });

/**
 * Fire-and-forget audit entry. Never throws.
 */
function safeAudit(args: {
  action: string;
  targetId: string;
  tenantId: string | null;
  actorUserId?: string | null;
  payload?: unknown;
}): Promise<void> {
  return audit({
    action: args.action,
    targetType: "auth.login_mobile",
    targetId: args.targetId,
    tenantId: args.tenantId,
    actorUserId: args.actorUserId ?? null,
    actorLabel: "mobile-client",
    role: "TRADER",
    payload: args.payload,
  }).catch(() => {
    // never propagate audit failures
  });
}

const Body = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
  totpCode: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  let parsed: ReturnType<typeof Body.safeParse> | undefined;
  try {
    parsed = Body.safeParse(await req.json());
  } catch {
    return NextResponse.json(
      { error: "bad_json" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  if (!parsed || !parsed.success) {
    return NextResponse.json(
      { error: "bad_request" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const { email, password, totpCode } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  // Rate limit: IP + email.
  if (!ipLimiter.check(`login-mobile:ip:${ip}`)) {
    return NextResponse.json(
      { error: "too_many_attempts" },
      { status: 429, headers: CORS_HEADERS },
    );
  }
  if (!emailLimiter.check(`login-mobile:email:${normalizedEmail}`)) {
    return NextResponse.json(
      { error: "too_many_attempts" },
      { status: 429, headers: CORS_HEADERS },
    );
  }

  // CLIENT realm only for mobile.
  const user = await prisma.user.findFirst({
    where: { email: normalizedEmail, realm: "CLIENT" },
    include: { tenant: true },
    orderBy: { createdAt: "asc" },
  });

  if (!user || !user.tenant) {
    void safeAudit({
      action: "auth.login_mobile.unknown_email",
      targetId: normalizedEmail,
      tenantId: null,
      payload: { ip },
    });
    return NextResponse.json(
      { error: "invalid_credentials" },
      { status: 401, headers: CORS_HEADERS },
    );
  }

  // Password check.
  let verify;
  try {
    verify = await verifyAndMaybeRehash(password, user.passwordHash);
  } catch (err) {
    console.error("[login-mobile] password verify error", err);
    return NextResponse.json(
      { error: "server_error" },
      { status: 500, headers: CORS_HEADERS },
    );
  }

  if (!verify.ok) {
    void safeAudit({
      action: "auth.login_mobile.bad_password",
      targetId: user.id,
      tenantId: user.tenant.id,
      actorUserId: user.id,
      payload: { ip, email: normalizedEmail },
    });
    return NextResponse.json(
      { error: "invalid_credentials" },
      { status: 401, headers: CORS_HEADERS },
    );
  }

  // Best-effort: silently upgrade legacy bcrypt → argon2id on successful login.
  if (verify.rehashedHash) {
    try {
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: verify.rehashedHash },
      });
    } catch {
      // non-fatal; the next login will retry the rehash
    }
  }

  // 2FA. Only enforced if the user has enrolled.
  if (user.twoFactorEnabled && user.twoFactorSecret) {
    if (!totpCode) {
      return NextResponse.json(
        { error: "totp_required" },
        { status: 428, headers: CORS_HEADERS },
      );
    }
    const totpOk = verifyTotp(user.twoFactorSecret, totpCode);
    if (!totpOk) {
      void safeAudit({
        action: "auth.login_mobile.bad_totp",
        targetId: user.id,
        tenantId: user.tenant.id,
        actorUserId: user.id,
        payload: { ip },
      });
      return NextResponse.json(
        { error: "invalid_credentials" },
        { status: 401, headers: CORS_HEADERS },
      );
    }
  }

  // Record login on user row (mirrors web auth behavior).
  const userAgent = req.headers.get("user-agent") ?? null;

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: ip ?? undefined,
        lastLoginUa: userAgent ?? undefined,
      },
    });
  } catch {
    // non-fatal
  }

  // Issue session.
  const session = await issueMobileSession({
    userId: user.id,
    ip,
    userAgent,
  });

  void safeAudit({
    action: "auth.login_mobile.success",
    targetId: user.id,
    tenantId: user.tenant.id,
    actorUserId: user.id,
    payload: { ip, userAgent },
  });

  return NextResponse.json(
    {
      // Mobile expects `token` + `refreshToken`. We're using the same opaque
      // session token for both for now; a separate RefreshToken model will
      // ship in v0.4 once we move beyond the smoke-test phase.
      token: session.token,
      refreshToken: session.token,
      user: {
        id: user.id,
        email: user.email,
        realm: user.realm,
        role: user.role,
        tenantId: user.tenant.id,
        name: user.name,
        twoFactorEnabled: !!user.twoFactorEnabled,
      },
      tenant: {
        id: user.tenant.id,
        // CLAUDE.md: BRK-1001 tenant name has a trailing space.
        name: user.tenant.name.trim(),
        brandingHints: {},
      },
    },
    { status: 200, headers: CORS_HEADERS },
  );
}
