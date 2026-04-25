# Flagship Flows — Appendix

**Date:** 2026-04-25
**Purpose:** Deeper file-level pointers per flagship for engineers and auditors. Companion to [FLAGSHIP_MODULES_MANAGEMENT_REPORT.md](FLAGSHIP_MODULES_MANAGEMENT_REPORT.md) and [END_TO_END_FLOW_CHARTS.md](END_TO_END_FLOW_CHARTS.md).

## 1. Deposit
- API write: [aeronex-api/src/app/api/money/deposits/route.ts](aeronex-api/src/app/api/money/deposits/route.ts)
- API per-id: [aeronex-api/src/app/api/money/deposits/[id]/route.ts](aeronex-api/src/app/api/money/deposits/[id]/route.ts)
- Broker queue: [aeronex-broker-terminal/src/app/money/deposits/page.tsx](aeronex-broker-terminal/src/app/money/deposits/page.tsx)
- Broker detail: [aeronex-broker-terminal/src/app/money/deposits/[id]/page.tsx](aeronex-broker-terminal/src/app/money/deposits/[id]/page.tsx)
- Client view: [aeronex-client-terminal/src/app/transactions/page.tsx](aeronex-client-terminal/src/app/transactions/page.tsx)
- Audit helper: [aeronex-api/src/lib/audit.ts](aeronex-api/src/lib/audit.ts)

## 2. Withdrawal
- API write: [aeronex-api/src/app/api/money/withdrawals/route.ts](aeronex-api/src/app/api/money/withdrawals/route.ts)
- API per-id: [aeronex-api/src/app/api/money/withdrawals/[id]/route.ts](aeronex-api/src/app/api/money/withdrawals/[id]/route.ts)
- Broker queue: [aeronex-broker-terminal/src/app/money/withdrawals/page.tsx](aeronex-broker-terminal/src/app/money/withdrawals/page.tsx)
- Broker detail: [aeronex-broker-terminal/src/app/money/withdrawals/[id]/page.tsx](aeronex-broker-terminal/src/app/money/withdrawals/[id]/page.tsx)
- Client view: [aeronex-client-terminal/src/app/transactions/page.tsx](aeronex-client-terminal/src/app/transactions/page.tsx)

## 3. Trade Execution
- API trade root: [aeronex-api/src/app/api/trades/route.ts](aeronex-api/src/app/api/trades/route.ts)
- Close: [aeronex-api/src/app/api/trades/[id]/close/route.ts](aeronex-api/src/app/api/trades/[id]/close/route.ts)
- Bulk close: [aeronex-api/src/app/api/trades/bulk-close/route.ts](aeronex-api/src/app/api/trades/bulk-close/route.ts)
- Floating P&L: [aeronex-api/src/app/api/trades/floating-pnl/route.ts](aeronex-api/src/app/api/trades/floating-pnl/route.ts)
- Client terminal: [aeronex-client-terminal/src/app/terminal/page.tsx](aeronex-client-terminal/src/app/terminal/page.tsx)
- Client positions: [aeronex-client-terminal/src/app/positions/page.tsx](aeronex-client-terminal/src/app/positions/page.tsx)
- Broker trades: [aeronex-broker-terminal/src/app/trades/page.tsx](aeronex-broker-terminal/src/app/trades/page.tsx) plus `/open`, `/history`, `/[id]`
- Market-data runtime: [aeronex-api/src/lib/market-data/runtime.ts](aeronex-api/src/lib/market-data/runtime.ts)
- Twelve-only enforcement: [aeronex-api/src/lib/runtime-mode.ts](aeronex-api/src/lib/runtime-mode.ts), [aeronex-api/src/lib/env-guard.ts](aeronex-api/src/lib/env-guard.ts)

## 4. KYC
- Self-service API: [aeronex-api/src/app/api/me/kyc/route.ts](aeronex-api/src/app/api/me/kyc/route.ts)
- Admin API: [aeronex-api/src/app/api/clients/[id]/kyc/route.ts](aeronex-api/src/app/api/clients/[id]/kyc/route.ts)
- Client UI: [aeronex-client-terminal/src/app/settings/kyc/page.tsx](aeronex-client-terminal/src/app/settings/kyc/page.tsx)
- Broker UI: [aeronex-broker-terminal/src/app/clients/[id]/kyc/page.tsx](aeronex-broker-terminal/src/app/clients/[id]/kyc/page.tsx)

