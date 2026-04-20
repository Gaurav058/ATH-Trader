import { authorize, isCtx, json, json400, json403 } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { verifyTotp } from "@/lib/totp";
import { audit } from "@/lib/audit";

/**
 * POST /api/me/2fa/verify-step-up
 * body: { code: string, purpose: string }
 *
 * Used as an authorization check before a high-risk action (withdrawal approve,
 * account freeze, feature flip, KYC approve, etc.).  Caller receives a short-lived
 * token that must be echoed back in the risky action's X-StepUp-Token header.
 *
 * Token is deterministic, signed with NextAuth secret, and valid for 90 seconds
 * and the named `purpose` only.  Audited WARN either way.
 */

import { createHmac } from "crypto";

const STEP_UP_TTL_SEC = 90;

function secret() {
  const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("[STEP-UP] AUTH_SECRET or NEXTAUTH_SECRET must be set");
  return s;
}

function signStepUpToken(userId: string, purpose: string, expSec: number) {
  const payload = `${userId}.${purpose}.${expSec}`;
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS", "BROKER", "CLIENT"], requireTenant: false });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const code: string | undefined = body?.code;
  const purpose: string | undefined = body?.purpose;
  if (!code || !purpose) return json400("code and purpose required");

  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { twoFactorEnabled: true, twoFactorSecret: true, email: true } });
  if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) return json403("2FA not enrolled — cannot step-up");
  const ok = verifyTotp(user.twoFactorSecret, code);

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: ok ? "STEP_UP_VERIFIED" : "STEP_UP_FAILED",
    targetType: "User", targetId: ctx.userId,
    tenantId: ctx.tenantId ?? null, severity: "WARN",
    payload: { purpose },
  });

  if (!ok) return json403("invalid 2FA code");
  const exp = Math.floor(Date.now() / 1000) + STEP_UP_TTL_SEC;
  const token = signStepUpToken(ctx.userId, purpose, exp);
  return json({ token, expiresAt: new Date(exp * 1000).toISOString(), purpose });
}
