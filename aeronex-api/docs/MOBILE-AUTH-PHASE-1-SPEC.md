# Mobile Auth — Phase 1 Backend Spec

**Owner:** AJ / GS / AJJU
**Reviewer:** Gaurav
**Target:** aeronex-api
**Why:** Unblock the AeroNex mobile client (`aeronex-mobile-v2`) login flow. Current state: login UI renders on iPhone via Expo Go preview; tap Continue fails because these endpoints don't exist.
**Date:** 2026-06-08
**Estimated work:** 6–8 hours of one engineer

---

## Why we need separate mobile endpoints

The web client uses NextAuth with httpOnly session cookies. Cookies don't work for native mobile apps — React Native doesn't have a cookie jar that survives app restart cleanly, and we want **explicit token control** so we can rotate refresh tokens, store them in Keychain/Keystore, and revoke individual device sessions.

So mobile gets four new endpoints that return JWT access + refresh tokens via JSON body, not Set-Cookie headers.

The existing web auth (`src/lib/auth.ts`, `[...nextauth]/route.ts`) stays untouched. Mobile and web flows are completely separate.

---

## API contracts

### 1. POST `/api/auth/lookup-realm`

**Auth:** None (public endpoint with rate limiting)

**Purpose:** Step 1 of the mobile login flow. User enters email; mobile app asks the backend "does this email exist, what realm, what tenant, what branding, does it need 2FA?" so it can show the right tenant logo + decide whether to show the TOTP field after password.

**Request:**
```json
{ "email": "user@example.com" }
```

**Response 200 (found):**
```json
{
  "realm": "CLIENT",
  "tenantId": "BRK-1001",
  "tenantName": "Rahmah Box",
  "brandingHints": {
    "brandPrimary": "#e02020",
    "logoUrl": "https://...",
    "displayName": "Rahmah Box"
  },
  "requires2FA": false,
  "accountStatus": "ACTIVE"
}
```

**Response 404:** `{ "error": "no_account_with_email" }` — email not in DB

**Response 423:** `{ "error": "account_locked", "until": "ISO timestamp" }` — too many failed attempts

**Response 429:** `{ "error": "too_many_lookups" }` — rate limit hit

**Rate limit:** 10 per IP per minute, 5 per email per minute. Use existing Upstash Redis from `src/lib/rate-limit.ts`.

**Privacy note:** Don't leak existence vs. realm mismatch. If email exists but realm is BROKER (not CLIENT), still return 404 — DON'T tell a CLIENT-mobile caller "this is a broker account." Same opacity as the web client portal.

**Implementation sketch:**
```typescript
// src/app/api/auth/lookup-realm/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

const Body = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const ok = await rateLimit(`lookup:${ip}`, 10, 60);
  if (!ok) return NextResponse.json({ error: "too_many_lookups" }, { status: 429 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const email = parsed.data.email.toLowerCase();

  const user = await prisma.user.findFirst({
    where: { email, realm: "CLIENT", deletedAt: null },
    include: { tenant: true },
  });

  if (!user || !user.tenant) {
    return NextResponse.json({ error: "no_account_with_email" }, { status: 404 });
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return NextResponse.json(
      { error: "account_locked", until: user.lockedUntil.toISOString() },
      { status: 423 },
    );
  }

  return NextResponse.json({
    realm: user.realm,
    tenantId: user.tenant.id,
    tenantName: user.tenant.name.trim(),
    brandingHints: user.tenant.brandingHints ?? {},
    requires2FA: user.twoFactorEnabled,
    accountStatus: user.status ?? "ACTIVE",
  });
}
```

---

### 2. POST `/api/auth/login-mobile`

**Auth:** None

