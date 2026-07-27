# ATH-Trader / AeroNex — Source of Truth (Project Memory)

> Pinned facts that must not be re-derived or guessed each session. If anything
> here changes in reality, update this file FIRST, then propagate.
> Last verified: 2026-05-26 — Gate 3 closed end-to-end on BRK-1001 (smoke test `freshness=fresh`). Project memory file now tracked in git. Twelve Data daily quota incident handled — see "Credit-burn incident + cache lockdown (2026-05-26)" below.

## Identity

- **Operator**: ATH-TechHub (Gaurav) — `athbusinesslive@gmail.com`
- **Vercel team slug**: `athbusiness-projects`
- **Two apex domains in use** (SPLIT-APEX architecture, verified 2026-05-26):
  - `aeronexsoftsolutions.com` — backend infra (API, InfraOS). This is the value of `NEXTAUTH_URL` (`https://api.aeronexsoftsolutions.com`).
  - `rahmahbox.com` — customer-facing portals (broker, client). This is the value of `AERONEX_APEX_DOMAIN` because tenant subdomains (`{tenant}.rahmahbox.com`) are derived from it.
- Both apexes are registered in the Vercel team (`vercel domains ls` confirms). Don't conflate them.
- **Product family**: AeroNex multi-tenant fintech broker SaaS

## Portal → Domain map (PROD, currently live)

| Portal           | Vercel project              | Hostname (PROD)                          | Notes                                                                 |
|------------------|-----------------------------|------------------------------------------|-----------------------------------------------------------------------|
| aeronex-api      | `aeronex-api`               | `api.aeronexsoftsolutions.com`           | Single API for all realms — auth, data, feed, money. DNS confirmed 2026-05-26. |
| aeronex-infraos  | `aeronex-infraos`           | `infra.aeronexsoftsolutions.com`*        | INFRAOS realm only. Provider/platform admin. DNS NOT yet configured as of 2026-05-26 — must `vercel domains add` before launch. |
| aeronex-broker   | `aeronex-broker-terminal`   | `brokermy.rahmahbox.com`                 | BROKER realm. First live tenant: `BRK-1001` (Toyota). Uses path-slug routing.    |
| aeronex-client   | `aeronex-client-terminal`   | `app.rahmahbox.com`                      | CLIENT realm. No path slug — plain `/login`, `/dashboard`. By design. |

\* `infra.aeronexsoftsolutions.com` does NOT currently resolve — only `api.aeronexsoftsolutions.com` is bound on the aeronexsoftsolutions apex. Must be added before InfraOS portal launch.

**Asymmetric URL design**: broker portal has a secret slug in the URL (`/{slug}/login`), client portal does not. This is by design and was confirmed with Gaurav. Do not "fix" it.

**Common Claude mistake**: trying to hit `api.rahmahbox.com` — that subdomain does NOT exist. The API lives on `aeronexsoftsolutions.com`, not on the portal apex.

## Tenants

| Tenant ID    | Name    | Realm scope                                   | Lifecycle    | Environment | Notes                                                |
|--------------|---------|-----------------------------------------------|--------------|-------------|------------------------------------------------------|
| `BRK-1001`   | Rahmah Box | BROKER + CLIENT                             | ONBOARDING   | PROD        | First live tenant. **`name` field in DB is `"Rahmah Box "` (trailing space)**, NOT "Toyota". The string `"toyota"` is the broker-portal path slug (`Tenant.brokerPortalPath = "toyota"`), used in the URL `brokermy.rahmahbox.com/toyota/...`. Client-portal path slug = `"clientportal"` (`Tenant.clientPortalPath`). Bound to `FP-TWELVE` (active+default) since 2026-05-26 (migration: `rebind-brk1001-to-fp-twelve.ts`). Legacy `FP-TWELVEDATA` binding disabled, reason `migrated-to-FP-TWELVE-2026-05-26`. End-to-end smoke test passes with `freshness=fresh` on quote + OHLC. |
| `BRK-QA-001` | AeroNex QA Tenant | INFRAOS (admin) + BROKER (admin) + CLIENT | QA_REVIEW  | PROD        | Prod-safe QA tenant. Created 2026-05-26 by `qa-tenant-bootstrap.ts`. Bound to `FP-TWELVE` + `LP-01`. primaryDomain=`qa.rahmahbox.com`. brokerPortalHost/Path and clientPortalHost/Path all null — not yet wired to a host. |

