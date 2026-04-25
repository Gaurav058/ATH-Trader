# TROUBLESHOOTING AND SMALL-OPS REPORT
Day-to-day diagnostic surfaces.

## What's operationally usable today

### 1. Provider diagnostics
- **Provider status** — `/trading/feed-bridge` shows each provider's `isEnabled`, health badge, and `lastConnectionTestAt`.
- **Connection-test action** — button per provider calls `POST /api/feed-providers/:id/connection-test`. Result includes provider-reported latency and tick-delay. Audited.
- **Last successful quote pull time** — `/trading/health` surfaces `latencyMs` and `tickDelayMs` per provider from `GET /api/services`.

### 2. Quote / symbol diagnostics
- **Quote freshness age** — `GET /api/quotes` returns `X-Provider-*` headers; InfraOS dashboard polls and surfaces a banner when stale.
- **Symbol sync / validity** — `/trading/symbols` health column, powered by `GET /api/symbols?health=1`.
- **Symbol resync** — `/operations/quick-actions` action=resync (audited).

### 3. Tenant diagnostics
- **Tenant binding status** — `/trading/feed-bridge/:tenantId` reads `GET /api/tenants/:id/feed-bindings` and shows which provider is default and which are inactive.
- **Tenant lifecycle / trading mode** — `/tenants/registry` dashboard.
- **Last activity** — `lastActivity` column (from `GET /api/tenants`).

### 4. Auth / session diagnostics
- **Auth/session health** — self-service in all 3 terminals at `/settings/security` via `GET /api/me/session` and `GET /api/me/sessions`.
- **User anomalies** — `riskScore` and `lastLoginAt` visible at `/security/access` (InfraOS) and `/governance/compliance` (Broker).

### 5. Route / service health
- **API health** — `GET /api/health` returns HTTP 200 + JSON payload with DB reachability and boot timestamp.
- **Service summary** — `/trading/health` reads `GET /api/services` (aggregated health + provider roll-up).

### 6. Alerts / recent errors
- **Alert center** — `/alerts` shows recent alerts (`GET /api/alerts`); security-category alerts gated by `SYNTHETIC_PANELS_HIDDEN`.
- **Recent rejected orders** — `/risk/trades` with `status=REJECTED`; diagnostic reason is persisted on the trade row.

## Remediation tools that exist

| Tool | Action | Audit | Status |
|---|---|---|---|
| Resync symbols | `POST /api/actions action=resync` | Yes | Present |
| Refresh feature flags | `PATCH /api/features` forces re-read | Yes | Present |
| Revoke own sessions | `DELETE /api/me/sessions/:id` | Yes | Present (self-only) |
| Admin-initiated revoke of another user's sessions | — | — | **Missing — gap B2** |
| Clear cached symbol map | — | — | **Missing** — documented below as gap T1 |
| Retest tenant binding (without recreate) | — | — | **Missing — gap B3** |
| Force-revalidate tenant feed binding | Workaround: update binding row → cache invalidates | Yes | Partial |
| Force connection-test on provider | `POST /api/feed-providers/:id/connection-test` | Yes | Present |

## Audit expectation
All remediation actions surfaced from a UI button must write an `AuditLog` row carrying actor, target, action, and reason (where applicable). Current surfaces already conform; additions listed in the gap list below must carry the same requirement.

## Gaps (named)

| # | Gap | Proposed surface |
|---|---|---|
| T1 | Clear cached symbol map | `POST /api/admin/cache/clear` with scope (`symbols`, `providers`, `quotes-window`). Audit `CRIT`. |
| T2 | Stale symbol / alias mismatch warnings surfaced as a dedicated panel | `/trading/symbols` warnings strip driven by the existing `health` field |
| T3 | Consolidated "recent operational errors" panel | `/operations` tab reading a rolling slice of audit + alerts |
| T4 | User session anomalies surfaced as alerts (not just field) | Alert generator on failed-login burst / geo anomalies |

## Minimum operator cheat-sheet (today)

```
Provider outage?
  InfraOS → /trading/feed-bridge → pick provider → "Connection test"
  If red:
    - check provider's X-Provider-Reason via /trading/health
    - pivot to TWELVE_OUTAGE_RUNBOOK.md (prior pass)

Tenant broken?
  InfraOS → /trading/feed-bridge/:tenantId
  InfraOS → /tenants/registry → pick tenant → status
  Broker  → /risk → tenant dashboards

User locked out?
  Broker → /governance/users → status
  If MFA-locked: today requires DB-level action (B1 gap)

Stale symbols?
  InfraOS → /operations/quick-actions → "Resync symbols"

Audit trail for X?
  InfraOS → /security/audit  (or Broker → /activity for own tenant)
```

## Summary
The frequent-use diagnostic surfaces are present and operable. The 4 gaps above are tracked in `FINAL_PRE_GO_LIVE_OPERATIONS_DECISION.md` as conditional items and do not block pilot rollout.