**Purpose:** Step 2 of mobile login. Email + password (+ optional TOTP) → JWT access token + refresh token + user/tenant payload.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "...",
  "totpCode": "123456"
}
```
`totpCode` is required if the user has `twoFactorEnabled=true`.

**Response 200:**
```json
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "accessTokenExpiresAt": "2026-06-08T22:00:00Z",
  "refreshTokenExpiresAt": "2026-09-08T22:00:00Z",
  "user": {
    "id": "ckxyz...",
    "email": "user@example.com",
    "name": "Real Name",
    "realm": "CLIENT",
    "roles": ["TRADER"]
  },
  "tenant": {
    "id": "BRK-1001",
    "name": "Rahmah Box",
    "brokerPortalPath": "toyota",
    "clientPortalPath": "clientportal",
    "primaryDomain": "rahmahbox.com",
    "brandingHints": { "brandPrimary": "#e02020" }
  }
}
```

**Response 401 (wrong password):** `{ "error": "invalid_credentials" }` — same opacity for email-not-found and password-wrong
**Response 428 (TOTP required):** `{ "error": "totp_required" }` — when 2FA enabled and totpCode missing/wrong
**Response 423:** account locked
**Response 429:** rate limited

**Rate limit:** 5 per IP per minute, 3 per email per minute. Failed attempts increment a counter; after 5 failures lock account for 15 min.

**Token lifetimes:**
- **Access token:** 1 hour, signed with HS256 + `JWT_ACCESS_SECRET`, payload includes `userId`, `tenantId`, `realm`, `iat`, `exp`, `jti`
- **Refresh token:** 90 days, opaque token (32 bytes base64url), stored hashed in `RefreshToken` table. Don't use JWT for refresh — opaque tokens are easier to revoke server-side.

**Argon2id rehash check:** if the user's `passwordHash` is bcrypt (legacy), upgrade it to argon2id silently on successful login. Same pattern as `src/lib/auth.ts` already uses.

**Implementation sketch:**
```typescript
// src/app/api/auth/login-mobile/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAndMaybeRehash } from "@/lib/password-hash";
import { verifyTOTP } from "@/lib/totp";
import { rateLimit } from "@/lib/rate-limit";
import { signAccessToken, issueRefreshToken } from "@/lib/jwt-mobile";
import { z } from "zod";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().regex(/^\d{6}$/).optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!(await rateLimit(`login:${ip}`, 5, 60))) {
    return NextResponse.json({ error: "too_many_attempts" }, { status: 429 });
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { email, password, totpCode } = parsed.data;

  if (!(await rateLimit(`login:email:${email}`, 3, 60))) {
    return NextResponse.json({ error: "too_many_attempts" }, { status: 429 });
  }

  const user = await prisma.user.findFirst({
    where: { email: email.toLowerCase(), realm: "CLIENT", deletedAt: null },
    include: { tenant: true },
  });
  if (!user || !user.tenant) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return NextResponse.json({ error: "account_locked", until: user.lockedUntil }, { status: 423 });
  }

  const pwOk = await verifyAndMaybeRehash(password, user.passwordHash);
  if (!pwOk.ok) {
    await registerFailedAttempt(user.id);
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }
  if (pwOk.rehashedHash) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: pwOk.rehashedHash } });
  }

  if (user.twoFactorEnabled) {
    if (!totpCode) return NextResponse.json({ error: "totp_required" }, { status: 428 });
    if (!(await verifyTOTP(user.twoFactorSecret, totpCode))) {
      await registerFailedAttempt(user.id);
      return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  });

  const deviceId = req.headers.get("x-device-id") ?? null;
  const userAgent = req.headers.get("user-agent") ?? null;

  const accessToken = await signAccessToken({
    userId: user.id,
    tenantId: user.tenant.id,
    realm: user.realm,
  });
  const refresh = await issueRefreshToken({
    userId: user.id,
    tenantId: user.tenant.id,
    deviceId,
    userAgent,
  });

  return NextResponse.json({
    accessToken: accessToken.token,
    refreshToken: refresh.token,
    accessTokenExpiresAt: accessToken.expiresAt,
    refreshTokenExpiresAt: refresh.expiresAt,
    user: { id: user.id, email: user.email, name: user.name, realm: user.realm, roles: user.roles ?? [] },
    tenant: {
      id: user.tenant.id,
      name: user.tenant.name.trim(),
      brokerPortalPath: user.tenant.brokerPortalPath,
      clientPortalPath: user.tenant.clientPortalPath,
      primaryDomain: user.tenant.primaryDomain,
      brandingHints: user.tenant.brandingHints ?? {},
    },
  });
}

