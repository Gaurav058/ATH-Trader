# AeroNex / ATH-Trader — Fable 5 Migration Handover

> **READ THIS FIRST.** This document is a self-contained context transfer for a fresh Claude (codename **Fable 5**) picking up the AeroNex multi-tenant fintech broker SaaS. It is written to be read end-to-end **before** the first tool call so Fable 5 doesn't waste turns re-deriving facts that are already locked in.
>
> **If anything in this document contradicts the codebase, the codebase wins** — but update this document immediately, then proceed.
>
> **Last update:** 2026-06-12 (end of Phase 5E shipping window)
> **Authored by:** prior Claude session `epic-upbeat-babbage`
> **Operator:** Gaurav Singh (ATH-TechHub) — `athbusinesslive@gmail.com`

---

## 0. Fable 5 boot sequence — DO THIS BEFORE ANY OTHER TOOL CALL

Run these checks in order. Each step has a "expected" outcome. If the expected outcome doesn't match, take the listed remediation action **first** before continuing.

### 0.1 — Confirm workspace folder is mounted

```bash
ls /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader | head -20
```

**Expected:** see `aeronex-api/`, `aeronex-infraos/`, `aeronex-broker-terminal/`, `aeronex-client-terminal/`, `aeronex-mobile-v2/`, `CLAUDE.md`, this file.

**If missing:** the user has not mounted their workspace folder. Use the `request_cowork_directory` tool with `path: "~/Documents/ATH-Trader"` (or whichever path the user prefers). Do NOT proceed until the folder is visible.

### 0.2 — Confirm git connectivity

```bash
cd /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader && git status --short && git branch --show-current && git remote -v
```

**Expected:**
- branch = `main`
- remote = `https://github.com/ATHbusiness/ATH_Trader.git`
- Some uncommitted changes from the prior session's Phase 5E work (see §11 — Known Issues)

**If `origin` missing:** ask the user to re-authenticate to GitHub. Don't push without confirming credentials.

### 0.3 — Confirm Vercel CLI authenticated

```bash
cd /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader/aeronex-api && npx vercel whoami 2>&1 | head -3
```

**Expected:** `> athbusiness-projects` (or similar). If unauthenticated, ask the user to run `npx vercel login` in their own terminal — Claude must not enter credentials.

### 0.4 — Confirm Prisma client regeneration is possible

```bash
cd /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader/aeronex-api && PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1 npx prisma generate 2>&1 | tail -3
```

**Expected:** "Generated Prisma Client" success message.

**If 403 on engine download:** the sandbox can't reach `binaries.prisma.sh`. This is normal in the Cowork sandbox; the **existing generated client on disk is usable** — proceed without regenerating. Just don't expect new Prisma schema fields to appear in type completion until the user runs `prisma generate` locally.

### 0.5 — Type-check all four projects

```bash
cd /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader && \
  (cd aeronex-api && npx tsc --noEmit -p . ; echo "api=$?") && \
  (cd aeronex-infraos && npx tsc --noEmit -p . ; echo "infraos=$?") && \
  (cd aeronex-broker-terminal && npx tsc --noEmit -p . ; echo "broker=$?") && \
  (cd aeronex-client-terminal && npx tsc --noEmit -p . ; echo "client=$?") && \
  (cd aeronex-mobile-v2 && npx tsc --noEmit -p . ; echo "mobile=$?")
```

**Expected:** all exit codes = 0 as of 2026-06-12.

### 0.6 — Confirm prod API is live

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://api.aeronexsoftsolutions.com/api/auth/lookup-realm -X POST -H "Content-Type: application/json" -d '{"email":"nobody@example.com"}'
```

**Expected:** `200` or `404` — anything other than network error means API is reachable.

### 0.7 — Read CLAUDE.md before anything else

```bash
cat /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader/CLAUDE.md
```

CLAUDE.md is the live, append-only project memory. This handover doc captures state-of-the-world as of 2026-06-12; CLAUDE.md is the canonical source-of-truth that gets updated each session. **CLAUDE.md wins if the two disagree.**

---

## 1. Company Overview

| Field | Value |
|-------|-------|
| Legal/operating entity | ATH-TechHub |
| Brand for backend infra | AeroNex Soft Solutions |
| Brand for customer-facing | AeroNex (with white-label per tenant) |
| Primary operator | Gaurav Singh |
| Operator email | `athbusinesslive@gmail.com` |
| Vercel team slug | `athbusiness-projects` |
| GitHub org | `ATHbusiness` |
| GitHub repo | `https://github.com/ATHbusiness/ATH_Trader.git` |
| First live tenant | BRK-1001 (Rahmah Box) |
| Stage | Pre-launch (Gates 1–3 closed; Gates 4–6 pending) |

**Business model:** Multi-tenant SaaS. Each tenant is a broker firm. They lease the AeroNex platform white-labelled with their logo + brand. Their end-traders use the client portal + mobile app branded as the broker, not as AeroNex.

**Revenue lines (planned):**
1. SaaS subscription per broker tenant (monthly).
2. Pass-through markup on market-data feed credits (Twelve Data → broker).
3. % of trade volume routed through the broker's LP (when LP bridges go live).

---

## 2. Product Vision

**One-sentence:** A web + mobile fintech brokerage operating system that lets any company launch a fully white-labelled, MT5-grade trading product without building infrastructure.

**Three-layer mental model:**

1. **InfraOS** (provider admin) — internal AeroNex staff configure tenants, feed providers, LPs, payment processors, KYC providers, audit, branding history, system flags.
2. **BrokerOS** (broker terminal) — each tenant's broker admin configures their accounts, traders, spreads, commission, group rules, risk policies, watches order flow, manages KYC, manages clients.
3. **Client portal + Mobile app** (trader) — end-traders see live market data, trade, manage SL/TP, view positions/history/wallet/notices, withdraw funds.

**Why this exists:**
- Most retail brokers run MT5 directly. MT5 is a 30-year-old desktop app. Mobile is bolted on. UX is dated.
- Cloud-native, web + mobile-native, multi-tenant from day one. Each tenant gets a fresh brand without the broker having to operate MT5 infra.
- Single feed key, single LP route, single payment integration per tenant — reduces operational burden vs. running a full MT5 stack.