> The only two tenants in prod DB are `BRK-1001` and `BRK-QA-001` (verified 2026-05-26 via full `Tenant.findMany`). Any reference to `ZRT-2001` (Zerith) in code (`release-invariants.ts`) or chat history is a **dead reference** — that tenant does NOT exist in the DB.
>
> Earlier versions of this file said Toyota's tenant id was `toyota`. That was wrong on two counts: (1) the URL slug is `toyota` but it's stored in `brokerPortalPath`, not `id`; (2) the tenant `name` is "Rahmah Box", not "Toyota". The id is `BRK-1001`.

## Feed providers

- **Canonical key**: `twelve-data` (the constant `TWELVE_ONLY_PROVIDER_KEY` in `src/lib/runtime-mode.ts:20` — NOT an env var).
- **Provider row ID**: `FP-TWELVE` (env-overridable via `TWELVE_FEED_PROVIDER_ID`). This is the canonical row.
- **Legacy row still in prod**: `FP-TWELVEDATA`. Same `providerKey=twelve-data`, but its TenantFeedBinding to BRK-1001 was disabled 2026-05-26 with reason `migrated-to-FP-TWELVE-2026-05-26`. Row kept for audit/history; no active tenant binding.
- **API key env var**: `TWELVE_DATA_API_KEY` (env-guard hard-requires it in prod). NOTE: `vercel env pull` strips this value (known CLI bug for keys containing special chars — pulls as `=""`). When the key is needed locally, copy it from the Vercel dashboard. **CONFIRMED 2026-06-12: the same bug also strips `DATABASE_URL` to `=""` on env pull.** Assume any sensitive var can come back empty — always verify after pulling.
- **Current plan**: basic (free, 8 req/min). Confirmed 2026-05-26 via `inspect-twelve-data-plan.ts`. `last_quote_at` IS returned but is **minute-aligned** (rounded down to the minute boundary). Max apparent age of a quote is ~60s.
- **Plan upgrade target**: Grow tier — gives sub-minute ticks + WS slots ≥ 3. When upgrading, drop `FP-TWELVE.runtimeConfig.staleAfterMs` back to 15_000–30_000 from current 90_000 (see freshness config below).
- **Strict prod hard-lock**: only `twelve-data` is permitted. MT5 connector, FastForex, IQFeed, and the internal simulated provider are gated behind `SystemConfig` flags that default to false (`mt5_connector_prod_eligible`, `fastforex_prod_eligible`, `iqfeed_prod_eligible`).
- **`FP-TWELVE.runtimeConfig.staleAfterMs = 90_000`** (set 2026-05-26 by `set-fp-twelve-stale-after-ms.ts`). Code default in `src/lib/market-data/types.ts:106` is `15_000`. The override is necessary because basic-tier Twelve Data returns minute-aligned timestamps and OHLC `lastTs` is 1-2 min behind by definition. With 90s threshold: fresh ≤ 90s, stale 90–180s, expired > 180s. Revert when upgrading to Grow tier.
- **FX `updatedAt` source order** (after fix shipped in commit `cc7885b`): `last_quote_at` → `timestamp` → `datetime`. Original code preferred `datetime` first, which for FX is a date-only string ("2026-05-26") that collapses to midnight UTC and made every quote look 9-24h stale. See `src/lib/market-data/providers/twelve-data.ts` for the three-way fallback.

## Single-key unified architecture (the design Gaurav explicitly asked for)

ONE Twelve Data binding per tenant serves ALL of these paths:

- `/api/quotes` (REST, latest bid/ask)
- `/api/quotes/stream` (SSE, 1–5 Hz live ticks for chart + panel)
- `/api/ohlc` (REST, candles for chart)
- `/api/symbols/lookup` (REST, symbol resolution)
- Trade execution (reads `prisma.quote` rows written by the same adapter)

All five paths flow through `resolveConfiguredMarketDataRuntime({ tenantId, allowFallback: false })`. No separate keys for chart vs panel vs trade.

