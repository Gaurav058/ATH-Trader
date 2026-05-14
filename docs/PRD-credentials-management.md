# PRD — Provider Credentials Management (Feed & LP)

**Status:** Draft for build  
**Author:** ATH-TechHub / AeroNex
**Last updated:** 2026-05-14
**Tracking:** v1.1.0 → v1.2.0  
**Owner:** Provider Control Plane (InfraOS)

---

## 1. Context

AeroNex has two distinct "provider" concepts in the trading infrastructure:

- **Feed Provider** — market-data source (quotes, OHLC, streaming ticks). Consumed by Broker and Client terminals via `/api/quotes`, `/api/ohlc`, `/api/quotes/stream`. Currently 5 seeded sample rows (FP-001…FP-005) with `providerKey: null`. Real adapters available: `internal-simulated` (default fallback), `twelve-data` (production-locked default), `mt5-connector` (eligibility-gated).
- **Liquidity Provider (LP)** — execution venue. Where orders route for fills. FIX 4.4 / FIX 5.0 / proprietary / REST bridges. Currently 5 seeded sample rows (LP-01…LP-05) with no credential storage at all.

Commit `78e2af7` (2026-04-23, "feat(api): add provider credential governance and feed binding foundation") laid groundwork for credential storage on **FeedProvider only**:

- Schema fields: `credentialRef`, `credentialUpdatedAt`, `runtimeConfig`, `capabilityFlags`
- PATCH `/api/feed-providers/[id]` accepts those fields, audit-logs changes, gates production with the Twelve-only law
- Runtime resolver (`src/lib/market-data/runtime.ts:73-112`) supports four credential formats: `file://`, `secret://env/VAR`, `env:VAR`, bare `VAR`, plus `*_FILE` companion (Docker secrets convention)

The **UI half** of that upgrade did not ship. The feed-bridge list page and detail page (`/trading/feed-bridge` and `/trading/feed-bridge/[id]`) only expose failover policy and mode in their Settings modals — they have no input for `providerKey`, `credentialRef`, `runtimeConfig`, or `enabled`. Result: today the only way to attach a real feed is via direct SQL or curl against the API.

LP credentials don't exist anywhere — no schema field, no API endpoint, no UI. The seeded LP form (`/trading/lp`) has 4 fields: ID, Name, Region, Bridge.

---

## 2. Problem

InfraOS administrators cannot configure real provider credentials through the portal. Two concrete pain points:

1. **Feed Provider credentials** — Backend supports it, but the UI doesn't expose the inputs. An InfraOS admin who wants to attach Twelve Data (or any external feed) has to operate the database or hit `/api/feed-providers/[id]` with curl. This is a non-starter for non-engineering users and a deployment-time hazard.
2. **LP credentials** — FIX session details, REST API keys, and proprietary bridge credentials cannot be entered or stored at all. LPs currently exist only as catalog records with no way to actually route real orders. The current implementation is essentially mock data.

The Observability panel on `/trading/lp` already shows hardcoded "Credential expiry — LP-04 Vault secret · 12d" placeholder copy, signalling that LP credentials were intended to be a feature but never built.

---

## 3. Goal

InfraOS administrators (role `PROVIDER_ADMIN`) can:

- Enter, rotate, and clear credentials for any Feed Provider via the portal UI
- Enter, rotate, and clear credentials for any Liquidity Provider via the portal UI
- See `credentialUpdatedAt` timestamps and credential-presence indicators
- Trigger connection tests that exercise the stored credentials
- Never see raw credential values in any UI response — only references and metadata

Broker and Client terminals automatically inherit the configured credentials through the existing server-side API calls. No client-side knowledge of credentials.

**Success criteria:**

- All 3 portals operate against real Twelve Data quotes when InfraOS admin enters a Twelve Data API key through the portal — no SQL, no curl, no env-file edits beyond setting the secret.
- LP connection-test button returns green on a properly-configured FIX 4.4 LP using credentials entered through the portal.
- No credential value (`process.env.TWELVE_DATA_API_KEY` content) is ever returned in any API response or rendered in any portal HTML.

---

## 4. Scope

### In scope (this PRD)

- **Phase 1:** Complete the Feed Provider credential UI on `/trading/feed-bridge/[id]` (backend already done — UI only)
- **Phase 2:** Add LP credential storage end-to-end (schema migration + API endpoint + UI page)
- **Phase 3:** Add a "Connection Test" button to both Feed and LP detail pages (Feed has a backend endpoint already; LP needs both)

