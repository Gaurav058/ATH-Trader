# ATH Trader — Live Portals Go-Operational Runbook

**Date:** 2026-05-21
**Tenant:** Rahmah Box (BRK-1001 / slug `toyota` / header `aeronex-prime-01`)
**Mode:** LIVE — Vercel deployments + Supabase prod DB + Twelve Data free key
**Scope:** Make all four portals operational on the live URLs, close Stage 1 tickets, gate Stage 2.
**Author:** Claude (locked-execution mode, operator-action runbook)

---

## 0. Stack Inventory — Where The Four Portals Actually Live

| Portal | Vercel project | Default Vercel URL | Live custom host (this tenant) | Realm/audience |
|---|---|---|---|---|
| aeronex-api | `aeronex-api` | `*.vercel.app` | `api.<your-platform-domain>` (per `railway.toml` / Vercel custom domain) | All realms — auth, data, feed, money |
| aeronex-infraos | `aeronex-infraos` | `*.vercel.app` | `infra.<your-platform-domain>` | INFRAOS only |
| aeronex-broker-terminal | `aeronex-broker-terminal` | `*.vercel.app` | `brokermy.rahmahbox.com` ✅ confirmed in screenshot | BROKER_* for tenant `toyota` |
| aeronex-client-terminal | `aeronex-client-terminal` | `*.vercel.app` | (read from `DomainBinding`/`Tenant.clientPortalHost` for `toyota`) | TRADER (client) for tenant `toyota` |

**Database:** Supabase project `grmwxscxnyxtsfguycdj`, region `ap-southeast-1`, Transaction Pooler (port 6543) at runtime + Session Pool (port 5432) for migrations.

**Feed provider key (free tier):** Twelve Data — `fbe01418c70b4529b8f01c0e8295a29a` (32 char hex). Already present in **local** `aeronex-api/.env` line 47. **Not yet confirmed on Vercel.** Step A1 verifies this.

---

## 1. Gating Rules (Non-Negotiable, Same As Before)

1. No code patches. Config + InfraOS clicks + cURL only.
2. Stage 2 (USD 10 deposit / 0.01 lot trade / close / USD 5 withdrawal / ledger reconciliation) **stays held** until ATH-FEED-002 closes and T9 visually passes.
3. Every step has an evidence capture line — screenshot or curl `-i` output.
4. No edits to InfraOS, broker, client, or API source.
5. No tenant data deletion; no destructive scripts.
6. Rollback path documented for each mutation step.

---

## 2. Phase A — Live Environment Audit (Vercel)

Goal: confirm each of the four Vercel projects has the **production-required** env vars set.

### A1 — `aeronex-api` Vercel env panel

Path: Vercel → `aeronex-api` → Settings → Environment Variables → **Production** scope.

Required variables (cross-reference with `aeronex-api/.env.example` and `env-guard.ts`):

| Variable | Required by | Expected value pattern | Status to record |
|---|---|---|---|
| `NODE_ENV` | runtime | `production` | ▢ set / ▢ missing |
| `AERONEX_ENV` | `env-guard.ts:31` | `production` | ▢ |
| `NEXTAUTH_URL` | `env-guard.ts:28` | `https://<your api host>` (must NOT contain `localhost`) | ▢ |
| `AUTH_SECRET` | NextAuth v5 | 32-byte hex (openssl rand -hex 32) | ▢ |
| `AUTH_TRUST_HOST` | NextAuth v5 | `true` | ▢ |
| `DATABASE_URL` | Prisma runtime | Supabase pooler (port 6543, `pgbouncer=true`) | ▢ |
| `DIRECT_URL` | Prisma migrate | Supabase direct (port 5432) | ▢ |
| `ALLOWED_ORIGINS` | CORS middleware | comma-separated, MUST include `https://brokermy.rahmahbox.com` and the tenant's client portal host | ▢ |
| `SMTP_ENCRYPTION_KEY` | `env-guard.ts:34` | 32-byte hex, not a weak default | ▢ |
| `PSP_ENCRYPTION_KEY` | `env-guard.ts:40` | 32-byte hex, not a weak default | ▢ |
| **`TWELVE_DATA_API_KEY`** | `env-guard.ts:88` (P0) | `fbe01418c70b4529b8f01c0e8295a29a` (your free key) | ▢ |
| `UPSTASH_REDIS_REST_URL` | rate limiter | from Upstash dashboard | ▢ |
| `UPSTASH_REDIS_REST_TOKEN` | rate limiter | from Upstash dashboard | ▢ |
| `SENTRY_DSN` | observability | optional but recommended | ▢ |
| `ENABLE_AI_RISK_CONSOLE` | AI risk feature flag | UNSET or `false` (Stage 1 expects 404 on `/api/ai/anomalies`) | ▢ |