## Prod environment variables (canonical names — code-verified)

### Required (env-guard FATAL-exits without these in prod)
- `TWELVE_DATA_API_KEY`
- `SMTP_ENCRYPTION_KEY`
- `PSP_ENCRYPTION_KEY`
- `NEXTAUTH_SECRET`
- `DATABASE_URL`

### Required for QA cutover (this session's gate 1)
- `TWELVE_FEED_PROVIDER_ID=FP-TWELVE`
- `INTERNAL_SMOKE_TEST_TOKEN` (32-byte random hex)
- `AERONEX_APEX_DOMAIN=rahmahbox.com`
- `AERONEX_CREDENTIAL_KEY` (32-byte random hex; canonical name for credential-cipher master key)

### Required by general runtime
- `AUTH_SECRET` (fallback for credential-cipher if `AERONEX_CREDENTIAL_KEY` is unset)
- `NEXTAUTH_URL=https://api.rahmahbox.com` (MUST be the real prod URL — triggers `isProdStrict()`)
- `AERONEX_ENV=prod` (forces strict-prod independently of `NODE_ENV`)
- `DIRECT_URL` (Prisma `directUrl` convention for migrations)
- `CRON_SECRET`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `ALLOWED_ORIGINS` (must include `https://brokermy.rahmahbox.com` and `https://app.rahmahbox.com`)
- `INFRAOS_PORTAL_URL`, `BROKER_PORTAL_URL_DEFAULT`, `CLIENT_PORTAL_URL_DEFAULT`
- `PLATFORM_SUPERADMIN_EMAIL`
- All `SMTP_FALLBACK_*` vars
- All `VERCEL_*` vars (team ID, API token, project IDs for cross-project ops)

### MUST NOT be set in prod (env-guard FATAL-exits)
- `NEXT_PUBLIC_DEMO_MODE=1`
- `DISABLE_2FA_FOR_LOCAL_TESTING=1`
- `NEXT_PUBLIC_ALLOW_MOCK=1`
- `SEED_ALLOW_INSECURE_DEFAULTS=1`

### Confirmed stale / dead (remove if seen)
- `TWELVE_ONLY_PROVIDER_KEY` — a code constant, NOT an env var. Setting it does nothing.
- `_AUTH_SECRET` (with leading underscore) — duplicate of `AUTH_SECRET`.
- `FEED_CRED_ENC_KEY` — not referenced anywhere. Real name is `AERONEX_CREDENTIAL_KEY`.
- `LP_CRED_ENC_KEY` — not referenced anywhere. Real name is `AERONEX_CREDENTIAL_KEY`.

## Repository layout

```
/sessions/epic-upbeat-babbage/mnt/ATH-Trader/
├── aeronex-api/                  # Next.js 15 App Router. All API + DB + feed logic lives here.
│   ├── prisma/
│   │   ├── schema.prisma         # url=env(DATABASE_URL), directUrl=env(DIRECT_URL)
│   │   └── seed.ts               # FP-TWELVE, FP-MT5, FP-IQF, FP-FF rows
│   ├── scripts/
│   │   ├── qa-tenant-bootstrap.ts            # creates BRK-QA-001 + binding + users
│   │   ├── launch-grade-tenants-bootstrap.ts # historical pattern this followed
│   │   ├── list-prod-bindings.ts             # diagnostic — bindings inspector
│   │   ├── release-invariants.ts             # diagnostic — SystemConfig + Zerith
│   │   ├── twelve-only-negative-test.ts      # asserts hard-lock behaviour
│   │   ├── show-fp-td1.ts                    # legacy diagnostic (predates FP-TWELVE rename)
│   │   ├── db-smoke.ts, db-backup.ts, db-restore.ts
│   │   └── (many launch-grade-* diagnostics from prior cutovers)
│   ├── src/
│   │   ├── app/api/internal/smoke-test/route.ts   # Bearer-gated end-to-end check
│   │   ├── lib/runtime-mode.ts                    # isProdStrict, isProviderAllowedInProd
│   │   ├── lib/market-data/runtime.ts             # resolveConfiguredMarketDataRuntime
│   │   ├── lib/market-data/adapter.ts             # MarketDataProviderAdapter interface
│   │   ├── lib/market-data/service.ts             # getCanonicalQuotes/OHLC/SymbolResolutions
│   │   ├── lib/market-data/providers/{twelve,mt5,iqfeed,fastforex,simulated}.ts
│   │   ├── lib/crypto/credential-cipher.ts        # uses AERONEX_CREDENTIAL_KEY ?? AUTH_SECRET
│   │   ├── lib/env-guard.ts                       # boot-time hard-lock assertions
│   │   └── lib/env.ts
│   └── docs/
│       ├── PROD_QA_CUTOVER.md      # narrative companion runbook
│       ├── PROD_QA_GATES.md        # gate-by-gate execution plan (current cutover)
│       ├── FASTFOREX_QUOTES_SETUP.md
│       └── IQFEED_BRIDGE_CONTRACT.md
├── aeronex-infraos/              # InfraOS portal (provider admin)
├── aeronex-broker/               # BrokerOS portal (broker admin) — flat routes, path-slug
├── aeronex-client/               # Client portal (trader) — flat routes, no slug
├── ATH-Trader-Live-Portals-Go-Operational-Runbook-2026-05-21.md   # canonical domain map
├── HANDOFF-AJ-GS-AJJU.md         # canonical asymmetric-URL design decision
└── (many dated audit / launch reports — historical)
```