### Out of scope

- Per-tenant credential overrides (tenants inherit the provider-level credential today; per-tenant overrides become a future PRD if needed)
- Credential vault integration (e.g. HashiCorp Vault, AWS Secrets Manager) — current `credentialRef` model supports `file://` and `env:` pointers, which covers Docker secrets and K8s projected volumes. Vault integration is a deployment concern, not a UI feature.
- Credential rotation reminders / expiry notifications (the data model supports `credentialUpdatedAt` but proactive reminders are a v1.3+ feature)
- LP "add new" credential during create — Phase 2 only edits credentials on existing LPs. Create flow stays 4-field for now.

---

## 5. Phase 1 — Feed Provider Credential UI

### 5.1 Schema

**No change required.** Fields already exist on `FeedProvider`:

```prisma
credentialRef          String?
credentialUpdatedAt    DateTime?
runtimeConfig          Json?
capabilityFlags        Json?
providerKey            String?
enabled                Boolean   @default(false)
```

### 5.2 API

**No change required.** `PATCH /api/feed-providers/[id]` (file `src/app/api/feed-providers/[id]/route.ts`) already accepts all credential-related fields. It:

- Validates with Zod (`PatchFeed`, line 56)
- Updates `credentialUpdatedAt = new Date()` when `credentialRef` changes (line 122)
- Audit-logs the diff with credential values redacted via `auditSafeProviderPayload` (line 138)
- Honours the production "Twelve-only law" (lines 78–93)

The GET endpoint already returns `credentialRef`, `credentialUpdatedAt`, `runtimeConfig`, and `capabilityFlags` (line 30–33) — sanitised through `sanitizeFeedProvider` to ensure no raw secret leakage (the function is at `src/lib/market-data/provider-governance.ts`).

### 5.3 UI

**File to modify:** `aeronex-infraos/src/app/trading/feed-bridge/[id]/page.tsx`

Add a second modal "Credentials" — distinct from the existing "Failover Policy" modal — opened from the page header actions:

```
PageHeader actions:
  [Connection Test]  [Failover Policy]  [Credentials]  [Health Timeline]  [Back]
```

The Credentials modal contains:

| Field | Type | Placeholder | Help text |
|---|---|---|---|
| Provider Key | dropdown (`twelve-data`, `internal-simulated`, `mt5-connector`) | — | Which adapter implementation handles this provider |
| Credential Reference | text input | `env:TWELVE_DATA_API_KEY` | Pointer to the secret. Supports `file://`, `secret://env/VAR`, `env:VAR`, or bare `VAR`. Never paste the raw key here. |
| Runtime Config (JSON) | textarea | `{"symbolMap": {...}, "rateLimitPerMin": 60}` | Non-secret per-provider config. Must be valid JSON. |
| Capability Flags (JSON) | textarea | `{"streaming": true, "ohlc": true}` | Non-secret capability declaration. Must be valid JSON. |
| Enabled | toggle | — | Turn the provider on for runtime use |

**Display panel** above the form, read-only:
- Credential status: `Configured (last updated 12 days ago)` or `Not configured`
- Resolution test: when `credentialRef` is `env:VAR`, show whether `process.env.VAR` is set on the server — without showing the value. Endpoint needed: `GET /api/feed-providers/[id]/credential-status` returning `{ present: boolean, source: "file"|"env"|"none", reference: string }`.

**Validation:**
- Provider Key required when Enabled is true
- Credential Reference must match regex `^(file://|secret://env/|env:|)[A-Za-z_][A-Za-z0-9_]*$` (or a Unix path for `file://`)
- Runtime Config / Capability Flags must parse as JSON (use `JSON.parse` in the client, server re-validates)

**On submit:** PATCH `/api/feed-providers/[id]` with the changed fields. On success: flash toast, refresh, close.

### 5.4 Acceptance criteria

1. InfraOS admin opens `/trading/feed-bridge/FP-001`, clicks Credentials, sees a "Not configured" panel.
2. Admin sets Provider Key to `twelve-data`, Credential Reference to `env:TWELVE_DATA_API_KEY`, Enabled to ON. Saves.
3. Credential status now reads "Configured (just now)".
4. On the server, `process.env.TWELVE_DATA_API_KEY` has a real Twelve Data key. Hitting `/api/quotes?symbol=EURUSD` from a logged-in broker session returns live Twelve Data quotes.
5. Anonymous `curl http://localhost:4103/api/feed-providers/FP-001` returns `credentialRef: "env:TWELVE_DATA_API_KEY"` but never the actual key value.
6. Audit log shows entry: `Feed provider updated: FP-001` with before/after payload (credential values redacted).
7. PATCH attempts from a non-INFRAOS session return 403.