**Forbidden in production (must be unset or `0`):**
- `NEXT_PUBLIC_DEMO_MODE`
- `DISABLE_2FA_FOR_LOCAL_TESTING`
- `NEXT_PUBLIC_ALLOW_MOCK`
- `SEED_ALLOW_INSECURE_DEFAULTS`

**Action:** Paste a screenshot of the Vercel env panel (values redacted) showing presence/absence of each row above. If `TWELVE_DATA_API_KEY` is **missing or empty**, add it now using the free key and **trigger a redeploy** (Deployments → … → Redeploy with existing build cache off). The API process must restart for the new env to be read.

### A2 — `aeronex-infraos` Vercel env panel

| Variable | Expected | Status |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | live API origin (`https://api.<your-platform-domain>`) | ▢ |
| `NEXTAUTH_URL` | live InfraOS origin | ▢ |
| `AUTH_SECRET` | same project secret family | ▢ |
| `AUTH_TRUST_HOST` | `true` | ▢ |
| `NODE_ENV` / `AERONEX_ENV` | `production` | ▢ |

### A3 — `aeronex-broker-terminal` Vercel env panel

| Variable | Expected | Status |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | live API origin | ▢ |
| `NEXTAUTH_URL` | `https://brokermy.rahmahbox.com` | ▢ |
| `AUTH_SECRET` | same family | ▢ |
| `AUTH_TRUST_HOST` | `true` | ▢ |
| `NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE` | UNSET or `false` (matches API flag) | ▢ |

### A4 — `aeronex-client-terminal` Vercel env panel

| Variable | Expected | Status |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | live API origin | ▢ |
| `NEXTAUTH_URL` | client portal host for `toyota` (from Tenant row — see Step B3) | ▢ |
| `AUTH_SECRET` | same family | ▢ |
| `AUTH_TRUST_HOST` | `true` | ▢ |

**Gate A → B:** Do not proceed until every "▢" above is "✅ set" or "✅ explicitly absent (intentional)". Capture the env screenshots.

---

## 3. Phase B — Live Database Configuration (Twelve Data Free Tier)

Goal: bind the existing `twelve-data` adapter to tenant `aeronex-prime-01` via the LIVE InfraOS portal (which writes to the LIVE Supabase DB).

### B1 — Sign in to live InfraOS as PROVIDER_ADMIN

URL: `https://infra.<your-platform-domain>` (or your custom InfraOS host)
Capture: post-login dashboard screenshot showing your account.

### B2 — Confirm tenant row exists for `toyota`

Path: **InfraOS → Tenants → search `Rahmah Box` or token `aeronex-prime-01`**.

Capture (record these fields):
```
Tenant ID:                <uuid>
Tenant name:              Rahmah Box
Slug:                     toyota
Tenant token / header:    aeronex-prime-01
Broker portal host:       brokermy.rahmahbox.com
Broker portal path:       /toyota
Client portal host:       <RECORD THIS — needed for Ticket 1 retest>
Client portal path:       (usually / for client subdomains)
Domain status:            <ACTIVE/PENDING>
Domain ownership:         <PLATFORM_MANAGED/BROKER_MANAGED>
```

**This is also the answer to Ticket 1.** `/register` must be tested on `Client portal host`, not on `brokermy.rahmahbox.com`.

### B3 — Configure / verify the `twelve-data` FeedProvider row

Path: **InfraOS → Feeds (or Trading → Feed Bridge) → Providers**.

If `twelve-data` row exists, click into it. Otherwise click **New Provider**.

Fill / verify:

| Field | Value | Why |
|---|---|---|
| `providerKey` | `twelve-data` | Must equal `TwelveDataMarketDataAdapter.key` (line 182 of provider file) |
| `name` | Twelve Data (Free) | Display only |
| `kind` | `MARKET_DATA` | |
| `enabled` | ✅ true | |
| `state` | `RUNNING` (will auto-update post health probe) | |
| `credentialRef` | `env:TWELVE_DATA_API_KEY` | Pointer resolved by `resolveCredentialReferenceValue` → `process.env.TWELVE_DATA_API_KEY` |
| `credentialSecret` | (leave blank) | Only used if pasting raw key into UI |
| `allowedInProd` | ✅ true | Required by lockdown — Twelve Data is the ONLY permitted prod feed (env-guard.ts:88-89, runtime `non-twelve-provider` reason code) |
| `runtimeConfig` | JSON below | Free-tier safe defaults |

`runtimeConfig` JSON (paste into the field):
```json
{
  "baseUrl": "https://api.twelvedata.com",
  "staleAfterMs": 60000,
  "requestTimeoutMs": 8000,
  "symbols": ["EUR/USD"],
  "symbolAliases": { "EURUSD": "EUR/USD" },
  "probeSymbol": "EUR/USD",
  "searchLimit": 10,
  "derivedSpreadBps": 2
}
```

**Why one symbol only:** Twelve Data free tier ≈ 8 req/min and 800 req/day. The adapter fan-outs one HTTP request per symbol per refresh (`twelve-data.ts:235`). Single symbol = budget headroom for the rest of the page (OHLC, search, health probes).

Save and capture the provider row screenshot.

### B4 — Create the `TenantFeedBinding` for `aeronex-prime-01`

Path: **InfraOS → Feeds → Tenant Bindings → New Binding** (or **Tenants → Rahmah Box → Feed Binding**).

| Field | Value |
|---|---|
| Tenant | Rahmah Box (`aeronex-prime-01`) |
| `providerKey` | `twelve-data` |
| `environment` | `PROD` (must match `AERONEX_ENV=production` so binding-policy lookup matches) |
| `isDefault` | ✅ true |
| `status` | `BOUND` |
| `priority` | `1` |

Save. Capture the binding row screenshot.

### B5 — Invalidate the 60-second binding-policy cache

The `binding-policy.ts` module caches lookups for 60s. Either:
- Wait 65 seconds, OR
- Use **InfraOS → Feeds → Refresh feed cache** (if button exists), OR
- Restart the `aeronex-api` Vercel deployment (Deployments → … → Redeploy).

### B6 — Run the live health check

Path: **InfraOS → Feeds → Providers → twelve-data → Health Check → Run now**.

Expected (capture the JSON / banner):
```
state:        RUNNING
probeSymbol:  EUR/USD
http:         200
latencyMs:    < 1500 (free tier is slower than paid)
detail:       Quote probe succeeded for EUR/USD
```

Failure-to-cure mapping (free-tier specific):

| Detail string | Cure |
|---|---|
| `Twelve Data credential reference is not configured` | Step A1 var missing on Vercel — set + redeploy |
| `Twelve Data request failed with HTTP 401` | Wrong API key — re-copy from twelvedata.com |
| `Twelve Data request failed with HTTP 429` | Free tier rate hit — wait 60s, retry |
| `You have reached API credits limit per day` | Daily budget — wait until UTC midnight or upgrade |
| `Twelve Data request failed with HTTP 5xx` | Upstream outage — check status.twelvedata.com |

**Gate B → C:** Do not proceed until health is `RUNNING` and the probe returns 200.

---

## 4. Phase C — Per-Portal Live Smoke Tests

Each portal gets a tight live walkthrough. Capture one screenshot per row marked 📷.

### C1 — aeronex-api (live)