async function registerFailedAttempt(userId: string) {
  // Increment counter, lock account after 5 fails for 15 min.
  // Use existing pattern from src/lib/auth.ts.
}
```

---

### 3. POST `/api/auth/refresh-mobile`

**Auth:** None (refresh token in body proves auth)

**Purpose:** Mobile app rotates refresh tokens. Access token TTL = 1h, so every hour-ish the mobile client trades refresh for new pair. Refresh tokens auto-rotate (one-time use, the response includes a new refresh token).

**Request:**
```json
{ "refreshToken": "..." }
```

**Response 200:** Same shape as `login-mobile` (new accessToken + refreshToken + user + tenant).

**Response 401:** `{ "error": "invalid_refresh" }` — token revoked, expired, or unknown
**Response 403:** `{ "error": "user_disabled" }` — user disabled since refresh was issued

**Implementation sketch:**
```typescript
// src/app/api/auth/refresh-mobile/route.ts
export async function POST(req: NextRequest) {
  const { refreshToken } = await req.json();
  if (!refreshToken) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const hashed = hashRefreshToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashed },
    include: { user: { include: { tenant: true } } },
  });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    return NextResponse.json({ error: "invalid_refresh" }, { status: 401 });
  }
  if (!stored.user || stored.user.deletedAt) {
    return NextResponse.json({ error: "user_disabled" }, { status: 403 });
  }

  // One-time use: revoke the old, issue a new pair atomically.
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date(), revokedReason: "rotated" },
  });

  // Sign new access + issue new refresh.
  // ... same as login-mobile ...
}
```

---

### 4. POST `/api/auth/logout-mobile`

**Auth:** None (presenting the refresh token IS the auth)

**Request:**
```json
{ "refreshToken": "..." }
```

**Response 200:** `{ "ok": true }`

**Implementation:**
```typescript
export async function POST(req: NextRequest) {
  const { refreshToken } = await req.json();
  if (!refreshToken) return NextResponse.json({ ok: true });
  const hashed = hashRefreshToken(refreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashed, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: "user_logout" },
  });
  return NextResponse.json({ ok: true });
}
```

**Note:** logout always returns 200 — don't leak whether the token was valid. Idempotent.

---

## Database schema

Add a new Prisma model:

```prisma
model RefreshToken {
  id              String    @id @default(cuid())
  tokenHash       String    @unique  // sha256 of the opaque token
  userId          String
  user            User      @relation(fields: [userId], references: [id])
  tenantId        String
  tenant          Tenant    @relation(fields: [tenantId], references: [id])
  deviceId        String?   // mobile sends X-Device-Id header
  userAgent       String?   // for "Active devices" UI later
  issuedAt        DateTime  @default(now())
  expiresAt       DateTime
  revokedAt       DateTime?
  revokedReason   String?   // "rotated" | "user_logout" | "admin_revoke" | "password_changed"

  @@index([userId, revokedAt])
  @@index([expiresAt])  // for cleanup job
}
```

Migration: `prisma migrate dev --name add_refresh_token`

Cleanup cron job (already-supported pattern in aeronex-api):
```typescript
// Every hour: delete refresh tokens that have been revoked > 7 days
// or are expired and revoked at the same time.
await prisma.refreshToken.deleteMany({
  where: {
    OR: [
      { revokedAt: { lt: subDays(new Date(), 7) } },
      { expiresAt: { lt: new Date() } },
    ],
  },
});
```

---

## New env vars

Add to Vercel prod:

```
JWT_ACCESS_SECRET=<32-byte random hex>     # for access token signing
JWT_REFRESH_HASH_SALT=<32-byte random hex> # for hashing refresh tokens before DB storage
```

Generate:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Add to env-guard so prod boot fails if missing (see `src/lib/env-guard.ts`).

---

## New JWT lib

`src/lib/jwt-mobile.ts`:

```typescript
import * as jose from "jose";
import crypto from "crypto";
import { prisma } from "./prisma";

const ACCESS_TTL_SEC = 60 * 60;                // 1h
const REFRESH_TTL_SEC = 90 * 24 * 60 * 60;     // 90d

export async function signAccessToken(payload: {
  userId: string;
  tenantId: string;
  realm: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const secret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!);
  const expiresAt = new Date(Date.now() + ACCESS_TTL_SEC * 1000);
  const token = await new jose.SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .setJti(crypto.randomUUID())
    .sign(secret);
  return { token, expiresAt };
}

export async function verifyAccessToken(token: string) {
  const secret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!);
  const { payload } = await jose.jwtVerify(token, secret);
  return payload as {
    userId: string;
    tenantId: string;
    realm: string;
    jti: string;
    iat: number;
    exp: number;
  };
}

