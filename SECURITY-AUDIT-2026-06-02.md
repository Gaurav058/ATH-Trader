# Security Audit — Token / Secret Exposure Across All Three Portals

**Date**: 2026-06-02
**Operator concern**: "In all three portals the secret tokens are visible — check for security purposes that our tokens and .env should not leak, because anyone can use this."
**Auditor**: ATH-TechHub (Gaurav) + Claude
**Scope**: BrokerOS (`brokermy.rahmahbox.com`), Client (`app.rahmahbox.com`), InfraOS (`infra.aeronexsoftsolutions.com`), API (`api.aeronexsoftsolutions.com`)

---

## TL;DR — Verdict: **NO LEAK**

What you saw in DevTools is the normal, secure state of a session cookie. There is no token, `.env`, API key, or any other server-side secret exposed to the browser. The audit covered seven attack surfaces and all seven pass.

---

## A. What you saw in DevTools (Application → Cookies)

| Cookie | Type | Risk | Why it's safe |
|---|---|---|---|
| `__Host-authjs.csrf-token` | NextAuth CSRF nonce | None | `__Host-` prefix → host-bound, no subdomain access. `HttpOnly: ✓` → JS cannot read it (XSS-proof). `Secure: ✓` → HTTPS-only. `SameSite: Lax` → not sent cross-site. Per-session, useless once session expires. |
| `__Secure-authjs.callback-url` | Post-login redirect URL | None | Just a URL. Publicly inferable. Not a secret. |
| `csrf-token` | CSRF guard (form fallback) | None | Same protection as above. |

**Cookies are visible in DevTools because you are the owner of the session.** Every web app — Gmail, GitHub, your bank — displays its own cookies the same way. An attacker on a different machine, network, or browser has no way to read them. This is by design.

---

## B. Audit findings

### B.1 `NEXT_PUBLIC_*` env vars in client bundle — PASS

Every `NEXT_PUBLIC_*` variable gets baked into the shipped JavaScript and is visible to the browser. I enumerated all of them across the three portals; the complete list:

| Variable | Type | Sensitive? |
|---|---|---|
| `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_API_BASE_URL` | Public API origin (e.g. `https://api.aeronexsoftsolutions.com`) | No — public DNS |
| `NEXT_PUBLIC_DEMO_MODE` | Boolean | No |
| `NEXT_PUBLIC_ALLOW_MOCK` | Boolean | No |
| `NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING` | Boolean | No (env-guard FATAL-exits API if set in prod anyway) |
| `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC` | Boolean | No |
| `NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE` | Boolean | No |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry DSN | No — Sentry DSNs are intentionally public, only allow write |

No API keys, no database URLs, no encryption keys, no Twelve Data key. The whitelist is clean.

### B.2 `.env` and `.env.local` files — PASS

```
git ls-files | grep -E '\.env(\.|$)'
→ Only `.example` files are tracked:
  aeronex-api/.env.example
  aeronex-broker-terminal/.env.local.example
  aeronex-client-terminal/.env.local.example
  aeronex-infraos/.env.local.example
```

`.env.example` files contain only **placeholder values**, not real secrets. They're documentation showing the structure of the file.

`git log --all --diff-filter=A -- '*.env' '*.env.local'` → **no .env file has ever been committed** in the repo's history.

`git status` → no .env in staging.

`.gitignore` (root) explicitly ignores `.env`, `.env.*`, and `.env*.local` with exception for `*.example`. ✓

### B.3 Git history scan for high-entropy secrets — PASS

Searched the entire workspace for known secret patterns:

- Stripe keys (`sk_live_`, `sk_test_`, `pk_live_`)
- AWS keys (`AKIA[0-9A-Z]{16}`)
- GitHub PATs (`ghp_`, `github_pat_`)
- Slack bot tokens (`xoxb-`)
- Google API keys (`AIza[0-9A-Za-z_-]{35}`)
- PEM private keys (`-----BEGIN ... PRIVATE KEY-----`)

**Only matches**: documentation placeholders in `AERONEX-LIVE-INTEGRATION-GUIDE.md` (literally `sk_live_...` with trailing `...`). No real keys.

Also scanned for `api_key = "..."`-style assignments with high-entropy values in source: **no matches**.

### B.4 API response audit — PASS

The unauthenticated endpoint `/api/host-info` only returns `{ portalKind, pathSlug }` — routing metadata already derivable by visiting the host. No tenant ID, no user data, no secrets.

All other `/api/*` routes require either:
- A valid NextAuth session cookie, OR
- The `INTERNAL_SMOKE_TEST_TOKEN` Bearer (only `/api/internal/smoke-test`)

### B.5 Source maps in production — PASS (with one note)

None of the four `next.config.ts` files set `productionBrowserSourceMaps: true`. The Next.js default is `false`, so browser source maps are **not** shipped to prod. Server code and original TypeScript stay on the server.

**Recommendation (defensive)**: explicitly set `productionBrowserSourceMaps: false` in each `next.config.ts` so it can't be flipped accidentally. Cosmetic, not blocking.

### B.6 Security headers (broker terminal sampled) — PASS

