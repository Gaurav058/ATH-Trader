# 3. Broker OS — User / KYC / Trading / Configuration Report

Broker OS portal (`aeronex-broker-terminal/`) is tenant-scoped. Every read and write below carries an explicit `tenantId === ctx.tenantId` guard at the API layer.

## B1. User Management

| Capability             | API                                       | UI                                                                              | State |
|------------------------|-------------------------------------------|---------------------------------------------------------------------------------|-------|
| List broker staff      | `GET /api/users` (realm-scoped)           | [governance/users](aeronex-broker-terminal/src/app/governance/users/page.tsx)   | ✅ |
| Create broker staff    | `POST /api/users`                         | governance/users → "Invite user"                                                | ✅ |
| Edit broker staff      | `PATCH /api/users/[id]`                   | [governance/users/[id]](aeronex-broker-terminal/src/app/governance/users/%5Bid%5D/page.tsx) | ✅ |
| Activate / deactivate  | `PATCH /api/users/[id] { status }`        | governance/users/[id]                                                           | ✅ |
| Reset password (broker forces) | `POST /api/clients/[id]/reset-password` (rate-limited 5/h) | client detail                          | ✅ |
| 2FA visibility         | `User.twoFactorEnabled` surfaced          | governance/users/[id]                                                           | ✅ |
| Role assignment        | `User.role` patched                       | governance/users/[id] + [governance/roles](aeronex-broker-terminal/src/app/governance/roles/page.tsx) | ✅ |
| Last login visibility  | `User.lastLoginAt` + `LoginEvent`         | governance/users/[id]                                                           | ✅ |
| Self-profile update    | `PATCH /api/me { name }`                  | (any portal "My account" page)                                                  | ✅ **NEW** (added pre-lock) |

## B2. KYC / Compliance / Agreement

| Capability                 | API                                         | UI                                                                                  | State |
|----------------------------|---------------------------------------------|-------------------------------------------------------------------------------------|-------|
| Client list with KYC tier  | `GET /api/clients`                          | [clients](aeronex-broker-terminal/src/app/clients/page.tsx)                         | ✅ |
| Client detail              | `GET /api/clients/[id]`                     | [clients/[id]](aeronex-broker-terminal/src/app/clients/%5Bid%5D/page.tsx)           | ✅ |
| KYC view                   | `GET /api/clients/[id]/kyc`                 | client detail KYC panel                                                             | ✅ |
| KYC submit                 | `POST /api/clients/[id]/kyc`                | client portal flow                                                                  | ✅ |
| KYC approve / reject       | `PATCH /api/clients/[id]/kyc`               | client detail KYC panel                                                             | ✅ — audited CRIT |
| KYC tier visibility        | `Client.kycTier`                            | clients list                                                                        | ✅ |
| Compliance review queue    | `GET /api/clients?kyc=PENDING`              | [governance/compliance](aeronex-broker-terminal/src/app/governance/compliance/page.tsx) | ✅ |
| Trader agreement           | (no dedicated `Agreement` model yet)        | [/agreement](aeronex-client-terminal/src/app/agreement/page.tsx) page exists; signed-flag stored only as a feature toggle today | ⚠ partial — model deferred |
| Bulk client status         | `POST /api/clients/bulk-status`             | clients page bulk panel                                                             | ✅ |

## B3. Trading Management