---

## 6. Phase 2 — LP Credentials

### 6.1 Schema migration

**File:** `aeronex-api/prisma/migrations/20260515000000_lp_credentials/migration.sql`

```sql
ALTER TABLE "LiquidityProvider"
  ADD COLUMN "credentialRef"       TEXT,
  ADD COLUMN "credentialUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "runtimeConfig"       JSONB,
  ADD COLUMN "capabilityFlags"     JSONB,
  ADD COLUMN "bridgeEndpoint"      TEXT,
  ADD COLUMN "lastCredentialRotationActor" TEXT;
```

Update `aeronex-api/prisma/schema.prisma`:

```prisma
model LiquidityProvider {
  // ... existing fields ...
  credentialRef                String?
  credentialUpdatedAt          DateTime?
  runtimeConfig                Json?
  capabilityFlags              Json?
  bridgeEndpoint               String?    // e.g. fix.fxmarketnetprime.com:9881
  lastCredentialRotationActor  String?
}
```

Backwards compatibility: all new columns are nullable; existing 5 seeded LPs continue to function (no credential = `state: "PENDING_CONFIG"`).

### 6.2 New API endpoints

**File:** `aeronex-api/src/app/api/lps/[id]/route.ts` (new)

Mirror `feed-providers/[id]/route.ts` structure:

- `GET` — INFRAOS_READ. Returns full LP record, credentialRef passed through `sanitizeLP()` (new helper), credential VALUE never included.
- `PATCH` — INFRAOS_WRITE. Accepts `credentialRef`, `runtimeConfig`, `capabilityFlags`, `bridgeEndpoint`, `enabled`. Audit-logs with `auditSafeLPPayload()` (new helper).

**File:** `aeronex-api/src/app/api/lps/[id]/connection-test/route.ts` (new)

Mirrors `feed-providers/[id]/connection-test/route.ts`. Dispatches to bridge-specific test:
- FIX_4_4 / FIX_5_0 → open TCP socket to `bridgeEndpoint`, attempt FIX logon with credentials, log heartbeat, log out. Timeout 8s.
- REST → make authenticated GET to `bridgeEndpoint/health`. Timeout 5s.
- PROPRIETARY → return `{ status: "skip", reason: "no test harness for proprietary bridge" }`.

Records result in `LiquidityProvider.lastConnectionTestAt`, `.lastConnectionTestStatus`, `.lastConnectionTestDetail` (governance fields already added in migration `20260513000000`).

**File:** `aeronex-api/src/app/api/lps/[id]/credential-status/route.ts` (new)

Returns `{ present: boolean, source: "file"|"env"|"none", reference: string }`. Uses `resolveCredentialReferenceValue()` from `market-data/runtime.ts` — that function should be moved to a shared `lib/credentials.ts` so both feed and LP can call it without circular import.

**File:** `aeronex-api/src/lib/credentials.ts` (new — extracted from `market-data/runtime.ts`)

Move `resolveCredentialReferenceValue()` here. Update `market-data/runtime.ts` to import from the new shared module.

### 6.3 New UI page

**File:** `aeronex-infraos/src/app/trading/lp/[id]/page.tsx` (new)

Mirror the structure of `aeronex-infraos/src/app/trading/feed-bridge/[id]/page.tsx`:

- PageHeader with breadcrumbs `Trading Infrastructure / Liquidity Bridge & LP / {id}` and actions: [Connection Test] [Credentials] [LP Settings] [Back]
- Stat row (4 tiles): State, Avg Spread, Reject %, Slippage
- Two-column card grid: LP card (id, name, region, bridge, environment, route policies) + Credentials Status card (configured/not, last rotated, last test result)
- Tenant Bindings table (already supported via `TenantLPBinding`)
- Three modals: Credentials, LP Settings (thresholds), Binding Settings

**Credentials modal fields:**

