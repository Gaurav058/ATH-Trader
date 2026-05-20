import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import type { Realm, Role } from "@prisma/client";
import { recordLoginEvent, coarseGeoHint } from "@/lib/login-audit";
import { verifyTotp } from "@/lib/totp";
import { verifyAndMaybeRehash } from "@/lib/password-hash";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      realm: Realm;
      role: Role;
      tenantId: string | null;
      mustChangePassword: boolean;
    };
  }
}
// JWT fields are accessed via type assertions in callbacks below.
// Module augmentation for next-auth/jwt is fragile in v5 beta, so we cast instead.

function clientInfo(req: Request | undefined): { ip: string | null; ua: string | null } {
  if (!req) return { ip: null, ua: null };
  const h = req.headers;
  const fwd = h.get("x-forwarded-for");
  const ip = (fwd?.split(",")[0]?.trim()) || h.get("x-real-ip") || null;
  const ua = h.get("user-agent") || null;
  return { ip, ua };
}

// ─── Startup secret validation ────────────────────────────────────────
const BANNED_SECRETS = [
  "dev-secret-change-me-to-something-random-32-chars",
  "change-me",
  "secret",
  "your-secret-here",
];
const secret = process.env.AUTH_SECRET ?? "";
if (!secret || secret.length < 32 || BANNED_SECRETS.includes(secret)) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[AUTH FATAL] AUTH_SECRET is missing, too short (< 32 chars), or still set to the dev placeholder. " +
      "Generate a proper secret with: openssl rand -hex 32"
    );
  } else {
    console.warn(
      "[AUTH WARN] AUTH_SECRET is a dev placeholder. Run `openssl rand -hex 32` and update .env before deploying."
    );
  }
}

// ─── 2FA local-testing bypass — TRIPLE-GATE ──────────────────────────
// All THREE conditions must hold to skip TOTP. Any one fails → 2FA enforced.
//   Gate 1: NODE_ENV !== 'production'  OR  NEXTAUTH_URL is localhost
//   Gate 2: AERONEX_ENV !== 'prod'     (explicit deployment-tier marker)
//   Gate 3: incoming request Host header is localhost/127.0.0.1/::1
// AND the operator must opt-in via DISABLE_2FA_FOR_LOCAL_TESTING=1.
// Production env-guard already refuses boot if DISABLE_2FA_FOR_LOCAL_TESTING=1
// when NODE_ENV=production AND host is not localhost — this is defence in depth.
const authUrl = process.env.NEXTAUTH_URL ?? "";
const isLocalAuthHost = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(authUrl);
const isProdHost = process.env.NODE_ENV === "production" && !isLocalAuthHost;
const aeronexEnv = (process.env.AERONEX_ENV ?? "").toLowerCase();
const bypassFlag = process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1";

const LOCALHOST_HOSTNAME_RE = /^(localhost|127\.0\.0\.1|\[?::1\]?)(:\d+)?$/i;

function requestIsLocalhost(req: Request | undefined): boolean {
  if (!req) return false;
  const host = req.headers.get("host") ?? "";
  return LOCALHOST_HOSTNAME_RE.test(host);
}