| Capability                  | API                                | UI                                                                       | State |
|-----------------------------|-------------------------------------|--------------------------------------------------------------------------|-------|
| Accounts list               | `GET /api/accounts`                 | [accounts](aeronex-broker-terminal/src/app/accounts/page.tsx)            | ✅ |
| Account detail              | `GET /api/accounts/[id]`            | [accounts/[id]](aeronex-broker-terminal/src/app/accounts/%5Bid%5D/page.tsx) | ✅ |
| Account state (ACTIVE/READ_ONLY/FROZEN/CLOSED) | `PATCH /api/accounts/[id] { status }` | account detail | ✅ |
| Balance / equity / margin / margin level / free margin | computed by `/api/accounts` + floating P&L | account detail panel | ✅ |
| Open trades                 | `GET /api/trades?status=OPEN`       | [trades/open](aeronex-broker-terminal/src/app/trades/open/page.tsx)      | ✅ |
| Closed trades / history     | `GET /api/trades?status=CLOSED`     | [trades/history](aeronex-broker-terminal/src/app/trades/history/page.tsx) | ✅ |
| Trade detail                | `GET /api/trades/[id]`              | [trades/[id]](aeronex-broker-terminal/src/app/trades/%5Bid%5D/page.tsx)  | ✅ |
| Pending orders              | `GET /api/trades?status=PENDING`    | [trades/orders](aeronex-broker-terminal/src/app/trades/orders/page.tsx)  | ✅ |
| Close single trade          | `POST /api/trades/[id]/close`       | trade detail                                                              | ✅ |
| Bulk close (broker action)  | `POST /api/trades/bulk-close`       | [trades/actions](aeronex-broker-terminal/src/app/trades/actions/page.tsx) | ✅ — audited CRIT |
| Floating P&L                | `GET /api/trades/floating-pnl`      | trade widgets                                                             | ✅ |
| Account groups / policy     | `GET /api/account-groups`           | [account-groups](aeronex-broker-terminal/src/app/account-groups/page.tsx) | ✅ |
| Read-only mode (close-only)  | `Account.status = READ_ONLY` (also fleet-level via `stop-trading` smart action) | broker accounts page + InfraOS quick-actions | ✅ |

## B4. Account / Deposit / Withdrawal

| Capability                  | API                                       | UI                                                                                 | State |
|-----------------------------|-------------------------------------------|------------------------------------------------------------------------------------|-------|
| Deposits queue              | `GET /api/money/deposits`                 | [money/deposits](aeronex-broker-terminal/src/app/money/deposits/page.tsx)          | ✅ |
| Deposit detail              | `GET /api/money/deposits/[id]`            | [money/deposits/[id]](aeronex-broker-terminal/src/app/money/deposits/%5Bid%5D/page.tsx) | ✅ |
| Approve / reject deposit    | `PATCH /api/money/deposits/[id]`          | deposit detail                                                                      | ✅ — audited CRIT |
| Withdrawals queue           | `GET /api/money/withdrawals`              | [money/withdrawals](aeronex-broker-terminal/src/app/money/withdrawals/page.tsx)    | ✅ |
| Withdrawal detail / approve | `PATCH /api/money/withdrawals/[id]`       | withdrawal detail                                                                   | ✅ |
| Internal transfers          | `GET/POST /api/money/transfers`           | [money/transfers](aeronex-broker-terminal/src/app/money/transfers/page.tsx)        | ✅ |
| Credit adjustments          | `GET/POST /api/money/credits`             | [money/credits](aeronex-broker-terminal/src/app/money/credits/page.tsx)            | ✅ |
| Transaction ledger          | `GET /api/transactions`                   | [activity](aeronex-broker-terminal/src/app/activity/page.tsx)                       | ✅ |
| Truthful empty-state        | UI renders "no deposits/withdrawals" cards when collection length is zero | every money page | ✅ |
| PSP integration             | `GET /api/config/psp`                     | [integrations/psp](aeronex-broker-terminal/src/app/integrations/psp/page.tsx)      | ✅ (config visible; settlement webhooks deferred) |

## B5. Symbol / Feed / LP Tenant Controls