**AI features (planned, not yet in code):**
- Trade-side coach: contextual suggestions during ticket open ("you're risking 6.2% of equity, consider 2%").
- Anomaly detection on order flow (InfraOS surface).
- KYC document extraction (LLM does ID/proof-of-address parsing instead of human review).
- Natural-language analytics in BrokerOS ("show me clients who lost > 50% last month").

Until those ship, AeroNex is positioned as "modern MT5 successor, AI-ready." See §6 — AI Agent Design.

---

## 3. System Architecture

### 3.1 — Apex domains (SPLIT-APEX, intentional)

| Apex | Purpose | Subdomains |
|------|---------|-----------|
| `aeronexsoftsolutions.com` | Backend / infra | `api.aeronexsoftsolutions.com` (live), `infra.aeronexsoftsolutions.com` (planned, not yet bound) |
| `rahmahbox.com` | Customer-facing portals | `brokermy.rahmahbox.com`, `app.rahmahbox.com` |

**Common Claude mistake:** trying to reach `api.rahmahbox.com`. That subdomain does NOT exist. The API lives on `aeronexsoftsolutions.com`.

### 3.2 — Portal → project map

| Portal | Vercel project | Hostname (PROD) | Realm |
|--------|---------------|------------------|-------|
| aeronex-api | `aeronex-api` | `api.aeronexsoftsolutions.com` | (no realm — serves all) |
| aeronex-infraos | `aeronex-infraos` | `infra.aeronexsoftsolutions.com` * | INFRAOS |
| aeronex-broker-terminal | `aeronex-broker-terminal` | `brokermy.rahmahbox.com` | BROKER |
| aeronex-client-terminal | `aeronex-client-terminal` | `app.rahmahbox.com` | CLIENT |
| aeronex-mobile-v2 | (not Vercel — EAS) | n/a (Expo app store) | CLIENT |

\* `infra.aeronexsoftsolutions.com` does NOT currently resolve. Must `vercel domains add` before InfraOS launch.

### 3.3 — Asymmetric URL design (DO NOT "fix" this)

- Broker portal uses a secret path slug: `brokermy.rahmahbox.com/{slug}/login`
- Client portal also uses a path slug, name is just different: `app.rahmahbox.com/{clientPortalPath}/login`
- For BRK-1001 (Rahmah Box) the slugs are `toyota` (broker) and `clientportal` (client).
- The mobile app does NOT use a slug; it talks directly to the API and sends `X-Tenant-Id`.

This was confirmed with Gaurav. **Do not flatten or symmetrize these URLs without explicit instruction.**

### 3.4 — Tech stack

| Layer | Stack |
|-------|-------|
| Backend | Next.js 15 (App Router), Prisma ORM, Postgres (Vercel Postgres / Neon), Upstash Redis |
| Auth | NextAuth (web, HttpOnly cookies), Bearer JWT (mobile, SecureStore), TOTP 2FA via authenticator |
| Encryption at rest | AES-256-GCM via `credential-cipher.ts` keyed by `AERONEX_CREDENTIAL_KEY` |
| Validation | Zod schemas at every API boundary |
| Frontend (web) | React 19, Tailwind, React Query, lucide-react icons, custom SVG charts (no TradingView) |
| Mobile | Expo SDK 51+, expo-router (file routing), expo-secure-store, expo-local-authentication (biometrics) |
| Hosting | Vercel for all four web projects |
| Mobile build | EAS Build / EAS Update |
| Market data | Twelve Data REST + WS |
| Logging / audit | Custom `audit()` wrapper writes `AuditLog` rows to Postgres |
| Cache | In-memory TTL cache (`src/lib/market-data/cache.ts`) + Upstash Redis (sessions, rate-limit) |
| CI | None yet — manual deploys via `vercel --prod` |

### 3.5 — Data flow for a live tick (canonical path)

```
Twelve Data REST/WS
        │
        ▼
  TwelveDataAdapter (src/lib/market-data/providers/twelve-data.ts)
        │  ← records credit usage to SystemConfig
        ▼
  In-memory cache (src/lib/market-data/cache.ts, TTL 30s for quotes)
        │
        ▼
  service.getCanonicalQuotes() / getCanonicalOHLC()  (allowFallback:false in prod)
        │
        ├──► /api/quotes (REST)               ──► chart panel REST polls + ticket REST
        ├──► /api/quotes/stream (SSE @ 0.2 Hz) ──► chart live tick + market watch
        ├──► /api/ohlc (REST)                  ──► chart bar history
        ├──► /api/symbols/lookup               ──► symbol search box
        └──► Trade execution reads prisma.quote (same rows written by the adapter)
```

**Single key.** ONE Twelve Data binding per tenant serves all five paths. No separate keys for chart vs. panel vs. trade.

### 3.6 — Auth flow (web + mobile)

| Step | Web | Mobile |
|------|-----|--------|
| 1. User enters credentials | login page POSTs `/api/auth/login` | `loginWithPassword()` in `api-client.ts` |
| 2. Server validates + checks TOTP if enrolled | NextAuth + Argon2 + speakeasy | Same |
| 3. Server issues session | HttpOnly cookie (`__Secure-aeronex.sid`) | Bearer JWT |
| 4. Subsequent requests | Cookie auto-sent | `Authorization: Bearer <token>` |
| 5. Realm enforcement | Middleware checks `EXPECTED_REALM` vs. user.realm | Server checks realm on every API |
| 6. Tenant scoping | `X-Tenant-Id` injected from session | Same |

### 3.7 — Realm vs. role matrix

| Realm | Role | Lives on | Tenant scope |
|-------|------|----------|--------------|
| INFRAOS | PROVIDER_ADMIN | InfraOS portal | None (platform-wide; can switch via X-Tenant-Id) |
| BROKER | BROKER_ADMIN | Broker portal | Their tenant only |
| CLIENT | TRADER | Client portal + mobile | Their tenant only |

---

## 4. Database Schema

### 4.1 — Prisma source

Schema file: `/aeronex-api/prisma/schema.prisma`. The repo uses **manual migrations** (a few `*.sql` files under `/prisma/migrations`) plus `prisma db push` for ad-hoc edits — the migration directory is incomplete (only ~10 migration folders for ~80 models). Treat the schema file as truth and use `db push` for additive non-destructive changes; for destructive changes write an explicit migration.

### 4.2 — Core models (by domain)

