# Flagship Modules — Management Report

**Date:** 2026-04-25
**Audience:** Management review.
**Status convention:** `PASS` / `PASS WITH CONDITIONS` / `PARTIAL` / `FAIL` / `NOT IMPLEMENTED` / `COSMETIC ISSUE` / `DEFERRED GOVERNANCE ITEM` / `REQUIRES EXPLICIT UNFREEZE`.

The 8 flagship modules below are the first management touch-points. Each is treated first-class. End-to-end flow charts for every flagship are in [END_TO_END_FLOW_CHARTS.md](END_TO_END_FLOW_CHARTS.md). The deep appendix is in [FLAGSHIP_FLOWS_APPENDIX.md](FLAGSHIP_FLOWS_APPENDIX.md).

---

## 1. Deposit
- **Sub-modules**: client request, broker review/approval, transaction record, audit, history reflection.
- **Who uses it**: Client (initiate), Broker Finance / Admin (approve/reject), InfraOS (oversight).
- **Entry points**:
  - Client UI: [aeronex-client-terminal/src/app/transactions/page.tsx](aeronex-client-terminal/src/app/transactions/page.tsx) (list + initiate)
  - Broker UI: [aeronex-broker-terminal/src/app/money/deposits/page.tsx](aeronex-broker-terminal/src/app/money/deposits/page.tsx) and [aeronex-broker-terminal/src/app/money/deposits/[id]/page.tsx](aeronex-broker-terminal/src/app/money/deposits/[id]/page.tsx)
  - API: `GET|POST /api/money/deposits`, `GET|PATCH /api/money/deposits/[id]`
- **Backend support**: Prisma `Deposit` model; tenant-scoped read; status machine (PENDING → APPROVED/REJECTED).
- **State transitions**: PENDING → APPROVED (credits account balance) | REJECTED (no balance change).
- **Downstream reflection**: account balance, transaction history, broker dashboard, InfraOS activity feed.
- **Audit**: every status change written at WARN/CRIT.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT** — empty list shows honest empty state when no deposits.
- **Risk / gap**: none for lock; PSP integration polish is post-lock.

## 2. Withdrawal
- **Sub-modules**: client request, broker review (often two-eye), CRIT-audited approval, balance debit, history.
- **Entry points**:
  - Client UI: [aeronex-client-terminal/src/app/transactions/page.tsx](aeronex-client-terminal/src/app/transactions/page.tsx)
  - Broker UI: [aeronex-broker-terminal/src/app/money/withdrawals/page.tsx](aeronex-broker-terminal/src/app/money/withdrawals/page.tsx), `[id]`
  - API: `GET|POST /api/money/withdrawals`, `GET|PATCH /api/money/withdrawals/[id]`
- **Backend support**: Prisma `Withdrawal` model; balance check on approval; debits posted atomically.
- **Downstream reflection**: balance, transaction history, broker compliance widget, InfraOS dashboard.
- **Audit**: CRIT severity on approve/reject (reason captured).
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT**.
- **Risk / gap**: none for lock.

## 3. Trade Execution
- **Sub-modules**: order create, position open, modify, close (single + bulk), floating P&L stream.
- **Entry points**:
  - Client UI: [aeronex-client-terminal/src/app/terminal/page.tsx](aeronex-client-terminal/src/app/terminal/page.tsx) and [aeronex-client-terminal/src/app/positions/page.tsx](aeronex-client-terminal/src/app/positions/page.tsx)
  - Broker UI: [aeronex-broker-terminal/src/app/trades](aeronex-broker-terminal/src/app/trades) (open, history, orders, [id])
  - API: `GET|POST /api/trades`, `GET /api/trades/[id]`, `POST /api/trades/[id]/close`, `POST /api/trades/bulk-close`, `GET /api/trades/floating-pnl`
- **Backend support**: Prisma `Trade` model; tenant + account-scoped; market data resolved via tenant feed binding (Twelve-only in PROD).
- **Downstream reflection**: open positions widget, history, broker trades grid, P&L calculations, account equity.
- **Audit**: open/close at CRIT.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT** — quotes/OHLC degrade to 503 with diagnostic headers if tenant binding is invalid (no silent mocks).
- **Risk / gap**: none for lock; copy-trading and PAMM widgets are operational scaffolding for future scope; no claim of trading-grade execution beyond current spec.

## 4. KYC
- **Sub-modules**: client self-submit, broker review, approve/reject with reason.
- **Entry points**:
  - Client UI: [aeronex-client-terminal/src/app/settings/kyc/page.tsx](aeronex-client-terminal/src/app/settings/kyc/page.tsx)
  - Broker UI: [aeronex-broker-terminal/src/app/clients/[id]/kyc/page.tsx](aeronex-broker-terminal/src/app/clients/[id]/kyc/page.tsx)
  - API: `GET|POST /api/me/kyc`, `POST /api/clients/[id]/kyc`
- **Backend support**: Prisma `KycSubmission` and `Client.kycStatus`.
- **Downstream reflection**: client dashboard badge, broker compliance list, InfraOS tenant compliance.
- **Audit**: submit/approve/reject all CRIT.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT**.
- **Risk / gap**: none for lock.