## Lockdown decisions in effect (v1.1.0 and after)

1. **Live-only**: `allowFallback: false` is passed everywhere in `src/lib/market-data/service.ts`. No simulated fallback in prod.
2. **Single feed key**: Twelve Data is the sole prod feed provider. All other providers gated behind `SystemConfig` flags that default false.
3. **Hard lock**: `isProdStrict()` returns true when `NODE_ENV=production` AND `NEXTAUTH_URL` is not localhost, OR when `AERONEX_ENV=prod`. In that state, only `twelve-data` survives `isProviderAllowedInProd()`.
4. **Asymmetric portal URLs**: broker uses `/{slug}/login` (path-slug); client uses `/login` (no slug). Confirmed by Gaurav.
5. **Credential encryption**: `credential-cipher.ts` reads `AERONEX_CREDENTIAL_KEY` (preferred) or falls back to `AUTH_SECRET`. Stored credentials are AES-256-GCM ciphertext.

## Credit-burn incident + cache lockdown (2026-05-26)

**Incident.** During Gate-4 client-portal walkthrough on 2026-05-26 the Twelve Data daily quota was exhausted (smoke test reported `3245 / 800` credits used). Root cause was structural, not a bug in a single file:

1. `/api/quotes/stream` SSE polled at `hz=1` (1 tick / sec) by default.
2. `getLatestQuotes` made `Promise.allSettled(symbols.map(...))` — **one HTTP call per symbol**, not batched.
3. None of the market-data paths had a cache layer; every tick hit the upstream.
4. With a 5-symbol Market Watch open, that's 5 × 60 = **300 credits/min** → exhaustion in ~3 min.
5. Twelve Data basic tier returns `last_quote_at` minute-aligned anyway, so polling faster than 1/min cannot return fresher data — only burn credits.

**Fixes applied (this session)** — all in commit batch:

- **`src/lib/market-data/cache.ts`** (new). In-memory TTL cache with stale-while-revalidate. Default TTLs: quote 30 s, ohlc.1m 30 s, ohlc.5m+ 60 s, symbol 1 h. Exposes `getOrFetch`, `peek`, `put`, `invalidateAll`, `invalidateTenant`.
- **`src/lib/market-data/credit-budget.ts`** (new). Persists daily credit count to `SystemConfig[tier=ops, key=twelve_data_credit_usage_YYYYMMDD]`. Logs WARN at 70 %, ERROR at 90 %, sets `blocked=true` at 95 %. `isCreditBudgetExhausted()` predicate for callers. Process-local mirror flushed every 10 calls. Override the 800-default with env `TWELVE_DATA_DAILY_CREDIT_LIMIT`.
- **`src/lib/market-data/providers/twelve-data.ts`**:
  - `fetchJson` now calls `recordTwelveDataCall` on every upstream request (1 credit per HTTP call, regardless of batch size).
  - `getLatestQuotes` does per-symbol `peek` first, then a SINGLE batched `quote?symbol=A,B,C` upstream call for misses. Handles both Twelve Data response shapes (flat object for 1 symbol, keyed map for N).
  - `getOHLC` wrapped in `getOrFetch` keyed by `(symbol, interval, limit)`.
  - `resolveSymbols` search variant wrapped in `getOrFetch` keyed by `(lowercased query, limit)` with 1 h TTL.