**Tenancy:**
- `Tenant` — id (e.g. `BRK-1001`), name, lifecycle (`ONBOARDING`/`ACTIVE`/`QA_REVIEW`/`SUSPENDED`), `brokerPortalHost`, `brokerPortalPath`, `clientPortalHost`, `clientPortalPath`, `primaryDomain`, `whiteLabel` (`PARTIAL`/`READY`), `brandingHints` (JSON, legacy)
- `TenantBranding` — name, subtitle, primary (hex), `logoUrl`, **`brokerLogoUrl`** (Phase 5E, 2026-06-11), faviconUrl, wordmark, cssVariables, preset (DARK/LIGHT)
- `TenantBrandingVersion` — append-only history of every branding save (Patch 19 INFRA-P1-02)
- `TenantFeedBinding` — N:M between Tenant and FeedProvider (one is `isDefault=true`)
- `TenantLpBinding` — N:M between Tenant and LpConnection

**Users + auth:**
- `User` — email, hashedPassword, realm (`INFRAOS|BROKER|CLIENT`), role, `tenantId` (null for INFRAOS), `twoFactorEnabled`, `twoFactorSecret` (encrypted), `lastLoginAt`
- `Session` — token, userId, expiresAt
- `LoginEvent` — full audit of every login attempt

**Accounts + trading:**
- `Account` — code (e.g. `RB-1001-101`), userId, tenantId, type (`DEMO|LIVE`), baseCurrency, balance, equity, openPnL, marginUsed, freeMargin, marginLevel, groupId
- `AccountGroup` — risk policy (max lots, max positions, leverage), allowed symbols
- `Position` — symbol, side, lots, openPrice, openTime, sl, tp, swap, commission, openPnL (computed live)
- `Order` — pending order (limit/stop), symbol, side, lots, price, sl, tp, status
- `TradeHistory` — closed positions
- `Transaction` — deposits, withdrawals, internal transfers

**Market data:**
- `FeedProvider` — id (`FP-TWELVE`, `FP-MT5`, etc.), providerKey (`twelve-data`), credentials (encrypted), runtimeConfig (JSON, contains staleAfterMs/maxHz/probeSymbol/symbolAliases)
- `LpConnection` — LP bridge (cTrader OpenAPI, MT5, etc.) — most fields planned, not all live
- `SymbolMaster` — symbol (e.g. `EURUSD`), digits, lotMin, lotStep, marginPct, health (`ACTIVE|DELAYED|DOWN`)
- `Quote` — symbol, bid, ask, ts, source (REST/SSE)

**Money:**
- `PspConfig` — payment service provider credentials (encrypted)
- `SmtpConfig` — outbound email per tenant (encrypted)
- `KycSubmission` — document URLs, status, reviewer notes

**Audit + telemetry:**
- `AuditLog` — every InfraOS/Broker action with severity
- `SystemConfig` — KV store for feature flags (e.g. `mt5_connector_prod_eligible=false`) and counters (`twelve_data_credit_usage_YYYYMMDD=N`)
- `Notice` — broadcast banners (system-wide or tenant-scoped)

### 4.3 — Phase 5E new column (uncommitted in working tree)

```prisma
model TenantBranding {
  // ... existing ...
  logoUrl       String?   // default / client / mobile / broker-fallback
  brokerLogoUrl String?   // Phase 5E broker-portal-specific override
  // ... existing ...
}
```

Migration file: `/aeronex-api/prisma/migrations/20260611000000_phase_5e_broker_logo_url/migration.sql`
```sql
ALTER TABLE "TenantBranding" ADD COLUMN IF NOT EXISTS "brokerLogoUrl" TEXT;
```

### 4.4 — Connecting to prod DB

```bash
cd /sessions/<YOUR_SESSION_ID>/mnt/ATH-Trader/aeronex-api
# Pull env from Vercel (DATABASE_URL is included by `vercel env pull`)
npx vercel env pull .env.production --environment=production
# Open a Prisma Studio against prod (use VERY carefully)
DATABASE_URL=$(grep ^DATABASE_URL .env.production | cut -d= -f2-) npx prisma studio
```

**Safety:** never `prisma migrate reset` against prod. Always backup via `scripts/db-backup.ts` first.

---

## 5. API Design

### 5.1 — Folder layout

All API routes live under `/aeronex-api/src/app/api/`. App Router convention:
```
src/app/api/<route>/route.ts   — HTTP method exports (GET, POST, PATCH, DELETE)
src/app/api/<route>/<segment>/route.ts
```

### 5.2 — Canonical patterns every route follows

1. **Authorization** via `authorize(req, { realms, roles })` from `src/lib/rbac.ts`. Returns `ctx` with `userId`, `tenantId`, `role` — or a 401/403 response. Always check with `isCtx(ctx)`.
2. **Validation** via Zod. Reject malformed bodies with `json400(message)`.
3. **Tenant scoping** — every query that touches per-tenant data includes `where: { tenantId: ctx.tenantId }`.
4. **Audit** — every mutation calls `audit({ actorUserId, actorLabel, role, action, targetType, targetId, tenantId, severity, payload })`.
5. **Response helpers** — `json(data, init?)`, `json400(msg)`, `json404(msg)`, `json500(msg)` for consistent error shape.
6. **Strict prod hard-lock** — feed-related routes call `isProdStrict()` and `isProviderAllowedInProd()` to refuse anything but `twelve-data` in prod.

### 5.3 — Important route groups

| Path prefix | Purpose |
|------------|---------|
| `/api/auth/*` | login, lookup-realm, 2FA enrollment, password reset, sessions |
| `/api/me` | current-user lookup + tenant + branding hints |
| `/api/public/*` | UNAUTHENTICATED endpoints. Currently only `/api/public/branding` (Phase 5D) |
| `/api/config/*` | InfraOS configuration (branding, smtp, psp, feed-bindings, lp-bindings) |
| `/api/accounts/*` | trader accounts, balance, equity, margin |
| `/api/quotes` | latest bid/ask snapshot (REST) |
| `/api/quotes/stream` | SSE @ 0.2 Hz live ticks |
| `/api/ohlc` | candle history |
| `/api/symbols/*` | symbol lookup + master list |
| `/api/orders/*` | pending orders CRUD |
| `/api/positions/*` | open positions + modify SL/TP |
| `/api/transactions/*` | money in/out ledger |
| `/api/kyc/*` | KYC submission + review |
| `/api/notices/*` | broadcast banners |
| `/api/internal/smoke-test` | Bearer-gated end-to-end health check |
| `/api/cron/*` | Vercel cron handlers (rate-limit cleanup, daily credit-budget rollover) |