export function hashRefreshToken(token: string): string {
  const salt = process.env.JWT_REFRESH_HASH_SALT!;
  return crypto.createHmac("sha256", salt).update(token).digest("hex");
}

export async function issueRefreshToken(args: {
  userId: string;
  tenantId: string;
  deviceId: string | null;
  userAgent: string | null;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SEC * 1000);
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashRefreshToken(token),
      userId: args.userId,
      tenantId: args.tenantId,
      deviceId: args.deviceId,
      userAgent: args.userAgent,
      expiresAt,
    },
  });
  return { token, expiresAt };
}
```

---

## Auth middleware for protected mobile routes

After login, every mobile API call (`/api/quotes/*`, `/api/trades/*`, `/api/me/*`, etc.) MUST verify the access token from `Authorization: Bearer <token>` header.

`src/lib/auth-middleware-mobile.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "./jwt-mobile";

export type MobileAuthContext = {
  userId: string;
  tenantId: string;
  realm: string;
};

export async function requireMobileAuth(req: NextRequest): Promise<
  | { ok: true; ctx: MobileAuthContext }
  | { ok: false; res: NextResponse }
> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) {
    return { ok: false, res: NextResponse.json({ error: "no_auth" }, { status: 401 }) };
  }
  try {
    const payload = await verifyAccessToken(auth.slice(7));
    return {
      ok: true,
      ctx: { userId: payload.userId, tenantId: payload.tenantId, realm: payload.realm },
    };
  } catch {
    return { ok: false, res: NextResponse.json({ error: "invalid_token" }, { status: 401 }) };
  }
}
```

Usage in existing routes (additive — existing NextAuth cookie auth keeps working for web):

```typescript
export async function GET(req: NextRequest) {
  // Try mobile JWT first, fall back to NextAuth cookie.
  const mobileAuth = await requireMobileAuth(req);
  let userId: string, tenantId: string;
  if (mobileAuth.ok) {
    userId = mobileAuth.ctx.userId;
    tenantId = mobileAuth.ctx.tenantId;
  } else {
    const session = await getServerSession(authOptions);
    if (!session?.user) return mobileAuth.res; // 401 from mobile path
    userId = session.user.id;
    tenantId = session.user.tenantId;
  }
  // ... rest of handler ...
}
```

---

## Security review checklist

Before shipping to prod:

- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_HASH_SALT` set in prod env, NOT in code or git
- [ ] env-guard hard-fails if either is missing on prod boot
- [ ] Access token TTL ≤ 1h (compromise window limit)
- [ ] Refresh tokens stored only hashed in DB (never plaintext)
- [ ] Refresh tokens are one-time use (rotated on every refresh)
- [ ] Rate limits on lookup-realm AND login-mobile (per IP + per email)
- [ ] Failed login attempts increment counter; lock account after N (existing pattern)
- [ ] Same opacity for "wrong password" and "no such email" (both return 401 `invalid_credentials`)
- [ ] CLIENT-realm mobile can't look up BROKER-realm users
- [ ] Logout always returns 200 (no leak whether token was valid)
- [ ] All errors logged with audit entry (existing pattern in `src/lib/audit.ts`)
- [ ] CORS: mobile native fetch doesn't need CORS, but make sure these endpoints DON'T expose Set-Cookie or otherwise interfere with web auth

---

## Test plan

### Manual happy path (after deploy)

```bash
# 1. Lookup realm
curl -X POST https://api.aeronexsoftsolutions.com/api/auth/lookup-realm \
  -H 'content-type: application/json' \
  -d '{"email":"athbusinesslive+rahmahbox-phasec@gmail.com"}'
# Expect: 200 { realm: "CLIENT", tenantId: "BRK-1001", ... }

# 2. Login
curl -X POST https://api.aeronexsoftsolutions.com/api/auth/login-mobile \
  -H 'content-type: application/json' \
  -d '{"email":"athbusinesslive+rahmahbox-phasec@gmail.com","password":"<actual>"}'
# Expect: 200 { accessToken, refreshToken, user, tenant }

# 3. Use access token on a protected endpoint
curl https://api.aeronexsoftsolutions.com/api/me \
  -H "Authorization: Bearer <accessToken>"
# Expect: 200 user object

# 4. Refresh
curl -X POST https://api.aeronexsoftsolutions.com/api/auth/refresh-mobile \
  -H 'content-type: application/json' \
  -d '{"refreshToken":"<refreshToken>"}'
# Expect: 200 new pair

# 5. Logout
curl -X POST https://api.aeronexsoftsolutions.com/api/auth/logout-mobile \
  -H 'content-type: application/json' \
  -d '{"refreshToken":"<refreshToken>"}'
# Expect: 200 { ok: true }

# 6. Refresh with revoked token fails
curl -X POST https://api.aeronexsoftsolutions.com/api/auth/refresh-mobile \
  -H 'content-type: application/json' \
  -d '{"refreshToken":"<revoked>"}'
# Expect: 401 invalid_refresh
```

### Mobile end-to-end test

1. Open mobile app preview link in Expo Go.
2. Enter email `athbusinesslive+rahmahbox-phasec@gmail.com` on login screen.
3. Tap Continue.
   - **Expected:** Password field replaces email field. "Rahmah Box" appears under "AeroNex Trader" title.
4. Enter password.
5. Tap Sign In.
   - **Expected:** Tabs appear at bottom (Trade, Positions, History, Wallet, Profile). Trade tab shows market watch.

### Automated tests

Add to `src/__tests__/api/auth/`:

- `lookup-realm.test.ts` — happy path, 404, 423 locked, 429 rate-limited, CLIENT-only opacity
- `login-mobile.test.ts` — happy path, wrong password, account locked, 2FA required, 2FA wrong, rate-limited
- `refresh-mobile.test.ts` — happy path, revoked token, expired token, user disabled, token rotation correctness
- `logout-mobile.test.ts` — happy path, unknown token returns 200, idempotent

---

## Acceptance criteria

- [ ] All 4 endpoints deployed to prod
- [ ] `RefreshToken` Prisma model migrated
- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_HASH_SALT` env vars set in Vercel prod
- [ ] env-guard hard-fails on prod boot without those vars
- [ ] Manual curl test passes all 6 steps above
- [ ] Mobile e2e test: login via Expo Go preview link succeeds, tabs render
- [ ] Audit log entries written for every login attempt (success and failure)
- [ ] Existing web auth (NextAuth cookies) still works untouched
- [ ] PRs reviewed by Gaurav before merging to main
- [ ] Cleanup cron job for expired refresh tokens added

---

## Out of scope (later phases)

- Push notification token registration (Phase 4 of `MOBILE-ROADMAP.md`)
- Active devices management UI ("you're signed in on 3 devices, revoke other") — Phase 5
- Refresh token family detection (if old refresh used after rotation, revoke entire family — anti-stolen-token defense) — Phase 5 security hardening
- Biometric step-up auth on login-mobile (mobile already does device-local biometric unlock; backend step-up for high-value actions later)
- SSO / OAuth providers (Apple, Google) — Phase 6

---

## Slack thread

When you start work on this, post in `#aeronex-mobile`:

> Starting Phase 1 mobile auth backend. ETA ~6h. Will land 4 endpoints + RefreshToken model + JWT lib. Spec: aeronex-api/docs/MOBILE-AUTH-PHASE-1-SPEC.md. Will ping for review before merging.

When done:

> Phase 1 mobile auth backend deployed. Mobile preview link should now allow real login. Test: open the Expo Go preview, enter your email + password, you should land on the Trade tab. Issues → DM.

---

## Files to create / change

```
aeronex-api/
├── prisma/
│   └── schema.prisma                                        # +RefreshToken model
├── src/
│   ├── lib/
│   │   ├── jwt-mobile.ts                                    # NEW
│   │   └── auth-middleware-mobile.ts                        # NEW
│   ├── app/api/
│   │   └── auth/
│   │       ├── lookup-realm/route.ts                        # NEW
│   │       ├── login-mobile/route.ts                        # NEW
│   │       ├── refresh-mobile/route.ts                      # NEW
│   │       └── logout-mobile/route.ts                       # NEW
│   └── __tests__/api/auth/
│       ├── lookup-realm.test.ts                             # NEW
│       ├── login-mobile.test.ts                             # NEW
│       ├── refresh-mobile.test.ts                           # NEW
│       └── logout-mobile.test.ts                            # NEW
└── docs/
    └── MOBILE-AUTH-PHASE-1-SPEC.md                          # this file
```
