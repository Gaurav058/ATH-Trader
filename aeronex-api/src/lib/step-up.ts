import { createHmac } from "crypto";
import { NextResponse } from "next/server";

/**
 * Step-up 2FA token utilities.
 *
 * After a user verifies a TOTP via POST /api/me/2fa/verify-step-up they receive
 * a short-lived HMAC token tied to (userId, purpose, exp).  Sensitive routes
 * should require the token via the `X-StepUp-Token` request header and call
 * `requireStepUp(req, userId, purpose)` before proceeding.
 */

function secret() {
  const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("[STEP-UP] AUTH_SECRET or NEXTAUTH_SECRET must be set");
  return s;
}

export function verifyStepUpToken(token: string | null | undefined, userId: string, purpose: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [uid, p, expStr, sig] = parts;
  if (uid !== userId || p !== purpose) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expect = createHmac("sha256", secret()).update(`${uid}.${p}.${expStr}`).digest("base64url");
  return expect === sig;
}

/**
 * If step-up is not satisfied, returns a 428 NextResponse ready to be returned
 * from the route handler.  On success returns null.
 */
export function requireStepUp(req: Request, userId: string, purpose: string): NextResponse | null {
  // Global kill-switch for environments where 2FA step-up is not mandatory (e.g. demo seeds).
  if (process.env.STEP_UP_REQUIRED === "false" || process.env.STEP_UP_REQUIRED === "0") return null;
  const token = req.headers.get("x-stepup-token");
  if (verifyStepUpToken(token, userId, purpose)) return null;
  return NextResponse.json(
    { error: "step_up_required", purpose, hint: "POST /api/me/2fa/verify-step-up with your TOTP code and this purpose, then retry with X-StepUp-Token header." },
    { status: 428 },
  );
}