### 5.4 — Public branding endpoint (Phase 5D + 5E)

```
GET /api/public/branding?host=<host>&portal=BROKER|CLIENT
GET /api/public/branding?tenantId=<id>&portal=BROKER|CLIENT
```

- Unauthenticated, CORS-open, edge-cached 60 s.
- `portal=BROKER` returns `brokerLogoUrl ?? logoUrl`; `portal=CLIENT` returns `logoUrl`.
- Used by broker login, client login, mobile post-auth.

### 5.5 — Error model

All errors return:
```json
{ "error": "human readable", "code": "OPTIONAL_MACHINE_CODE" }
```

Frontend `ApiError` class decodes both `error` and `code`. Common machine codes: `GATE_KYC_REQUIRED`, `STALE_QUOTE`, `INSUFFICIENT_MARGIN`, `SYMBOL_DISABLED`, `MARKET_CLOSED`.

### 5.6 — Rate limiting

Implemented via Upstash Redis. Two tiers:
- Per-IP on `/api/auth/*` — 5 req / 10 s.
- Per-user on `/api/orders/*` and `/api/positions/*` — 10 req / s.

---

## 6. AI Agent Design

> **Status as of 2026-06-12:** AI features are scoped but not yet implemented. This section documents the design so Fable 5 can pick up the build.

### 6.1 — Use cases and surfaces

| Use case | Surface | Mode |
|----------|---------|------|
| Trade coach during ticket open | Mobile + Web ticket modal | Synchronous, ≤ 800 ms p99 |
| Order-flow anomaly digest | InfraOS daily report | Batch, nightly |
| KYC document extraction | Broker KYC review queue | Async, per submission |
| Natural-language analytics | BrokerOS dashboard | Synchronous, ≤ 2 s p99 |
| Symbol news brief | Mobile chart screen | Cached, refresh every 15 min |

### 6.2 — Architecture

```
Web/Mobile client ──► /api/ai/<endpoint> (Next.js route) ──► AeronexAgent core
                                                                  │
                                       ┌──────────────────────────┼──────────────┐
                                       ▼                          ▼              ▼
                              Anthropic Claude API       Tools layer        Audit + cost
                              (claude-sonnet-4-6 for     (read-only DB      tracking → AuditLog
                               coach, claude-haiku-4-5   queries, market
                               for digest/extraction)    data lookup, KYC
                                                          OCR via Vision)
```

### 6.3 — Tool definitions (planned)

The agent gets a tightly-scoped tool surface (NOT the full DB):

- `getPositionContext(positionId)` — open positions for the trader
- `getSymbolFundamentals(symbol)` — last 24 h price action + recent news headlines
- `getRiskProfile(accountId)` — equity, margin level, leverage, max-drawdown last 30 d
- `submitOrderDraft(...)` — DRY-RUN only; never executes
- `extractKycFields(docUrl)` — Vision call on uploaded ID/proof

Tools enforce tenant scoping: agent only sees data for `ctx.tenantId`.

### 6.4 — Cost guardrails

- Daily per-tenant token cap stored in `SystemConfig` (`ai_token_budget_<tenantId>_YYYYMMDD`).
- Hard-fail at 95 %, soft-warn at 70 %.
- Agent calls are NOT in the trade hot path — every AI surface gracefully degrades when budget is exhausted.

### 6.5 — Privacy

- Trader PII never leaves the agent boundary as a literal — KYC fields stay client-side; agent only receives extracted structured data.
- No fine-tuning on user data.

---

## 7. MT5 Integration

> **Status as of 2026-06-12:** MT5 is a **planned bridge**, not the live path. The live feed is Twelve Data; MT5 is gated behind `SystemConfig.mt5_connector_prod_eligible=false`.

### 7.1 — Why MT5 at all

Brokers transitioning from legacy MT5 want to keep their MT5-managed liquidity providers and their existing trader accounts. The MT5 bridge lets AeroNex act as a presentation + risk layer in front of a broker's existing MT5 server.

### 7.2 — Two MT5 surfaces

| Surface | Role |
|---------|------|
| **MT5 → AeroNex (feed)** | Pull live quotes + market data from a tenant's MT5 server. Lower latency than Twelve Data for the symbols MT5 supports. |
| **AeroNex → MT5 (bridge)** | Forward client orders to MT5 server for execution + B-book risk transfer. Position state syncs back. |

### 7.3 — Provider gating

`FP-MT5` row exists in DB (seeded). Disabled in prod via:
```typescript
// runtime-mode.ts
if (key === "mt5" && !isMt5ProdEligible()) return false;
```
`isMt5ProdEligible()` reads `SystemConfig[key=mt5_connector_prod_eligible]` which defaults to `false`.

### 7.4 — Wire contract

MT5 bridge runs as a separate Windows service (host machine the broker controls). It speaks a custom WebSocket protocol documented in `/aeronex-api/docs/IQFEED_BRIDGE_CONTRACT.md` (the IQFeed doc mostly applies; MT5 reuses 80 % of the shape).

### 7.5 — Chart accuracy parity (current user ask, 2026-06-12)

The user wants the web + mobile charts to "show the accuracy according to the MT5 and our current trading terminal chart." Reverse-engineering MT5 chart semantics:

| MT5 chart concept | AeroNex equivalent | Status |
|-------------------|---------------------|--------|
| Bar (OHLC) | `mode="bar"` in `CandlestickChart` | ✅ shipped |
| Candle | `mode="candles"` | ✅ shipped |
| Line | `mode="line"` (close-only) | ✅ shipped |
| Heikin Ashi | NEW — must derive (HA-open = avg(prev HA-open, prev HA-close); HA-close = avg(o,h,l,c)) | ⏳ Phase 5F |
| Renko / Range / Point&Figure | non-time-based, requires tick stream | ⏳ Phase 5G (out of scope for 5F) |

See §10 — Pending Features, Phase 5F.

---

## 8. CRM Modules

CRM functionality is split across InfraOS (cross-tenant) and BrokerOS (per-tenant).

### 8.1 — InfraOS CRM (operator-facing)

| Module | Path | Status |
|--------|------|--------|
| Tenant registry | `/tenants` | ✅ live |
| Tenant detail (lifecycle, bindings, branding, contacts) | `/tenants/[id]` | ✅ live |
| Audit log viewer | `/operations/audit` | ✅ live |
| Branding history + revert | `/operations/tenant-branding/[id]/history` | ✅ live |
| Feed-provider registry | `/feed-providers` | ✅ live |
| LP-connection registry | `/lp-connections` | ✅ live |
| Subscription plans | `/billing/plans` | ⏳ planned |
| Tenant billing + invoices | `/billing/tenant/[id]` | ⏳ planned |