| Field | Visible when |
|---|---|
| Bridge Endpoint (text, e.g. `fix.fxmarketnetprime.com:9881`) | always |
| Credential Reference (text, supports `env:` / `file://` / `secret://env/`) | always |
| Runtime Config (JSON textarea, e.g. FIX session config: SenderCompID, TargetCompID, HeartBtInt, ResetOnLogon) | always |
| Capability Flags (JSON textarea) | always |
| Enabled toggle | always |

**LP list page change:** `aeronex-infraos/src/app/trading/lp/page.tsx` line 87 — change `openEntity({ kind: "lp", id: l.id })` to `router.push('/trading/lp/' + l.id)`. The right-drawer entity preview was placeholder behaviour; the new detail page replaces it.

### 6.4 Type updates

**File:** `aeronex-infraos/src/lib/api-types.ts`

Extend `LP` type:

```typescript
export type LP = {
  // ... existing ...
  credentialRef: string | null;
  credentialUpdatedAt: string | null;
  runtimeConfig: Record<string, unknown> | null;
  capabilityFlags: Record<string, unknown> | null;
  bridgeEndpoint: string | null;
  enabled: boolean;
}
```

The raw secret never appears in this type — only the reference string. Same convention as `FeedProvider`.

### 6.5 Acceptance criteria

1. After migration, all 5 seeded LPs exist on the LP list, click-through to `/trading/lp/LP-01` works.
2. InfraOS admin enters `env:FXMARKETNET_FIX_PASSWORD`, `fix.fxmarketnetprime.com:9881`, and a FIX session JSON config, sets Enabled to ON. Saves.
3. `process.env.FXMARKETNET_FIX_PASSWORD` is set on the server.
4. Connection Test button returns green within 8 seconds.
5. `GET /api/lps/LP-01` returns `credentialRef: "env:FXMARKETNET_FIX_PASSWORD"` but never the actual password.
6. Audit log shows `LP updated: LP-01` with credential value redacted.
7. Non-INFRAOS PATCH attempts return 403.
8. Removing the `credentialRef` (saving empty) sets `enabled = false` automatically (safety: a disabled LP cannot route).

---

## 7. Phase 3 — Connection Test parity

Already exists for feed providers. Add equivalent button + endpoint for LPs (covered in Phase 2 §6.2).

Add a `connection-test` button to the Feed Provider detail page header — backend already exists at `/api/feed-providers/[id]/connection-test/route.ts`, UI just needs a button that calls it and shows the result.

---

## 8. Non-functional requirements

**Security:**

- Raw credential values must never appear in any HTTP response body or HTML rendered to the browser.
- All credential mutations are audit-logged with credential value redacted (use existing `auditSafeProviderPayload` pattern).
- All credential endpoints require `INFRAOS_WRITE` role (PROVIDER_ADMIN or PROVIDER_OPS, depending on policy).
- The `credential-status` endpoint may return whether the secret is present (boolean), but never the value or any hint at length / hash.
- CSP `connect-src 'self'` already enforced — no exfiltration possible from the browser side.

**Audit:**

- Every PATCH that changes `credentialRef` writes an audit entry with `severity: "WARN"` and includes the actor user ID.
- The `lastCredentialRotationActor` column on LP is populated on every credential change.

**Observability:**

- Emit a structured log line on every credential resolution attempt (success / fail / missing) with the **reference**, never the value.
- Pino redaction is already configured (`src/lib/logger.ts:28-49` redacts paths matching `password`, `token`, `secret`, `credentialValue`, `*.credentialValue`, etc.).

**Production lock parity:**

- LP credential PATCH should NOT have a "Twelve-only law" gate. That law is specific to feed providers because we don't yet trust other market-data adapters in production. LPs are independent — any LP can run in production.
- Future: a "Production LP allowlist" master control could be added later if needed.

---

## 9. Test plan

**Unit tests** (vitest, in `aeronex-api/tests/`):

- `lp-credentials.test.ts` — PATCH with various credential reference formats; assert audit redaction; assert 403 on wrong realm.
- `credentials.test.ts` — `resolveCredentialReferenceValue()` with each of the 4 formats, plus `*_FILE` companion, plus error cases (missing env var, unreadable file).
- `feed-credential-status.test.ts` — `GET /api/feed-providers/[id]/credential-status` returns `present` boolean correctly across all 4 reference formats.

**Integration tests** (curl-based, add to `scripts/pre-deploy-smoke.sh`):