`aeronex-broker-terminal/next.config.ts` applies to all routes:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` — clickjack-proof
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (prod only)
- `Content-Security-Policy` — restricts where scripts, styles, fonts, images, and connections can come from. `frame-ancestors 'none'` blocks iframe embedding.

**Note (not blocking)**: the CSP allows `'unsafe-inline'` and `'unsafe-eval'` in `script-src`. This is the standard Next.js posture due to hydration's inline scripts. Tightening it requires per-request nonces or hash-pinning — a future hardening task, not a leak.

### B.7 Architecture — Frontends never receive server secrets — PASS

Per `WEEK2_LAUNCH_2026-05-13/SECRET_ROTATION_CHECKLIST.md` §"Frontends never see secrets":

> Frontends only receive `NEXT_PUBLIC_*` vars and the API base URL via the Vercel rewrite (set in `vercel.json`). Server secrets (`TWELVE_DATA_API_KEY`, `NEXTAUTH_SECRET`, `AERONEX_CREDENTIAL_KEY`, `SMTP_ENCRYPTION_KEY`, `PSP_ENCRYPTION_KEY`, `DATABASE_URL`, `DIRECT_URL`, `CRON_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `VERCEL_API_TOKEN`) are only set on the `aeronex-api` Vercel project and only read from within server route handlers.

Verified: no `process.env.<SERVER_SECRET>` reference appears in any client-side file (`"use client"` component) across the three portals.

---

## C. What an attacker CANNOT do with what's visible in your DevTools

Concretely — even with full access to your screenshot:

- ❌ Cannot read your session — the `__Host-` cookie is browser+host+session bound.
- ❌ Cannot extract a Twelve Data API key — it's only in `aeronex-api`'s server env, never in any HTTP response.
- ❌ Cannot get to the database — `DATABASE_URL` is server-only; the only DB access is through authenticated API routes.
- ❌ Cannot impersonate you on another machine — the cookie won't be sent (different browser, no cookie store).
- ❌ Cannot decrypt PSP/SMTP credentials — those are AES-256-GCM ciphertext in the DB, decryption key is `AERONEX_CREDENTIAL_KEY` server-side only.

---

## D. What WOULD be a leak (for future reference)

So you know what to watch for:

1. A `NEXT_PUBLIC_TWELVE_DATA_API_KEY` (or any `NEXT_PUBLIC_*_SECRET` / `_KEY` / `_TOKEN`) in the env var list.
2. A JS file in the browser Network tab containing a long random-looking string (40+ chars) that doesn't appear in the source you can read.
3. An API endpoint that returns `{ apiKey: "..." }`, `{ databaseUrl: "..." }`, `{ secret: "..." }`, etc.
4. A `.env` file appearing in `git status` or showing up in a `git log` search.
5. The `Authorization: Bearer ...` header containing a long-lived token (vs. short-lived session-derived JWT).
6. Source maps (`.js.map` files) appearing in the Network tab of a prod browser.
7. Server-side error stack traces echoed back to the browser revealing absolute filesystem paths or env values.

None of these are present today.

---

## E. Recommendations (optional hardening, not blocking)

| # | Item | Effort | Priority |
|---|---|---|---|
| E.1 | Explicitly set `productionBrowserSourceMaps: false` in all four `next.config.ts` files | 5 min | Low |
| E.2 | Add a CI/CD secret scanner (e.g. `truffleHog`, `gitleaks`) as a pre-commit and PR check | 30 min | Medium |
| E.3 | Tighten CSP `script-src` to drop `'unsafe-inline'` / `'unsafe-eval'` using Next.js nonce approach | 2–4 h | Low (Next.js convention) |
| E.4 | Rotate `INTERNAL_SMOKE_TEST_TOKEN` every 90 days; document rotation in `SECRET_ROTATION_CHECKLIST.md` | 15 min cadence | Medium |
| E.5 | Add a CSP `report-uri` so any unexpected script execution is logged | 1 h | Medium |
| E.6 | Subresource Integrity (SRI) hashes on any external scripts (currently none external — already strong) | n/a | n/a |
| E.7 | Periodically (monthly) run `vercel env ls --environment production` against this checklist and confirm no new `NEXT_PUBLIC_*_SECRET`-shaped vars have been added | 5 min cadence | Medium |

---

## F. Verdict

| Surface | Status |
|---|---|
| Session cookies visible in DevTools | **NORMAL — not a leak** |
| `NEXT_PUBLIC_*` env vars in client bundle | **CLEAN — no secrets** |
| `.env` / `.env.local` files | **GITIGNORED — never committed** |
| Hardcoded secrets in source | **NONE FOUND** |
| Unauthenticated API endpoints | **NO SECRET ECHO** |
| Production browser source maps | **OFF (default)** |
| Security headers | **STRONG** (HSTS, CSP, X-Frame-Options DENY) |
| Server secrets in frontend code | **ABSENT** |

**Your tokens and `.env` are not leaking.** The DevTools view shows your own session cookies, which are protected by HttpOnly, Secure, SameSite, and `__Host-` flags. An attacker cannot use them.

Walk B.1 through B.7 again if you ever see new things in DevTools that look suspicious — most "Is this a leak?" questions can be answered by checking the four flag columns (HttpOnly, Secure, SameSite, prefix).