### 8.2 — BrokerOS CRM (broker-facing)

| Module | Path | Status |
|--------|------|--------|
| Client registry (their traders) | `/{slug}/clients` | ⏳ planned |
| Client detail (account, KYC, positions, history) | `/{slug}/clients/[id]` | ⏳ planned |
| KYC review queue | `/{slug}/kyc-review` | ✅ live |
| Risk policies (account groups) | `/{slug}/risk` | ✅ partial |
| Notices / broadcast | `/{slug}/notices` | ✅ live |
| Onboarding link generator | `/{slug}/onboarding-links` | ⏳ planned |

### 8.3 — Planned CRM features (next 2 sprints)

- Lifecycle pipeline view (lead → KYC → first deposit → first trade → retention)
- Bulk export of clients (CSV) for tenant migration
- Per-client communication log (email + in-app notification history)

---

## 9. ERP Modules

ERP scope is narrower than CRM since AeroNex is a SaaS, not a manufacturer. The relevant ERP-y functions:

### 9.1 — Live modules

| Module | Path | Status |
|--------|------|--------|
| Cash ledger (transactions in/out) | `/api/transactions/*` | ✅ live |
| PSP configuration (per tenant) | InfraOS PSP card | ✅ live |
| SMTP config (per tenant) | InfraOS SMTP card | ✅ live |
| Audit log (every state-changing action) | `/operations/audit` | ✅ live |
| White-label assets versioning | TenantBrandingVersion | ✅ live |

### 9.2 — Planned ERP modules

| Module | Notes |
|--------|-------|
| Vendor management (LP relationships, feed-provider contracts) | Schema partial via `LpConnection` |
| Internal cost tracking (Twelve Data credits → tenant invoice) | Foundation in `credit-budget.ts`; needs invoicing pipeline |
| Payroll-adjacent: revenue-share splits with referring partners | Not designed yet |
| GL export to Xero / QuickBooks | Out of scope short-term |

---

## 10. Pending Features (Roadmap)

### 10.1 — Phase 5F: Chart variants (CURRENT SPRINT — user just asked)

**User ask, verbatim (2026-06-12):**
> Research cTrader (`https://app.ctrader.com/`), reverse-engineer their chart options, verify with AJ/GS/AJJU. Add 4 chart types to web client portal + mobile client app. Research MT5 too. Surgical implementation — only chart code. Data feed accuracy/speed must not regress. All 4 charts accurate vs. MT5 + current chart.

**Proposed scope (Fable 5 should confirm with operator before building):**

The current chart already supports `mode: "candles" | "line" | "bar"`. The 4th chart is the open question. Strongest candidates:

| Option | Pros | Cons |
|--------|------|------|
| **Heikin Ashi** | Standard on MT5 + cTrader, derives from existing OHLC client-side — zero feed impact | Slight rendering complexity; needs HA state seeded from history |
| **Area / Mountain** | Visually distinct from line; minimal code | Less informational than HA |
| **Hollow candles** | Power-trader favourite; differentiates direction-of-day | Niche |

**Recommended set:** Candles (default), Bar/OHLC, Line, **Heikin Ashi** as the 4th.

**Implementation outline (surgical, ~250 LOC):**

1. **Web (`/aeronex-client-terminal`):**
   - Extend `CandlestickChart.Props.mode` to include `"heikin"`.
   - Add HA derivation in a memoized helper: `useHeikinAshi(candles): Candle[]`.
   - Add 4th toolbar button in `chart-panel.tsx` (already has Candle/Line/Bar buttons).
2. **Mobile (`/aeronex-mobile-v2`):**
   - Mirror in `app/(app)/chart/[symbol].tsx`. Mobile chart likely uses a different renderer — survey before estimating.
3. **No backend changes.** All four modes derive from the same `/api/ohlc` response — feed credit usage unchanged.

**Verification plan:**
- Pull last 200 EURUSD 1-min bars.
- Render HA via our derivation; render same bars in MT5 desktop; diff first 20 HA values. Tolerance: < 0.0001 (5th decimal) on EURUSD.
- Side-by-side screenshot on the same time window. Add to commit message.

### 10.2 — Phase 5G: Advanced chart features (NEXT)

- Drawing tools persistence (currently in-memory only).
- Indicator overlays: EMA, MACD, RSI, Bollinger. The OHLC data already supports the math; just need UI + render.
- Renko/Range bars — non-time-based, requires tick stream. Defer until Grow tier on Twelve Data or MT5 bridge live.

### 10.3 — Gates 4–6 of prod-QA cutover

From CLAUDE.md:
- [ ] Gate 4 — Feed pipeline sanity (broker + client portal UI exercise)
- [ ] Gate 5 — Trade execution sanity (BRK-1001 micro lot, Phase C-Test client)
- [ ] Gate 6 — Failure-mode safety net (revoke key, observe degradation, restore)

### 10.4 — Tenant onboarding flow

- Self-serve InfraOS wizard for new broker tenant: pick slug, upload logo, paste Twelve Data key, set primary currency.
- Currently it's all manual scripts (`qa-tenant-bootstrap.ts` as template).

### 10.5 — AI features (Phase 6)

See §6.

### 10.6 — Mobile push notifications

- Expo Push integration. Schema scaffolded (`DeviceToken` model). Backend writes queued; no dispatcher yet.

### 10.7 — Withdrawal approval workflow

- Currently auto-approved (test mode). Add 4-eye review queue in BrokerOS.

---

## 11. Deployment Setup

### 11.1 — Vercel projects

Each web app is its own Vercel project, all under team `athbusiness-projects`. Standard `vercel.json` per project; no monorepo build orchestration.

### 11.2 — Deploy commands

```bash
# Backend API
cd aeronex-api && npx vercel --prod

# InfraOS
cd aeronex-infraos && npx vercel --prod

# Broker terminal
cd aeronex-broker-terminal && npx vercel --prod

# Client terminal
cd aeronex-client-terminal && npx vercel --prod

# Mobile (Expo)
cd aeronex-mobile-v2 && eas build --platform all --profile production
cd aeronex-mobile-v2 && eas update --branch production --message "Phase 5E branding"
```