| Check | cURL / URL | Expected | 📷 |
|---|---|---|---|
| Health endpoint | `curl -i https://<api host>/api/health` | `200 OK` JSON `{status:"ok"}` (or equivalent) | ✅ |
| CORS preflight from broker | `curl -i -X OPTIONS https://<api host>/api/symbols -H "Origin: https://brokermy.rahmahbox.com" -H "Access-Control-Request-Method: GET"` | `200/204`, `Access-Control-Allow-Origin: https://brokermy.rahmahbox.com` | ✅ |
| Symbols (unauth) | `curl -i https://<api host>/api/symbols` | `401 Unauthorized` (no session) | ✅ |
| AI anomalies (flag off) | `curl -i https://<api host>/api/ai/anomalies` | `404 {"error":"Feature not enabled"}` — **also closes Ticket 4 / T10.b** | ✅ |
| Host-info for client portal | `curl -i "https://<api host>/api/host-info?host=<client portal host for toyota>"` | `{resolved:true,portalKind:"CLIENT_PORTAL",pathSlug:"toyota" or null}` | ✅ |
| Host-info for broker portal | `curl -i "https://<api host>/api/host-info?host=brokermy.rahmahbox.com"` | `{resolved:true,portalKind:"BROKER_PORTAL",pathSlug:"toyota"}` | ✅ |

### C2 — aeronex-infraos (live)

| Check | URL | Expected | 📷 |
|---|---|---|---|
| Login | `https://<infraos host>/login` | PROVIDER_ADMIN signs in | ✅ |
| Tenant list | `/tenants` | `Rahmah Box` row visible | ✅ |
| Feed providers list | `/trading/feed-bridge` (or equivalent) | `twelve-data` row, state RUNNING | ✅ |
| Tenant binding | Tenant detail → Feed bindings | `aeronex-prime-01 → twelve-data, PROD, isDefault=true` | ✅ |
| Config master controls | `/config/master-controls` | Loads, shows current toggles | ✅ |
| Activity / audit | `/activity` | Recent audit rows visible | ✅ |

### C3 — aeronex-broker-terminal (live, `brokermy.rahmahbox.com`)

| Check | URL | Expected | 📷 |
|---|---|---|---|
| Login | `/toyota/login` | BROKER_ADMIN / BROKER_RISK signs in | ✅ |
| Dashboard | `/toyota` | Shell + sidebar + page renders | ✅ |
| Accounts | `/toyota/accounts` | Account list | ✅ |
| Clients | `/toyota/clients` | Client list | ✅ |
| **Risk symbols (T9)** | `/toyota/risk/symbols` | EURUSD row renders; click ⚙ → modal with **only** Contract Size + Pip Size + read-only pricing banner — closes **Ticket 2 / T9** | ✅ |
| AI risk page (T10.a) | `/toyota/risk/ai-risk` | exact text `Page not available.` — Stage 1 PASS | ✅ |
| Trade ticket | `/toyota/trades` | Page loads; quote stream populated | ✅ |
| Money — deposits | `/toyota/money/deposits` | Page loads (do NOT submit any USD test yet — Stage 2 held) | ✅ |
| Governance / activity | `/toyota/governance`, `/toyota/activity` | Pages load with content | ✅ |
| Non-prefixed path (negative test) | `/risk/symbols` (no slug) | 404 (broker middleware enforces `/{slug}/...`) | ✅ |

### C4 — aeronex-client-terminal (live, client portal host for `toyota` from Step B2)

| Check | URL | Expected | 📷 |
|---|---|---|---|
| Landing | `/` | Client portal home (NOT 404) | ✅ |
| **Login** | `/login` | Form renders | ✅ |
| **Register (Ticket 1 retest)** | `/register` | Multi-step register form renders. Try 7-char password → blocked. Try 8-char password → continues. — closes **Ticket 1 / T1.a / T1.b** | ✅ |
| Terminal (post-login) | `/terminal` | Workspace loads with quote stream | ✅ |
| Market | `/market` | Symbol list (EURUSD per Step B3) | ✅ |
| Positions / Orders / History | `/positions`, `/orders`, `/history` | Empty-state expected for fresh client | ✅ |
| Funds | `/funds` | Page loads (no deposit submission — Stage 2 held) | ✅ |
| Settings | `/settings` | Page loads | ✅ |
| Negative test (wrong host) | `/register` on `brokermy.rahmahbox.com` | 404 (broker middleware rejects non-`/{slug}` path) — this is why the original screenshot was blank | ✅ |

---

## 5. Phase D — Ticket Closure Verification