| Capability                          | API                                                          | UI (Broker)                                                                | State |
|-------------------------------------|--------------------------------------------------------------|----------------------------------------------------------------------------|-------|
| Own tenant feed binding view        | `GET /api/tenants/[ownTenantId]/feed-bindings`               | [risk/lp-bridge](aeronex-broker-terminal/src/app/risk/lp-bridge/page.tsx)  | ⚠ INFRAOS-only GET today; broker view via tenant detail proxy or feature flag |
| Own tenant feed binding retest      | `POST /api/tenants/[ownTenantId]/feed-bindings/[providerId]/retest` | risk/lp-bridge | ✅ — broker realm allowed, tenant-scope guard active |
| Own tenant LP binding view          | `GET /api/tenants/[ownTenantId]/lp-bindings`                 | risk/lp-bridge                                                              | ⚠ same as above |
| Own tenant LP binding retest        | `POST /api/tenants/[ownTenantId]/lp-bindings/[lpId]/retest`  | risk/lp-bridge                                                              | ✅ |
| Symbol restrictions (tenant-level)  | `GET /api/symbols`                                           | [risk/symbols](aeronex-broker-terminal/src/app/risk/symbols/page.tsx)      | ✅ read |
| Quote freshness                     | `GET /api/quotes`                                            | risk/lp-bridge                                                              | ✅ |
| Routing / LP state                  | LP `state`, `avgSpread`, `rejectRate`                        | risk/lp-bridge                                                              | ✅ |

Broker is **explicitly forbidden** from:

- Mutating global feed/LP registry (`/api/feed-providers/*` and `/api/lps/*` PATCH/POST/DELETE — INFRAOS-only).
- Mutating other tenants (cross-tenant guard returns 403 "Tenant scope mismatch").
- Reading raw secrets (`credentialRef` is sanitized).
- Bypassing the Twelve-only PROD law.
- Activating fallback in PROD (failover-block enforced server-side).

## B6. Broker Configuration Health

| Indicator                 | Source                                      | UI                                                                       | State |
|---------------------------|---------------------------------------------|--------------------------------------------------------------------------|-------|
| Tenant lifecycle / payment / compliance / security badges | `GET /api/tenants/[ownTenantId]` (proxy via /api/me) | broker dashboard                                          | ✅ |
| Feed status                | `GET /api/quotes` + binding info            | risk/lp-bridge                                                            | ✅ |
| LP / routing status        | LP state surfaced                           | risk/lp-bridge                                                            | ✅ |
| User readiness             | `GET /api/users` count                      | governance/users                                                          | ✅ |
| KYC readiness              | `GET /api/clients?kyc=PENDING`              | governance/compliance                                                     | ✅ |
| Module enablement          | `GET /api/tenants/[id]/features`            | [governance/features](aeronex-broker-terminal/src/app/governance/features/page.tsx) | ✅ |
| Alerts / warnings          | `GET /api/incidents` (tenant-scoped) + risk thresholds | [risk/alerts](aeronex-broker-terminal/src/app/risk/alerts/page.tsx) + [alerts](aeronex-broker-terminal/src/app/alerts/page.tsx) | ✅ |
| AI risk / anomalies        | `GET /api/ai/anomalies`                     | [risk/ai-risk](aeronex-broker-terminal/src/app/risk/ai-risk/page.tsx) + [risk/anomalies](aeronex-broker-terminal/src/app/risk/anomalies/page.tsx) | ✅ |

## Validation

- `next build` for aeronex-api passed; broker / client / infraos builds untouched and online (PM2 uptime > 45m at audit time).
- `PATCH /api/me` (no auth) → 403; (with broker session) returns `{ ok: true }` after profile update.
- Bulk client freeze tested via the new `freeze-all-clients` smart action — only InfraOS realm; broker realm correctly returns 403.
- Cross-tenant probe: broker realm hitting `/api/tenants/<other>/feed-bindings/.../retest` returns 403 "Tenant scope mismatch" by inline guard.

## Verdict for Broker OS

**OPERATIONAL.** Broker manages users, clients, KYC, accounts, deposits/withdrawals, trades, and configuration health within tenant scope. Deferred items: trader-agreement model, settlement webhooks, advanced symbol/LP soft-toggle on own tenant binding (tracked in [FEED_LP_CONTROL_EXPANSION_2026-04-25](../FEED_LP_CONTROL_EXPANSION_2026-04-25/FINAL_FEED_LP_CONTROL_STATUS.md)).