### 11.3 — Environment variables (PROD — code-verified)

**Required** (env-guard FATAL-exits without these in prod):
- `TWELVE_DATA_API_KEY`
- `SMTP_ENCRYPTION_KEY`
- `PSP_ENCRYPTION_KEY`
- `NEXTAUTH_SECRET`
- `DATABASE_URL`
- `TWELVE_FEED_PROVIDER_ID=FP-TWELVE`
- `INTERNAL_SMOKE_TEST_TOKEN`
- `AERONEX_APEX_DOMAIN=rahmahbox.com`
- `AERONEX_CREDENTIAL_KEY`
- `AUTH_SECRET`
- `NEXTAUTH_URL=https://api.aeronexsoftsolutions.com`
- `AERONEX_ENV=prod`
- `DIRECT_URL`
- `CRON_SECRET`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `ALLOWED_ORIGINS` (must include `https://brokermy.rahmahbox.com` and `https://app.rahmahbox.com`)
- `INFRAOS_PORTAL_URL`, `BROKER_PORTAL_URL_DEFAULT`, `CLIENT_PORTAL_URL_DEFAULT`
- `PLATFORM_SUPERADMIN_EMAIL`
- `SMTP_FALLBACK_*`
- `VERCEL_*` (team ID, API token, project IDs)

**Optional:**
- `TWELVE_DATA_DAILY_CREDIT_LIMIT` — overrides default 800

**MUST NOT be set in prod** (env-guard FATAL-exits):
- `NEXT_PUBLIC_DEMO_MODE=1`
- `DISABLE_2FA_FOR_LOCAL_TESTING=1`
- `NEXT_PUBLIC_ALLOW_MOCK=1`
- `SEED_ALLOW_INSECURE_DEFAULTS=1`

**Dead / do not use** (confirmed):
- `TWELVE_ONLY_PROVIDER_KEY` (code constant, NOT env var)
- `_AUTH_SECRET` (duplicate of AUTH_SECRET)
- `FEED_CRED_ENC_KEY` / `LP_CRED_ENC_KEY` (real name is `AERONEX_CREDENTIAL_KEY`)

**Known Vercel CLI bug:** `vercel env pull` strips `TWELVE_DATA_API_KEY` value (renders as `=""`) due to special chars. Copy from Vercel dashboard when needed locally.

### 11.4 — Cron jobs

Defined in `vercel.json` of `aeronex-api`:
- `/api/cron/daily-credit-rollover` @ 00:05 UTC — flushes prior-day Twelve Data credit counter, opens new day.
- `/api/cron/cleanup-sessions` @ 04:00 UTC — purges expired sessions older than 30 d.
- `/api/cron/audit-archive` @ first-of-month — archives audit logs > 90 d old.

Auth via `CRON_SECRET` Bearer header (Vercel injects automatically).

### 11.5 — Mobile build profiles

`aeronex-mobile-v2/eas.json` defines:
- `development` — internal distribution, points to staging API
- `preview` — internal distribution, points to prod API
- `production` — App Store / Play Store builds

---

## 12. Current Sprint Tasks

> As of 2026-06-12 (handover moment), these are the tasks Fable 5 should own.

### 12.1 — Active (today)

1. **Phase 5E commit + push** — *uncommitted changes still in working tree.* Need to be staged, committed, pushed. See §15.1 below for the exact stage list.
2. **Phase 5F kickoff — chart variants.** User's most recent ask. Confirm chart types + UX placement via `AskUserQuestion` BEFORE coding. Recommended set: Candles, Bar, Line, Heikin Ashi.

### 12.2 — Next-up (this week)

3. **Gate 4 walkthrough** — exercise broker + client portal UI against live BRK-1001 tenant with 5E branding deployed. Capture screenshots, file any UI regressions.
4. **Mobile EAS preview build** with Phase 5E branding consumed throughout chrome. Internal QA on iOS + Android.
5. **Verification: HA chart values vs. MT5** — once 5F lands.

### 12.3 — Backlog (this month)

6. Tenant self-onboarding wizard in InfraOS.
7. Indicators v1 (EMA, MACD, RSI, Bollinger).
8. Drawing-tool persistence to `Position.annotations` JSON field.
9. AI Trade Coach MVP (see §6).

---

## 13. Important Constraints (NEVER VIOLATE)

1. **Live-only in prod.** `allowFallback: false` is passed everywhere in `src/lib/market-data/service.ts`. No simulated fallback. If feed dies, UI shows DOWN — don't paper over with mock data.
2. **Single feed key per tenant.** ONE Twelve Data binding serves quotes/SSE/OHLC/lookup/trade. Do not introduce a second key path.
3. **Twelve Data ONLY in prod.** `isProviderAllowedInProd()` filters out everything else. To enable MT5/IQFeed/FastForex in prod requires flipping a `SystemConfig` flag — do not bypass at the code level.
4. **Asymmetric URL design.** Broker = path slug. Client = different path slug. Mobile = no slug. Don't "normalize."
5. **Credential encryption.** All stored credentials are AES-256-GCM via `AERONEX_CREDENTIAL_KEY`. Never log plaintext.
6. **No `--no-verify` on git commits.** Husky / lint-staged must run.
7. **No `prisma migrate reset` against prod.**
8. **No new RBAC bypasses.** Every API route MUST call `authorize()`.
9. **`X-Tenant-Id` is operator-supplied (InfraOS) OR derived from session (BROKER/CLIENT).** It is NEVER trusted from a CLIENT-realm header.
10. **CSP / CORS** — public endpoints are explicitly CORS-open. Authenticated endpoints are same-origin only. Do not loosen.

---

## 14. Decisions Made (Lockdown)

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-04-25 | Live-only `allowFallback: false` | Avoid silent simulated-data corruption in prod |
| 2026-04-25 | Twelve Data sole prod feed | Consolidate credit usage, simplify ops |
| 2026-05-21 | Split-apex domains | Brand separation: AeroNex (infra) vs. white-label (customer) |
| 2026-05-21 | Asymmetric URL slug design | Per Gaurav, confirmed in HANDOFF-AJ-GS-AJJU.md |
| 2026-05-26 | Pivot Gate-3 testing to BRK-1001 (live tenant) | Gaurav owns both users; Phase C-Test client safe for trade testing |
| 2026-05-26 | Widen `staleAfterMs` to 90 s on basic Twelve Data tier | Basic returns minute-aligned timestamps; 15 s default looked stale always |
| 2026-05-26 | Cache layer + SSE throttle to 0.2 Hz | Credit-burn incident — 5 symbols @ 1 Hz exhausted daily quota in 3 min |
| 2026-06-09 | 2 MB logo binary cap (was 50 KB) | 44 KB PNGs were rejected; standard retail-broker logos run 200–800 KB |
| 2026-06-10 | Public branding endpoint (`/api/public/branding`) | Login pages need branding BEFORE auth |
| 2026-06-11 | Per-portal logo override (`brokerLogoUrl`) | Broker entity brand often differs from consumer-facing brand |
| 2026-06-11 | Mobile branding everywhere except login | Login screen has no resolved tenant identity until auth completes |