- **`src/app/api/quotes/stream/route.ts`**: default `hz` lowered from `1` to `0.2` (one tick every 5 s). Clamp range widened to `0.05..5` so callers can ask for slower ticks. Adds rationale comment tying the cadence to upstream minute-alignment.
- **`src/app/api/internal/smoke-test/route.ts`**: `DEFAULT_TENANT_ID` flipped `BRK-QA-001` → `BRK-1001` (the live tenant Gaurav owns; was wrong since Gate-3 pivot).
- **`aeronex-broker-terminal/src/components/shell/utility-header.tsx`**: header now reads `useSession()` and shows `user.tenant.name` (fallback `tenantId`) and `user.name` (fallback email local-part) with computed initials. The hardcoded `aeronex-prime-01` / `admin.arya` placeholders are gone.

**Scripts:**

- **`scripts/set-fp-twelve-symbol-aliases.ts`** (new, idempotent). Merges canonical→TD symbol aliases for XAUUSD, XAGUSD, WTI, USOIL, BRENT, UKOIL, BTCUSD, ETHUSD, XRPUSD, LTCUSD, SPX500, US30, NAS100 into `FP-TWELVE.runtimeConfig.symbolAliases`. Also sets `runtimeConfig.maxHz = 1` and `runtimeConfig.probeSymbol = "EUR/USD"`. Run with `--check` first to preview.

**Operator runbook for the next 24 h:**

1. **Wait for the daily quota reset** (00:00 UTC). Twelve Data resets the basic-tier counter at UTC midnight.
2. Once reset, run the alias script: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts --check`, review, then re-run without `--check`.
3. Deploy the cache + smoke-test + header changes via the normal Vercel pipeline. Wait ~30 s for edge cache to propagate.
4. Re-run smoke test against the LIVE tenant: `curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" https://api.aeronexsoftsolutions.com/api/internal/smoke-test`. All 5 steps should report `ok=true, freshness=fresh`.
5. Open broker terminal + client terminal in a browser, confirm Market Watch shows EURUSD, GBPUSD, XAUUSD, USOIL, BTCUSD live. WTI was failing pre-alias; should resolve.
6. Watch logs for `[credit-budget]` lines. If we ever cross 70 % in normal operation, we know the cache is leaking; revisit TTLs.

**Expected post-fix credit burn** (1 terminal, 5-symbol Market Watch + 1 chart, hz=0.2):

- Quotes: 1 batched call / 5 s = **12/min** if cold-cache, **2/min** with 30 s cache TTL.
- OHLC: 2/hr per chart (1 m bars cached 30 s).
- Symbol lookups: ~0 (1 h cache + low keystroke rate).
- **Total per terminal-hour: well under 200**. Budget headroom for 3–4 concurrent terminals on basic tier. Upgrade to Grow when supporting >4 concurrent terminals.

**New env knob (optional):**

- `TWELVE_DATA_DAILY_CREDIT_LIMIT` — override the default 800. Set to the actual ceiling of whatever Twelve Data plan is active.

---

## Phase 5F — Chart variants (2026-06-12, implemented, NOT yet pushed)

**Scope decision (Gaurav, 2026-06-12)**: FIVE chart types on web client terminal + mobile app — Candles, Bar, Line, **Heikin Ashi**, **Area**. Selector: web = toolbar buttons in chart-panel (HA text button + AreaChart icon, after the existing 3); mobile = chip row under the timeframe chips.

**Research basis**: MT5 natively has 3 chart types (bars/candles/line); HA ships as built-in indicator `Heiken_Ashi.mq5`. cTrader has 6 view types (candles/bars/line/dots/area/HLC) + 5 period types (standard/tick/Renko/range/Heikin Ashi). Renko/Range/Tick need tick streams → deferred to 5G.