## 5. Trader Agreement
- **Sub-modules**: master Terms text, acceptance during onboarding, persisted timestamp.
- **Entry points**:
  - Master text: [aeronex-infraos/src/app/help/constitution/page.tsx](aeronex-infraos/src/app/help/constitution/page.tsx)
  - Acceptance: [aeronex-client-terminal/src/app/register/page.tsx](aeronex-client-terminal/src/app/register/page.tsx) (acceptance recorded with `User.agreedToTermsAt`).
  - Audit: registration flow audited.
- **Backend support**: User profile holds acceptance timestamp.
- **Implementation status**: **PASS WITH CONDITIONS** — acceptance is captured at signup. Re-acceptance on Terms version change is **DEFERRED GOVERNANCE ITEM** (post-lock policy).
- **Truthfulness status**: **REAL AND CORRECT**.
- **Risk / gap**: future Terms versioning + forced re-acceptance is **REQUIRES EXPLICIT UNFREEZE** if anything beyond timestamp is needed.

## 6. Tenant Management
- **Sub-modules**: registry, create, edit, suspend/archive/reactivate, lifecycle (LIVE / SUSPENDED / RESTRICTED), maintenance, features, feed/LP bindings.
- **Entry points**:
  - InfraOS UI: [aeronex-infraos/src/app/tenants/page.tsx](aeronex-infraos/src/app/tenants/page.tsx) and `[id]/page.tsx` + sub-pages
  - API: `GET|POST /api/tenants`, `GET|PATCH /api/tenants/[id]`, `/features`, `/feed-bindings`, `/lp-bindings`
- **Backend support**: Prisma `Tenant`, `TenantFeatureFlag`, `TenantFeedBinding`, `TenantLpBinding`.
- **Downstream reflection**: every Broker/Client API filters on `tenantId`; suspend cascades through actions; binding changes drive market data routing.
- **Audit**: tenant CRUD, lifecycle changes, binding changes — all CRIT.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT**.
- **Risk / gap**: none for lock.

## 7. Feed / LP Control
- **Sub-modules**: feed provider registry, LP registry, tenant binding, retest, connection-test, twelve-only PROD enforcement.
- **Entry points**:
  - InfraOS UI: [aeronex-infraos/src/app/config/feeds](aeronex-infraos/src/app/config/feeds), [/config/lps](aeronex-infraos/src/app/config/lps), [/config/bindings](aeronex-infraos/src/app/config/bindings)
  - API: `/api/feed-providers`, `/api/lps`, `/api/tenants/[id]/feed-bindings`, `/api/tenants/[id]/lp-bindings`, retest endpoints
- **Backend support**: `FeedProvider`, `LiquidityProvider`, `TenantFeedBinding`, `TenantLpBinding`. Runtime resolver at [aeronex-api/src/lib/market-data/runtime.ts](aeronex-api/src/lib/market-data/runtime.ts).
- **Twelve-only PROD law**: enforced at env-guard, runtime resolver, control-plane PATCH, and binding POST. 5/5 negative tests pass.
- **Audit**: every binding/registry change CRIT.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT** — 503 + `X-Provider-*` headers on degraded states; never a silent fallback.
- **Risk / gap**: none for lock.

## 8. Emergency Freeze
- **Sub-modules**: smart action `emergency-freeze`, atomic suspend + freeze clients + freeze accounts + open SEV1.
- **Entry points**:
  - InfraOS UI: [aeronex-infraos/src/app/config/master-controls/page.tsx](aeronex-infraos/src/app/config/master-controls/page.tsx) and [/operations/incidents](aeronex-infraos/src/app/operations/incidents)
  - API: `POST /api/actions` with `{ action: 'emergency-freeze', tenantId, reason }`
- **Backend support**: cascades through `Tenant.status`, `Client.status`, `Account.status`; opens `Incident` row at SEV1.
- **RBAC**: realm `INFRAOS` only; reason required.
- **Audit**: CRIT severity, full payload captured.
- **Implementation status**: **PASS**.
- **Truthfulness status**: **REAL AND CORRECT** — UI shows confirm dialog; outcome surfaces in activity + audit + incidents.
- **Risk / gap**: none for lock.

---

## Flagship summary

| # | Flagship | Status | Truthfulness | Risk |
|---|---|---|---|---|
| 1 | Deposit | PASS | Real and correct | None for lock |
| 2 | Withdrawal | PASS | Real and correct | None for lock |
| 3 | Trade Execution | PASS | Real and correct | None for lock |
| 4 | KYC | PASS | Real and correct | None for lock |
| 5 | Trader Agreement | PASS WITH CONDITIONS | Real and correct | Re-acceptance on Terms-version change deferred (governance) |
| 6 | Tenant Management | PASS | Real and correct | None for lock |
| 7 | Feed / LP Control | PASS | Real and correct | None for lock |
| 8 | Emergency Freeze | PASS | Real and correct | None for lock |

All 8 flagship modules satisfy the locked baseline.