---

## 15. Known Issues

### 15.1 — Uncommitted Phase 5E work (as of 2026-06-12)

Working tree contains:
```
 M aeronex-api/prisma/schema.prisma
 M aeronex-api/src/app/api/config/branding/route.ts
 M aeronex-api/src/app/api/public/branding/route.ts
 M aeronex-broker-terminal/src/app/login/page.tsx
 M aeronex-client-terminal/src/app/login/page.tsx
 M aeronex-infraos/src/app/tenants/[id]/page.tsx
 M aeronex-mobile-v2/src/components/AccountStrip.tsx
 M aeronex-mobile-v2/src/components/ui/ScreenHeader.tsx
 M aeronex-mobile-v2/src/lib/session.tsx
 M aeronex-mobile-v2/src/theme/ThemeProvider.tsx
 M aeronex-mobile-v2/src/theme/tokens.ts
?? aeronex-api/prisma/migrations/20260611000000_phase_5e_broker_logo_url/
```

Suggested commit messages (split into two commits):

```
feat(branding-5E): brokerLogoUrl override + portal-aware public endpoint
- Add TenantBranding.brokerLogoUrl column + migration
- Extend Zod schema + GET/POST handlers in /api/config/branding
- /api/public/branding accepts ?portal=BROKER|CLIENT, returns logoSource
- InfraOS BrandingCard renders second upload slot for broker logo
- Broker login passes &portal=BROKER; client login passes &portal=CLIENT

feat(mobile-5E): tenant branding everywhere except login
- ThemeProvider exposes useTenantBrandingInfo() (name + logoUrl + subtitle)
- SessionProvider fetches /api/public/branding after auth (cold-start, biometric, login)
- ScreenHeader renders tenant chip (logo + name) above title
- AccountStrip renders tenant brand caption above account code
- Login + unlock screens deliberately do NOT consume branding
```

### 15.2 — UI bug: hardcoded placeholder in broker header

`aeronex-broker-terminal/src/components/shell/utility-header.tsx` was patched 2026-05-26 to read live session — but if reverted, header would show "Tenant: aeronex-prime-01" and user "admin.arya" as hardcoded placeholders. Confirm this fix is still in HEAD.

### 15.3 — Vercel CLI strips Twelve Data API key on `env pull`

Workaround: copy key from Vercel dashboard, paste into `.env.production` manually. Known cli bug, no upstream fix yet.

### 15.4 — `infra.aeronexsoftsolutions.com` not bound

InfraOS portal currently has no production hostname. Must `vercel domains add infra.aeronexsoftsolutions.com` to `aeronex-infraos` project before launch.

### 15.5 — Dead reference to ZRT-2001 in `release-invariants.ts`

`scripts/release-invariants.ts` still mentions tenant `ZRT-2001` (Zerith) which does NOT exist in the DB. Either prune or convert to fixture-only. Low priority.

### 15.6 — `cssVariables` field in TenantBranding is unused

Schema column exists, no code reads or writes it. Either delete in a future migration or build the planned full-CSS-override feature.

### 15.7 — Mobile push notifications scaffolded but not dispatched

`DeviceToken` model exists, registration endpoint exists, but no dispatcher service. All "notifications" are in-app only.

---

## 16. Relevant Code Snippets

### 16.1 — How to add an API route (template)

```typescript
// src/app/api/<route>/route.ts
import { authorize, json, json400, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

const Body = z.object({ /* ... */ });

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_READ });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  // ... business logic, ALWAYS scoped by ctx.tenantId ...

  await audit({
    actorUserId: ctx.userId, role: ctx.role, action: "X happened",
    targetType: "FOO", targetId: "bar", tenantId: ctx.tenantId, severity: "INFO",
  });

  return json({ ok: true });
}
```

### 16.2 — How to consume a tool-aware AeroNex AI agent (planned)

```typescript
// src/lib/ai/agent.ts (planned, not yet implemented)
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function tradeCoach(ctx: AeronexCtx, draft: OrderDraft) {
  // 1. Budget check
  if (await isAiBudgetExhausted(ctx.tenantId)) return null;
  // 2. Build tool context
  const tools = aeronexTools(ctx); // tenant-scoped
  // 3. Single-turn call (no loop in coach use case)
  const resp = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 256,
    system: COACH_SYSTEM_PROMPT,
    messages: [{ role: "user", content: serializeDraft(draft) }],
    tools,
  });
  // 4. Track cost
  await recordAiUsage(ctx.tenantId, resp.usage);
  return resp.content;
}
```

### 16.3 — How public branding is fetched on mobile post-auth

```typescript
// aeronex-mobile-v2/src/lib/session.tsx (Phase 5E, already shipped)
async function fetchPublicBranding(tenantId: string) {
  try {
    return await apiGet<PublicBranding>(
      `/api/public/branding?tenantId=${encodeURIComponent(tenantId)}&portal=CLIENT`,
      { skipAuth: true },
    );
  } catch {
    return null;
  }
}
```

### 16.4 — Heikin Ashi derivation (Phase 5F skeleton — Fable 5 should review)

```typescript
// proposed: aeronex-client-terminal/src/lib/chart/heikin-ashi.ts
import type { Candle } from "@/types";

export function toHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const out: Candle[] = [];
  // Seed: first HA bar mirrors the raw bar (standard convention)
  out.push({ ...candles[0] });
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = out[i - 1];
    const haClose = (c.o + c.h + c.l + c.c) / 4;
    const haOpen = (prev.o + prev.c) / 2;
    const haHigh = Math.max(c.h, haOpen, haClose);
    const haLow = Math.min(c.l, haOpen, haClose);
    out.push({ t: c.t, o: haOpen, h: haHigh, l: haLow, c: haClose, v: c.v });
  }
  return out;
}
```