**Files (Phase 5F)**:
- `aeronex-client-terminal/src/lib/chart/heikin-ashi.ts` (NEW) — `toHeikinAshi()`, MT5-exact formula INCLUDING seed bar: `haOpen₀=(O₀+C₀)/2`, `haClose₀=(O₀+H₀+L₀+C₀)/4` (NOT raw-bar mirror — the Fable-5 handover §16.4 skeleton was wrong on the seed).
- `aeronex-client-terminal/src/components/chart/candlestick-chart.tsx` — exports `ChartMode` = `candles|line|bar|heikin|area`. HA derives over the FULL series then view-slices (seed warm-up converges off-screen). Crosshair readout shows on-screen (HA) values like MT5's Data Window. **Last-price line always shows RAW close**, never HA close (markers/ticket are raw prices — Sara/AJJU parity requirement).
- `aeronex-client-terminal/src/components/workspace/chart-panel.tsx` — 2 new toolbar buttons; `chartMode` typed as `ChartMode`.
- `aeronex-mobile-v2/app/(app)/chart/[symbol].tsx` — `CHART_MODES` chip row; WebView LWC v4 series switch (`addBarSeries`/`addLineSeries`/`addAreaSeries`/`addCandlestickSeries`); inline JS `toHeikinAshi` mirrors the web TS lib (KEEP IN LOCKSTEP); chart label shows mode when not candles. MODE is injected from a typed union — no injection surface.

**Verification (2026-06-12)**: scratchpad `ha-verify.mjs` — both implementations bit-exact (max diff 0) vs an independent MQL5 `OnCalculate` transcription over 500 bars; structural invariants pass; seed divergence < 1e-6 by bar 10. ZERO feed impact: all five modes derive from the same `/api/ohlc` response; no new endpoints; credit burn unchanged. `tsc --noEmit` clean on client-terminal + mobile-v2.

**Prod DB facts confirmed during 5E/5F rollout (2026-06-12)**:
- Prod Postgres is **Supabase**, host `aws-1-ap-southeast-1.pooler.supabase.com` (pooler :6543 for `DATABASE_URL`, :5432 session/direct for `DIRECT_URL`). Earlier docs saying "Vercel Postgres / Neon" are wrong.
- **`aeronex-api/.env` on Gaurav's machine points at the LIVE PROD DB.** A local `prisma db push` on 2026-06-12 applied the 5E `brokerLogoUrl` column to prod (harmless — additive, schema was otherwise in sync). ⚠️ HARDENING FLAG: local dev against prod DB is a standing risk; future pass should give dev a separate database or a read-only role.
- 5E migration `20260611000000_phase_5e_broker_logo_url` is APPLIED to prod (via that db push).