- After login, PATCH a feed provider with `credentialRef`, GET it back, assert `credentialRef` is the reference (not the value) and `credentialUpdatedAt` is recent.
- Same for an LP.
- Connection-test endpoint returns 200 + valid status JSON.

**Manual UAT checklist:**

- Set `TWELVE_DATA_API_KEY` env var with a real key
- InfraOS portal → feed-bridge → FP-001 → Credentials → set `providerKey: "twelve-data"` and `credentialRef: "env:TWELVE_DATA_API_KEY"`
- Open broker portal, log in as `admin@halcyonfx.com`
- Observe quotes panel: should show real Twelve Data quotes (verify with their dashboard's rate-limit counter ticking)
- Same for client portal, trader user
- InfraOS portal → trading/lp → LP-01 → Credentials → fill FIX details with valid sandbox credentials → Connection Test → green
- Stop the API. Restart. Repeat verification — credentials persist.

---

## 10. Migration safety

- All new columns on `LiquidityProvider` are nullable. Existing rows continue to function.
- No existing API endpoint changes shape — only new fields appear on the response.
- No existing UI route is removed; the LP list page changes one line (`openEntity` → `router.push`), backwards compatible because both paths land on a working page.
- Rollback: `prisma migrate resolve --rolled-back 20260515000000_lp_credentials` + drop the new columns. UI tolerates absent credential fields (treat as "Not configured").

---

## 11. Open questions

1. **Should the LP "Add new" flow include credential entry?** Current PRD says no (keep 4-field create, edit on detail page). If yes: extends create flow with optional credentials step. Decision needed before build.
2. **Multi-tenant LP credentials:** today an LP has one set of credentials shared across all bound tenants. Some brokers may need per-tenant LP credentials (a single LP serving brokers with different sub-accounts). Future PRD; flag as not-in-scope here.
3. **Encryption at rest:** the `credentialRef` is never the secret, so the DB never stores secret material. But should we additionally encrypt `runtimeConfig` if it ever contains sensitive parameters (e.g. account numbers)? Recommend: no — `runtimeConfig` should explicitly forbid secrets and policy that with a code comment + schema validation.
4. **Bridge-endpoint validation:** do we enforce DNS resolution / port reachability at PATCH time, or only at connection-test time? Recommend: only at connection-test time (PATCH may be done before the bridge is exposed to the AeroNex network).

---

## Appendix A — Interim workaround (today, before this PRD ships)

Until the UI lands, an InfraOS admin can wire up a real Twelve Data feed in 3 steps:

```bash
# 1. Add the real key to API env
echo 'TWELVE_DATA_API_KEY=your-real-key-here' >> /Users/gaurav/Documents/GitHub/ATH-Trader/aeronex-api/.env

# 2. Restart the API
lsof -ti :4103 | xargs kill -9
( cd /Users/gaurav/Documents/GitHub/ATH-Trader && npm run dev ) &

# 3. Point the primary feed at twelve-data + set the credential reference
psql "postgresql://gaurav@localhost:5432/aeronex" <<SQL
UPDATE "FeedProvider"
  SET "providerKey"          = 'twelve-data',
      "credentialRef"        = 'env:TWELVE_DATA_API_KEY',
      "credentialUpdatedAt"  = NOW(),
      "enabled"              = true,
      "state"                = 'RUNNING'
  WHERE "id" = 'FP-001';
SQL
```

Verify with:

```bash
curl -s "http://localhost:4103/api/feed-providers/FP-001" | jq .
# Should show credentialRef: "env:TWELVE_DATA_API_KEY", credentialUpdatedAt populated.
```

Once the PRD ships, this workflow is replaced by `/trading/feed-bridge/FP-001` → Credentials button.

For LPs there is no workaround — credentials simply cannot be stored until Phase 2 ships.

---

## Appendix B — Effort estimate

| Phase | Files touched | Files created | Estimated effort |
|---|---|---|---|
| 1 (Feed UI) | 1 (`feed-bridge/[id]/page.tsx`) | 1 (`credential-status/route.ts`) | 4–6 hours |
| 2 (LP full stack) | 4 (schema, list page, api-types, sanitize lib) | 5 (migration, 3 routes, detail page) | 12–16 hours |
| 3 (Connection test parity) | 1 (feed detail page button) | 0 | 1 hour |
| **Total** | | | **~3 days for one engineer** |

Both phases can be sequenced (Phase 1 ships first, Phase 2 follows). They share no files except `lib/credentials.ts` extraction in Phase 2.