### 16.5 — Render-mode switch (where to add HA in the existing chart)

`aeronex-client-terminal/src/components/chart/candlestick-chart.tsx` already has a `mode` switch at line 304 — `candles | line | bar`. Extend to `"heikin"` and pass HA-transformed candles to the same candle renderer.

### 16.6 — Twelve Data credit-budget peek

```typescript
// quick health probe
import { getTwelveDataCreditUsage } from "@/lib/market-data/credit-budget";
const usage = await getTwelveDataCreditUsage();
console.log(`Used ${usage.used} / ${usage.limit} credits today`);
```

### 16.7 — Smoke test invocation

```bash
curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" \
  https://api.aeronexsoftsolutions.com/api/internal/smoke-test | jq
```

All 5 steps should return `ok: true` and `freshness: "fresh"` on quote + OHLC.

---

## 17. Things Prior Claudes Got Wrong (avoid these)

- ❌ "Apex domain is `aeronex.com`" — it's SPLIT: `aeronexsoftsolutions.com` (infra) + `rahmahbox.com` (portals).
- ❌ "API lives on `api.rahmahbox.com`" — that subdomain returns NXDOMAIN. Real: `api.aeronexsoftsolutions.com`.
- ❌ "BRK-1001's name is Toyota" — name is "Rahmah Box "; `"toyota"` is the broker URL slug.
- ❌ "BRK-1001 lifecycle is ACTIVE" — actual: `ONBOARDING`.
- ❌ "Client portal has no slug" — it does: `clientportal`. The asymmetry is in NAMES, not in presence.
- ❌ Treating `ZRT-2001` (Zerith) as a real tenant — does NOT exist in DB.
- ❌ Writing `DIRECT_DATABASE_URL` — correct: `DIRECT_URL`.
- ❌ Writing `CREDENTIAL_AES_KEY` — correct: `AERONEX_CREDENTIAL_KEY`.
- ❌ Confusing `TWELVE_ONLY_PROVIDER_KEY` (code constant) with `TWELVE_FEED_PROVIDER_ID` (env var).
- ❌ "INFRAOS QA user env var is `QA_INFRAOS_EMAIL`" — actual: `QA_ADMIN_EMAIL` / `QA_ADMIN_PASSWORD`.
- ❌ Trying to deploy mobile via `vercel` — mobile is `eas build`.
- ❌ Trying to skip 2FA in prod via env var — env-guard FATAL-exits if any of `NEXT_PUBLIC_DEMO_MODE`, `DISABLE_2FA_FOR_LOCAL_TESTING`, `NEXT_PUBLIC_ALLOW_MOCK`, `SEED_ALLOW_INSECURE_DEFAULTS` are set.

---

## 18. Project memory layout (where things live)

```
/sessions/<SESSION_ID>/mnt/ATH-Trader/
├── CLAUDE.md                              ← canonical session memory (UPDATE FIRST when facts change)
├── AERONEX-FABLE-5-MIGRATION-HANDOVER.md  ← THIS FILE (snapshot for handover)
├── ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md  ← older master doc (cross-check, but CLAUDE.md wins)
├── HANDOFF-AJ-GS-AJJU.md                  ← asymmetric-URL decision doc
├── CHANGELOG.md
├── aeronex-api/                           ← Next.js API + DB + market data
│   ├── prisma/schema.prisma
│   ├── prisma/migrations/
│   ├── scripts/                           ← bootstrap + diagnostic TS scripts
│   ├── src/app/api/                       ← App Router routes
│   ├── src/lib/                           ← rbac, prisma, audit, market-data, etc.
│   └── docs/PROD_QA_GATES.md
├── aeronex-infraos/                       ← provider admin portal
├── aeronex-broker-terminal/               ← broker portal (path-slug routes)
├── aeronex-client-terminal/               ← client web portal (path-slug routes)
└── aeronex-mobile-v2/                     ← Expo React Native mobile app
    ├── app/                               ← expo-router file routes
    ├── src/lib/                           ← api-client, session, etc.
    ├── src/components/                    ← UI components
    └── src/theme/                         ← tokens, ThemeProvider
```

---

## 19. How to drive a session (UX pattern)

When the user asks for a feature:

1. **Read CLAUDE.md + this file first.** Don't re-derive.
2. **Call `AskUserQuestion`** for anything underspecified — chart types, where the selector goes, deployment timing, etc.
3. **Write a TodoList** (`TodoWrite`) before coding. Every non-trivial feature.
4. **Surgical changes only.** If the ask is "add a chart type," don't refactor the chart panel.
5. **Type-check all four projects** before declaring done.
6. **Update CLAUDE.md** with any newly-learned facts (then propagate to this file on next handover).
7. **Suggest a commit message** — don't auto-commit unless user asks.
8. **Don't push without confirmation.**

---

## 20. End-of-document checklist for Fable 5

After reading this document, Fable 5 should be able to:

- [x] Name the live tenant and its lifecycle. *(BRK-1001 — Rahmah Box — ONBOARDING)*
- [x] Identify the apex split. *(`aeronexsoftsolutions.com` infra, `rahmahbox.com` portals)*
- [x] Name the sole prod feed provider. *(Twelve Data, `FP-TWELVE`)*
- [x] State the 5 required-not-set prod env vars. *(see §11.3)*
- [x] Describe the 5 Phase-5 deliveries to date. *(5A trans/feed, 5B light, 5C live data, 5D branding, 5E broker-logo + mobile branding)*
- [x] Identify the current sprint. *(Phase 5F — chart variants, user just asked)*
- [x] Know which auth tier each portal is. *(Bearer mobile, cookie web)*
- [x] Reproduce the smoke test command. *(§16.7)*

If any answer feels uncertain, re-read CLAUDE.md before responding to the user. If CLAUDE.md and this doc disagree, CLAUDE.md wins — and update this file.

---

## 21. Closing note from session `epic-upbeat-babbage`

Gaurav, the Phase 5E work is type-clean across all four projects and the Phase-5F chart-variants request is the next open question. The handover stops just before chart implementation so Fable 5 starts with a fresh `AskUserQuestion` on which four chart types you want and where the selector should live. The recommended set is **Candles, Bar, Line, Heikin Ashi** — but confirm with AJ/GS/AJJU as you said in the ask before we lock it.

— *prior Claude, 2026-06-12*
