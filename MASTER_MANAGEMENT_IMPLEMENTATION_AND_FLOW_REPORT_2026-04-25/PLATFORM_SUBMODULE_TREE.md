# Platform Sub-Module Tree

**Date:** 2026-04-25
**Scope:** Page/route segments per app — the operator-visible surface.

## aeronex-api (92 endpoints; full inventory in [API_INVENTORY.csv](../API_INVENTORY.csv))

### Auth & Identity
- `POST /api/auth/register`
- `[GET|POST] /api/auth/[...nextauth]`
- `GET /api/csrf-token`
- `GET /api/me`, `PATCH /api/me`
- `GET|POST /api/me/kyc`
- `GET|POST|DELETE /api/me/2fa`, `POST /api/me/2fa/verify-step-up`
- `POST /api/me/change-password`
- `GET /api/me/login-events`
- `GET /api/me/sessions`, `DELETE /api/me/sessions/[id]`
- `GET /api/me/features`

### Tenants
- `GET|POST /api/tenants`
- `GET|PATCH /api/tenants/[id]`
- `GET|PATCH /api/tenants/[id]/features`
- `GET|POST /api/tenants/[id]/feed-bindings`, `DELETE /api/tenants/[id]/feed-bindings/[providerId]`, `POST /api/tenants/[id]/feed-bindings/[providerId]/retest`
- `GET|POST /api/tenants/[id]/lp-bindings`, `PATCH|DELETE /api/tenants/[id]/lp-bindings/[lpId]`, `POST /api/tenants/[id]/lp-bindings/[lpId]/retest`

### Clients (admin)
- `GET|POST /api/clients`, `GET|PATCH /api/clients/[id]`
- `POST /api/clients/[id]/reset-password`
- `POST /api/clients/[id]/reset-mfa` (CRIT, reason ≥4)
- `POST /api/clients/[id]/revoke-sessions` (CRIT, reason ≥4)
- `POST /api/clients/[id]/kyc`
- `POST /api/clients/bulk-status`

### Users (operators)
- `GET|POST /api/users`, `GET|PATCH /api/users/[id]`

### Accounts
- `GET|POST /api/accounts`, `GET|PATCH|DELETE /api/accounts/[id]`
- `GET|POST /api/account-groups`, `GET|PATCH /api/account-groups/[id]`

### Trades
- `GET|POST /api/trades`, `GET /api/trades/[id]`
- `POST /api/trades/[id]/close`, `POST /api/trades/bulk-close`
- `GET /api/trades/floating-pnl`

### Money
- `GET|POST /api/money/deposits`, `GET|PATCH /api/money/deposits/[id]`
- `GET|POST /api/money/withdrawals`, `GET|PATCH /api/money/withdrawals/[id]`
- `GET|POST /api/money/transfers`, `GET|PATCH /api/money/transfers/[id]`
- `GET|POST /api/money/credits` (BROKER, CRIT-audited, reason ≥6)

### Feed / LP / Market data
- `GET /api/feed-providers`, `GET|PATCH /api/feed-providers/[id]`
- `GET /api/feed-providers/[id]/connection-test`
- `GET /api/lps`, `GET|PATCH /api/lps/[id]`
- `GET /api/lps/[id]/connection-test`
- `GET /api/quotes`, `GET /api/quotes/stream` (SSE)
- `GET /api/ohlc`
- `GET /api/symbols`, `GET|PATCH /api/symbols/[code]`
- `GET /api/search`

### Config
- `GET|POST /api/config/system` (8 master switches, CRIT)
- `GET|POST|PATCH /api/config/smtp`
- `GET|POST|PATCH /api/config/psp`
- `GET|POST|PATCH /api/config/email-templates`
- `GET|POST /api/config/branding`

### Operations / Audit
- `POST /api/actions` (21 audited smart actions; see InfraOS report)
- `POST /api/admin/cleanup`
- `GET /api/audit`, `GET /api/audit/[id]`
- `GET /api/login-events`
- `GET|POST /api/incidents`, `GET /api/incidents/stream` (SSE)
- `GET /api/alerts`, `GET /api/activity`
- `GET|POST /api/notices`
- `GET|POST /api/tickets`
- `GET /api/services`, `GET /api/dashboard`, `GET /api/health`

### AI / Risk
- `POST /api/ai/intent`, `GET /api/ai/anomalies`
- `GET|PATCH /api/risk/policy`, `POST /api/risk/recompute`

### Misc
- `GET|POST /api/features`
- `GET|POST /api/watchlist`
- `POST /api/uploads`
- `GET /api/invoices`

## aeronex-infraos page tree
```
/login, /change-password
/                                  (dashboard — Service Health, Activity, Alerts)
/tenants                           (list)
/tenants/[id]                      (detail)
/tenants/[id]/edit
/tenants/[id]/kyc                  (KYC review list)
/tenants/[id]/billing
/tenants/[id]/compliance
/users, /users/[id]
/config                            (config landing)
/config/system                     (system config / 8 switches)
/config/master-controls            (NEW — master operations UI)
/config/flags                      (feature flags)
/config/templates                  (email templates landing)
/config/templates/branding
/config/templates/email
/config/smtp
/config/automation
/config/dealing-policy
/config/feeds, /config/feeds/[id]
/config/lps, /config/lps/[id]
/config/bindings                   (tenant ↔ feed/LP mapping)
/operations                        (ops landing)
/operations/risk-engine
/operations/notifications
/operations/release
/operations/incidents
/operations/alerts
/operations/health
/activity                          (real-time stream, 5s poll)
/audit                             (searchable audit log)
/alerts, /alerts/[id]
/help/docs, /help/release-notes, /help/contact, /help/constitution
/support/email
```

## aeronex-broker-terminal page tree
```
/login, /change-password
/                                  (broker home / KPIs)
/trades, /trades/[id], /trades/open, /trades/history, /trades/orders
/trades/actions, /trades/copy, /trades/pamm, /trades/floating-pnl
/risk-engine, /ai-console, /anomalies
/accounts, /accounts/[id]
/account-groups, /account-groups/[id]
/clients, /clients/[id]
/clients/[id]/kyc                  (KYC review)
/clients/invitations
/clients/bulk-actions
/money/deposits, /money/deposits/[id]
/money/withdrawals, /money/withdrawals/[id]
/money/transfers, /money/transfers/[id]
/money/credits
/invoices
/governance/users, /governance/users/[id]
/governance/audit
/governance/invoices
/governance/roles                  (role/permission matrix)
/governance/settings
/governance/compliance
/config/smtp, /config/branding, /config/psp
/symbols, /symbols/[code]
/watchlist
/support
/integrations/psp
/alerts, /alerts/[id]
/activity, /notifications
```

## aeronex-client-terminal page tree
```
/login, /register
/                                  (home dashboard)
/terminal                          (live trading workspace — chart, depth, ticket)
/positions, /positions/[id]
/transactions, /transactions/[id]  (deposits, withdrawals, credits, transfers history)
/pamm
/market-watch, /market-data
/watchlist
/settings                          (settings landing)
/settings/profile
/settings/security                 (password, 2FA, devices, session revoke)
/settings/preferences              (UI prefs)
/settings/notifications
/settings/api-keys
/settings/kyc                      (self-service KYC submission)
/support, /support/tickets, /support/tickets/[id]
/support/messages, /support/help
```

## Notes
- All InfraOS pages are realm-gated by middleware; un-authorized clicks redirect to `/login`.
- All Broker pages enforce tenant scope on every API call.
- Client pages enforce per-user scope; never see another client's account or transactions.