## 5. Trader Agreement
- Master text: [aeronex-infraos/src/app/help/constitution/page.tsx](aeronex-infraos/src/app/help/constitution/page.tsx)
- Acceptance at signup: [aeronex-client-terminal/src/app/register/page.tsx](aeronex-client-terminal/src/app/register/page.tsx)
- Persistence: `User.agreedToTermsAt` in `aeronex-api/prisma/schema.prisma`

## 6. Tenant Management
- API list/create: [aeronex-api/src/app/api/tenants/route.ts](aeronex-api/src/app/api/tenants/route.ts)
- API detail/edit: [aeronex-api/src/app/api/tenants/[id]/route.ts](aeronex-api/src/app/api/tenants/[id]/route.ts)
- API features: [aeronex-api/src/app/api/tenants/[id]/features/route.ts](aeronex-api/src/app/api/tenants/[id]/features/route.ts)
- InfraOS UI: [aeronex-infraos/src/app/tenants/page.tsx](aeronex-infraos/src/app/tenants/page.tsx), [aeronex-infraos/src/app/tenants/[id]/page.tsx](aeronex-infraos/src/app/tenants/[id]/page.tsx)

## 7. Feed / LP Control
- Feed registry API: [aeronex-api/src/app/api/feed-providers/route.ts](aeronex-api/src/app/api/feed-providers/route.ts)
- Feed detail/PATCH: [aeronex-api/src/app/api/feed-providers/[id]/route.ts](aeronex-api/src/app/api/feed-providers/[id]/route.ts)
- Feed connection-test: [aeronex-api/src/app/api/feed-providers/[id]/connection-test/route.ts](aeronex-api/src/app/api/feed-providers/[id]/connection-test/route.ts)
- LP registry API: [aeronex-api/src/app/api/lps/route.ts](aeronex-api/src/app/api/lps/route.ts)
- LP detail/PATCH: [aeronex-api/src/app/api/lps/[id]/route.ts](aeronex-api/src/app/api/lps/[id]/route.ts)
- LP connection-test: [aeronex-api/src/app/api/lps/[id]/connection-test/route.ts](aeronex-api/src/app/api/lps/[id]/connection-test/route.ts)
- Tenant feed bindings: [aeronex-api/src/app/api/tenants/[id]/feed-bindings/route.ts](aeronex-api/src/app/api/tenants/[id]/feed-bindings/route.ts)
- Tenant LP bindings: [aeronex-api/src/app/api/tenants/[id]/lp-bindings/route.ts](aeronex-api/src/app/api/tenants/[id]/lp-bindings/route.ts)
- InfraOS UI: [aeronex-infraos/src/app/config/feeds/page.tsx](aeronex-infraos/src/app/config/feeds/page.tsx), [aeronex-infraos/src/app/config/lps/page.tsx](aeronex-infraos/src/app/config/lps/page.tsx), [aeronex-infraos/src/app/config/bindings/page.tsx](aeronex-infraos/src/app/config/bindings/page.tsx)
- Twelve-only test: [aeronex-api/scripts/twelve-only-negative-test.ts](aeronex-api/scripts/twelve-only-negative-test.ts)

## 8. Emergency Freeze
- API: [aeronex-api/src/app/api/actions/route.ts](aeronex-api/src/app/api/actions/route.ts) (action `emergency-freeze`)
- InfraOS UI: [aeronex-infraos/src/app/config/master-controls/page.tsx](aeronex-infraos/src/app/config/master-controls/page.tsx) and [aeronex-infraos/src/app/operations/incidents/page.tsx](aeronex-infraos/src/app/operations/incidents/page.tsx)

## Cross-cutting
- RBAC helper: [aeronex-api/src/lib/rbac.ts](aeronex-api/src/lib/rbac.ts) — `authorize({ realms, roles, requireTenant })`
- Audit helper: [aeronex-api/src/lib/audit.ts](aeronex-api/src/lib/audit.ts)
- Prisma schema: [aeronex-api/prisma/schema.prisma](aeronex-api/prisma/schema.prisma)
- Health probe: [aeronex-api/src/app/api/health/route.ts](aeronex-api/src/app/api/health/route.ts)