**Git state (2026-06-12, RESOLVED)**: all three commits landed locally — `f46404d` (branding-5E), `2b9ef0b` (mobile-5E), `5638a3e` (charts-5F). NOT yet pushed; `origin/main` is at `052469b`. The earlier lock blocker (sandbox mount can't unlink inside `.git`) was cleared by Gaurav deleting `index.lock`+`HEAD.lock` from his machine. **Lesson**: the real repo path is `~/Documents/GitHub/ATH-Trader` (NOT `~/Documents/ATH-Trader`). If git commits from the sandbox hit a stale-lock error again, have Gaurav run `rm -f ~/Documents/GitHub/ATH-Trader/.git/index.lock ~/Documents/GitHub/ATH-Trader/.git/HEAD.lock` and commit from his terminal instead.

---

## Active workstream — Prod QA cutover (this session)

**Goal**: stand up `BRK-QA-001` as a prod-tested QA tenant so all four portals can be exercised against the live Twelve Data feed without leaking into customer tenants.

**Gate progress** (per `aeronex-api/docs/PROD_QA_GATES.md`):

- [x] **Gate 1** — Prod env vars. Done 2026-05-26. Added `TWELVE_FEED_PROVIDER_ID=FP-TWELVE`, `INTERNAL_SMOKE_TEST_TOKEN`, `AERONEX_APEX_DOMAIN=rahmahbox.com`, `AERONEX_CREDENTIAL_KEY`. Removed stale vars.
- [~] **Gate 2** — DB baseline. In progress.
  - [x] 2.1 SystemConfig flags all false (release-invariants.ts confirmed)
  - [x] 2.2 FP-TWELVE row created via `create-fp-twelve.ts`
  - [x] 2.3 qa-tenant-bootstrap dry-run clean
  - [x] 2.4 qa-tenant-bootstrap REAL run — created BRK-QA-001 with FP-TWELVE + LP-01 bindings, lifecycle=QA_REVIEW, primaryDomain=qa.rahmahbox.com
  - [x] 2.5 Seeded three QA users (2026-05-26). Realm/email/password mapping stored in Gaurav's password manager. TOTP secrets exist in DB but not enrolled — QA tenant is the fallback only, primary testing uses BRK-1001.
  - [x] 2.6 Symbol coverage verified — EURUSD/GBPUSD/XAUUSD/BTCUSD all ACTIVE in SymbolMaster, lot bounds populated via `set-qa-symbol-lot-bounds.ts`. BTCUSD.health=DELAYED (freshness threshold may be too aggressive for crypto — re-check after feed runs 1h).
- [x] **Gate 3** — Deploy verification. Closed 2026-05-26. Smoke-test endpoint at `/api/internal/smoke-test` (Bearer-gated by `INTERNAL_SMOKE_TEST_TOKEN`) returns HTTP 200 with all 5 steps `ok: true`. Both `market.quote.EURUSD` and `market.ohlc.EURUSD.1m` report `freshness: "fresh"`. Required fixes: (a) Twelve Data `updatedAt` source order fix (commit `cc7885b`), (b) commit smoke-test route which had been untracked (commit `33d680b`), (c) widen `FP-TWELVE.runtimeConfig.staleAfterMs` to 90_000 (script + commit `600e1fc`).
- [ ] Gate 4 — Feed pipeline sanity (broker + client portal UI exercise)
- [ ] Gate 5 — Trade execution sanity (BRK-1001 micro lot, Phase C-Test client)
- [ ] Gate 6 — Failure-mode safety net (revoke key, observe degradation, restore)

## Live-tenant users (BRK-1001 / Rahmah Box) — re-verified 2026-06-12 via `show-brk1001-users.ts`

Gaurav owns the entire tenant. THREE users on BRK-1001 (a third CLIENT user was added 2026-06-01; earlier "only two users" statements are stale):

| Realm  | Role          | Email                                              | 2FA       | Notes                                  |
|--------|---------------|----------------------------------------------------|-----------|----------------------------------------|
| BROKER | BROKER_ADMIN  | gsforspotify05@gmail.com                           | DISABLED  | His admin account. Last login 2026-06-11. |
| CLIENT | TRADER        | athbusinesslive+rahmahbox-phasec@gmail.com         | DISABLED  | Named "Phase C-Test" — created during Phase C, not a real customer. Safe for trade-execution testing. Last login 2026-06-10. |
| CLIENT | TRADER        | athbusinesslive@gmail.com ("Gaurav Sharma")        | DISABLED  | Created 2026-06-01. Gaurav's own trader account. Last login 2026-06-11. |

**Security gap (not launch-blocking for cutover testing, IS launch-blocking for onboarding other tenants)**: both accounts have `twoFactorEnabled=false`, `twoFactorSecret=null`. Must enroll 2FA via in-portal setup before any other broker tenant goes live.

**Decision (2026-05-26)**: Cutover testing pivoted from BRK-QA-001 (QA carve-out) to BRK-1001 (live tenant) because Gaurav owns it end-to-end and the CLIENT user is a designated test account. BRK-QA-001 remains in prod as a future safety net, `lifecycle=QA_REVIEW`, invisible to public listings.

## QA users (BRK-QA-001) — seeded 2026-05-26

Three users, each in a distinct realm. All three have:
- bcrypt-hashed password (cost 12)
- 2FA enabled + enrolled at creation
- TOTP secret generated by `qa-tenant-bootstrap.ts` (base32, 32 chars). Stored in Gaurav's authenticator + password manager. NOT in any source file.

| Realm    | Role            | Email                                          | Tenant      |
|----------|-----------------|------------------------------------------------|-------------|
| INFRAOS  | PROVIDER_ADMIN  | qa-infraos+brkqa001@athbusinesslive.com        | (none — platform-scoped) |
| BROKER   | BROKER_ADMIN    | qa-broker+brkqa001@athbusinesslive.com         | BRK-QA-001  |
| CLIENT   | TRADER          | qa-client+brkqa001@athbusinesslive.com         | BRK-QA-001  |

Plus-addressing routes all three to `athbusinesslive@gmail.com`.

Canonical env-var names expected by `qa-tenant-bootstrap.ts` (verified against source 2026-05-26):
- `QA_ADMIN_EMAIL`  / `QA_ADMIN_PASSWORD`   ← INFRAOS realm (note: ADMIN, not INFRAOS)
- `QA_BROKER_EMAIL` / `QA_BROKER_PASSWORD`
- `QA_CLIENT_EMAIL` / `QA_CLIENT_PASSWORD`

Kill switch (if QA tenant needs to be neutralized fast):
```sql
UPDATE "Tenant" SET lifecycle='SUSPENDED' WHERE id='BRK-QA-001';
```

## Things Claude has gotten wrong before — DO NOT REPEAT

- **Said apex domain was `aeronex.com`** — it is split: `aeronexsoftsolutions.com` (API/InfraOS) and `rahmahbox.com` (broker/client portals). Always pull from this file.
- **Said the API was on `api.rahmahbox.com`** — it is on `api.aeronexsoftsolutions.com`. DNS for `api.rahmahbox.com` returns NXDOMAIN. Confirmed 2026-05-26 by smoke-test reachability + `dig` + `NEXTAUTH_URL` inspection.
- **Wrote `DIRECT_DATABASE_URL`** — correct Prisma var is `DIRECT_URL`.
- **Wrote `CREDENTIAL_AES_KEY`** — correct var is `AERONEX_CREDENTIAL_KEY`.
- **Wrote `broker.aeronex.com` / `trade.aeronex.com` / `client.aeronex.com`** — the real hosts are `brokermy.rahmahbox.com` and `app.rahmahbox.com`. The InfraOS host is presumed `infra.rahmahbox.com` but verify before publishing.
- **Said BRK-1001's tenant name was "Toyota"** — the actual `Tenant.name` is "Rahmah Box " (with a trailing space). "toyota" is the URL path slug stored in `brokerPortalPath`, not the name.
- **Said BRK-1001's lifecycle was `ACTIVE`** — actual value is `ONBOARDING` (verified 2026-05-26).
- **Said client portal has no URL slug** — wrong. `Tenant.clientPortalPath = "clientportal"`, so the client portal URL is `app.rahmahbox.com/clientportal/...`. The asymmetric-URL design has slugs on BOTH portals; the names of the slugs are just different (`toyota` for broker, `clientportal` for client).
- **Treated `ZRT-2001` (Zerith) as a real tenant** — it does NOT exist in the DB. References to it in `release-invariants.ts` are dead/fixture-only.
- **UI cosmetic bug to NOT mistake for a data problem**: the broker portal header displays "Tenant: aeronex-prime-01" and user "admin.arya" regardless of who is actually logged in. Neither value exists in the DB. This is hardcoded placeholder UI text (file a ticket; don't chase it as a session/auth bug). The URL slug and actual feed data ARE correct.
- **Confused `TWELVE_ONLY_PROVIDER_KEY` (code constant) with `TWELVE_FEED_PROVIDER_ID` (env var)**.
- **Said the INFRAOS user env var was `QA_INFRAOS_EMAIL`** — the script actually uses `QA_ADMIN_EMAIL` / `QA_ADMIN_PASSWORD` for the INFRAOS realm. The other two pairs (`QA_BROKER_*`, `QA_CLIENT_*`) are named after their realm.

## How to consult this file

Every new session, read this file before answering any question about domains,
env vars, tenants, providers, or the cutover. If anything here is wrong, update
the file FIRST, then proceed. Do not derive these facts from chat history alone
— history will be summarized away.
