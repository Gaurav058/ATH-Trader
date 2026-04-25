# Broker OS Operations Report

**Date:** 2026-04-25
**Realm:** BROKER — own-tenant operations.

## A. Trading workspace
- **Surfaces**: [/trades](aeronex-broker-terminal/src/app/trades), `/trades/[id]`, `/trades/open`, `/trades/history`, `/trades/orders`, `/trades/actions`, `/trades/floating-pnl`, `/trades/copy`, `/trades/pamm`.
- **API**: `/api/trades*`, `/api/trades/floating-pnl`.
- **Status**: PASS.

## B. Risk + AI
- **Surfaces**: [/risk-engine](aeronex-broker-terminal/src/app/risk-engine), [/ai-console](aeronex-broker-terminal/src/app/ai-console), [/anomalies](aeronex-broker-terminal/src/app/anomalies).
- **API**: `/api/risk/policy`, `/api/risk/recompute`, `/api/ai/intent`, `/api/ai/anomalies`.
- **Status**: PASS WITH CONDITIONS — UI scaffolding is honest; advanced AI/risk model evolution is post-lock scope.

## C. Account management
- **Surfaces**: [/accounts](aeronex-broker-terminal/src/app/accounts), `/accounts/[id]`, [/account-groups](aeronex-broker-terminal/src/app/account-groups), `/account-groups/[id]`.
- **API**: `/api/accounts*`, `/api/account-groups*`.
- **Status**: PASS.

## D. Clients & KYC
- **Surfaces**: [/clients](aeronex-broker-terminal/src/app/clients), `/clients/[id]`, `/clients/[id]/kyc`, `/clients/invitations`, `/clients/bulk-actions`.
- **API**: `/api/clients*`, `/api/clients/[id]/kyc`, `/api/clients/[id]/reset-password`, `/api/clients/[id]/reset-mfa`, `/api/clients/[id]/revoke-sessions`, `/api/clients/bulk-status`.
- **Admin interventions**: Reset MFA + Revoke Sessions added in GTM closure pass — both reason-required, CRIT-audited.
- **Status**: PASS.

## E. Money / financial ops
- **Surfaces**: [/money/deposits](aeronex-broker-terminal/src/app/money/deposits), `/money/deposits/[id]`, [/money/withdrawals](aeronex-broker-terminal/src/app/money/withdrawals), `/money/withdrawals/[id]`, [/money/transfers](aeronex-broker-terminal/src/app/money/transfers), `/money/transfers/[id]`, [/money/credits](aeronex-broker-terminal/src/app/money/credits).
- **API**: `/api/money/deposits*`, `/api/money/withdrawals*`, `/api/money/transfers*`, `/api/money/credits` (CRIT, reason ≥6).
- **Status**: PASS.

## F. Governance
- **Surfaces**: [/governance/users](aeronex-broker-terminal/src/app/governance/users), `/governance/users/[id]`, [/governance/roles](aeronex-broker-terminal/src/app/governance/roles), [/governance/audit](aeronex-broker-terminal/src/app/governance/audit), [/governance/invoices](aeronex-broker-terminal/src/app/governance/invoices), [/governance/compliance](aeronex-broker-terminal/src/app/governance/compliance), [/governance/settings](aeronex-broker-terminal/src/app/governance/settings).
- **Status**: PASS.

## G. Tenant-scoped feed/LP visibility
- Brokers see own tenant's bindings; cannot mutate provider master records.
- API enforced at `/api/tenants/[id]/feed-bindings` and `/api/tenants/[id]/lp-bindings` with realm + tenant guard.
- **Status**: PASS.

## H. Broker config / health
- **Surfaces**: [/config/smtp](aeronex-broker-terminal/src/app/config/smtp), [/config/branding](aeronex-broker-terminal/src/app/config/branding), [/config/psp](aeronex-broker-terminal/src/app/config/psp).
- **Status**: PASS.

## I. Symbols, watchlist, support, alerts
- All routes exist; all guarded; data displays truthfully.
- **Status**: PASS.

## Broker OS module pass/fail summary

| Module | Status | Notes |
|---|---|---|
| Trades workspace | PASS | Full lifecycle |
| Risk + AI scaffolds | PASS WITH CONDITIONS | Honest scaffolding; deeper models post-lock |
| Accounts + groups | PASS | |
| Clients + KYC | PASS | Reset MFA + revoke sessions added |
| Money (4 surfaces) | PASS | CRIT audit on credits/withdrawals |
| Governance | PASS | Users, roles, audit, invoices, compliance, settings |
| Tenant feed/LP visibility | PASS | Read-only of master, mutate own bindings |
| Config (SMTP/PSP/branding) | PASS | |
| Symbols, watchlist, support, alerts | PASS | |

Broker OS is fully operational on the locked baseline.