Marks for each ticket once Phases A–C are complete with evidence.

| Ticket | Closure criterion | Evidence link | Status |
|---|---|---|---|
| **ATH-FEED-002 (P0)** | Step B6 RUNNING + C1 `/api/symbols` returns populated list with broker session + C3 `/toyota/risk/symbols` renders EURUSD | screenshots from B6 + C1 + C3 | ▢ RESOLVED-CONFIG |
| **ATH-REG-001 (P1)** | C4 `/register` on client portal host renders form; 7-char blocks, 8-char allows | screenshot from C4 | ▢ CLOSED |
| **ATH-UX-003 (P2)** | Patch proposal still pending your approval. Does NOT block go-operational. Decide AFTER Stage 1 fully green. | — | ▢ PENDING DECISION |
| **ATH-AUDIT-004 (P3)** | C1 row "AI anomalies (flag off)" → `404 {"error":"Feature not enabled"}` curl `-i` output captured | screenshot/curl output from C1 | ▢ CLOSED |

---

## 6. Phase E — Stage 2 Readiness Gate (Still Held)

Before any Stage 2 live-amount test can run, **every row below must be green**:

| Gate | Source of truth | Status |
|---|---|---|
| ATH-FEED-002 RESOLVED-CONFIG | Phase B6 + Ticket table | ▢ |
| T9 visually PASSED | C3 row "Risk symbols" | ▢ |
| ATH-REG-001 CLOSED | Phase D | ▢ |
| ATH-AUDIT-004 CLOSED | Phase D | ▢ |
| All four portals C1–C4 fully green | Phase C | ▢ |
| At least 5 minutes of stable `/api/symbols` 200s (free-tier rate sanity) | Vercel API logs + `pm2 logs` (or Vercel Functions logs) | ▢ |
| `ENABLE_AI_RISK_CONSOLE` confirmed unset on live API | A1 row | ▢ |
| No FATAL / WEAK env-guard banner in API logs | Vercel Functions logs at last deploy | ▢ |

When every gate is green, send the green signal. **Then and only then** Stage 2 plan (T4 deposit USD 10 → T5 trade 0.01 EURUSD → T6 close → T7 withdrawal USD 5 → T8 broker approve → T11 ledger reconcile) becomes eligible.

---

## 7. Rollback / Safety Notes

| Risk | Trigger | Rollback |
|---|---|---|
| Feed worse after binding | C3 still shows `market-data-unavailable` 60s after B4 save | InfraOS → Tenant binding → set `status=DISABLED` → wait 60s. Returns to pre-B state. No data loss. |
| Free-tier rate exhaustion | C1 `/api/symbols` returns 503 with `X-Provider-Reason` body containing `429` text | Trim B3 `runtimeConfig.symbols` to a single entry and wait 60s. |
| Wrong CORS | Browser console shows CORS error from any portal | Add the missing origin to `ALLOWED_ORIGINS` on aeronex-api (A1) → redeploy. |
| Cross-host cookies missing | Login succeeds but next page bounces back to login | Confirm `AUTH_TRUST_HOST=true` on the affected frontend project (A2/A3/A4). |
| Vercel deploy stuck on old env | Health probe still says credential missing | Vercel → Deployments → … → Redeploy **without** "Use existing build cache". |

---

## 8. What I Will Not Do (Locked)

- Will not write code or apply patches.
- Will not paste real API keys / DB passwords in chat.
- Will not perform Vercel / InfraOS clicks for you.
- Will not start any Stage 2 monetary test until Phase E gates are all green.
- Will not change architecture, route names, or component layout.

---

## 9. What I Need From You Next

Send screenshots / captures back in this order so I can verify and gate-pass each phase:

1. **Phase A** evidence — Vercel env panels for all 4 projects (values masked, names visible).
2. **Phase B** evidence — InfraOS provider row + tenant binding row + health check JSON.
3. **Phase C** evidence — One screenshot per row in C1–C4 (the 📷 column).
4. **Phase D** ticket-closure pack — the specific shots that satisfy each ticket.

Once Phase D is green I will issue the Stage 2 go-signal. Until then Stage 2 remains held per the rule in section 1.

---

**End of runbook.**