function shouldSkipTotp(req: Request | undefined): boolean {
  if (!bypassFlag) return false;
  if (isProdHost) return false;             // gate 1
  if (aeronexEnv === "prod") return false;  // gate 2
  if (!requestIsLocalhost(req)) return false; // gate 3 (per-request)
  return true;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Security posture (broker / financial controls):
  //   • maxAge 1h — absolute session lifetime. After 1h, the JWT is invalid
  //     regardless of activity, forcing a fresh credential entry.
  //   • updateAge 5min — if the user is active, the JWT is re-signed every
  //     5 minutes. This keeps an active session alive within the 1h cap.
  //   • A separate client-side idle-timeout in SessionProvider auto-signs-out
  //     after 15 minutes of no mouse/keyboard/touch activity (defense in depth).
  session: { strategy: "jwt", maxAge: 60 * 60, updateAge: 60 * 5 },
  trustHost: true,
  // Defense in depth: never let NextAuth render its default sign-in/error UI
  // on the API host. Any direct hit on /api/auth/signin or /api/auth/error
  // is bounced to /login, which redirects users back to the proper portal.
  pages: { signIn: "/login", signOut: "/login", error: "/login" },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        realm: { label: "Realm", type: "text" },
        totpCode: { label: "2FA Code", type: "text" },
      },
      async authorize(c, req) {
        // ─── Defense-in-depth: wrap the entire body so unexpected exceptions
        // (Prisma timeouts, totp/argon2 failures, audit DB outage, etc.) become
        // a clean 401 (return null) instead of bubbling up as a 500 from
        // NextAuth's /api/auth/callback/credentials route. The full stack is
        // logged so we can diagnose without breaking the user-facing flow.
        const { ip, ua } = clientInfo(req);
        const geoHint = coarseGeoHint(ip);
        const emailRaw = c?.email ? String(c.email) : "";
        const identifier = emailRaw.toLowerCase().trim();
        try {
          if (!identifier || !c?.password) {
            await recordLoginEvent({ email: identifier || "(empty)", outcome: "UNKNOWN_USER", ip, userAgent: ua, geoHint });
            return null;
          }

          // Support login by Client ID (CL-XXXX format) or email
          let user;
          let email = identifier;
          const isClientId = /^cl-\d+$/i.test(identifier);

          // R2: email is unique only per (realm, tenantId). If the login
          // form provided a realm hint, narrow on it; otherwise findFirst
          // returns the first match and the post-lookup realm-mismatch
          // check (below) still enforces correctness.
          const realmHint = c?.realm ? (String(c.realm) as Realm) : undefined;

          if (isClientId) {
            // CL-XXXX is tenant-scoped. Resolve Client → tenantId + email,
            // then look up the CLIENT user precisely.
            const client = await prisma.client.findFirst({
              where: { code: identifier.toUpperCase() },
              select: { email: true, tenantId: true },
            });
            if (!client) {
              await recordLoginEvent({ email: identifier, outcome: "UNKNOWN_USER", ip, userAgent: ua, geoHint });
              return null;
            }
            email = client.email;
            user = await prisma.user.findUnique({
              where: { realm_tenantId_email: { realm: "CLIENT", tenantId: client.tenantId, email } },
            });
          } else {
            user = await prisma.user.findFirst({
              where: { email, ...(realmHint ? { realm: realmHint } : {}) },
            });
          }

          if (!user) {
            await recordLoginEvent({ email, outcome: "UNKNOWN_USER", ip, userAgent: ua, geoHint });
            return null;
          }
          if (c.realm && String(c.realm) !== user.realm) {
            await recordLoginEvent({ userId: user.id, email, realm: user.realm, outcome: "REALM_MISMATCH", ip, userAgent: ua, geoHint });
            return null;
          }
          const verify = await verifyAndMaybeRehash(String(c.password), user.passwordHash);
          if (!verify.ok) {
            await recordLoginEvent({ userId: user.id, email, realm: user.realm, outcome: "BAD_PASSWORD", ip, userAgent: ua, geoHint });
            return null;
          }
          if (verify.rehashedHash) {
            // Best-effort upgrade from bcrypt → argon2id; do not fail login on persist error.
            try {
              await prisma.user.update({ where: { id: user.id }, data: { passwordHash: verify.rehashedHash } });
            } catch {
              /* swallow — next login will retry */
            }
          }

          // 2FA enforcement — disabled only when ALL bypass gates pass (local testing).
          if (!shouldSkipTotp(req) && user.twoFactorEnabled && user.twoFactorSecret) {
            const code = c?.totpCode ? String(c.totpCode) : "";
            if (!code) {
              await recordLoginEvent({ userId: user.id, email, realm: user.realm, outcome: "TOTP_REQUIRED", ip, userAgent: ua, geoHint });
              return null;
            }
            if (!verifyTotp(user.twoFactorSecret, code)) {
              await recordLoginEvent({ userId: user.id, email, realm: user.realm, outcome: "TOTP_FAILED", ip, userAgent: ua, geoHint });
              return null;
            }
          }

          await recordLoginEvent({ userId: user.id, email, realm: user.realm, outcome: "SUCCESS", ip, userAgent: ua, geoHint });
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            realm: user.realm,
            role: user.role,
            tenantId: user.tenantId,
            mustChangePassword: user.mustChangePassword,
          } as never;
        } catch (error) {
          // Top-level safety net. Log full stack for diagnostics, then surface
          // as null so the user sees "Invalid credentials" rather than 500.
          // Most likely causes if this fires: DB unreachable, prisma client
          // out of sync with schema, argon2/totp native module failure.
          const msg = error instanceof Error ? error.message : String(error);
          const stack = error instanceof Error ? error.stack : undefined;
          console.error(`[auth.authorize] unhandled error for email="${identifier}": ${msg}`);
          if (stack) console.error(stack);
          try {
            await recordLoginEvent({ email: identifier || "(empty)", outcome: "UNKNOWN_USER", ip, userAgent: ua, geoHint });
          } catch {
            /* if audit itself is dead, just give up — already logged above */
          }
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as { id: string; realm: Realm; role: Role; tenantId: string | null; mustChangePassword: boolean };
        token.uid = u.id;
        token.realm = u.realm;
        token.role = u.role;
        token.tenantId = u.tenantId;
        token.mustChangePassword = u.mustChangePassword;
      }
      return token;
    },
    async session({ session, token }) {
      const u = session.user as unknown as Record<string, unknown>;
      u.id = token.uid;
      u.realm = token.realm;
      u.role = token.role;
      u.tenantId = token.tenantId;
      u.mustChangePassword = token.mustChangePassword ?? false;
      return session;
    },
  },
});
