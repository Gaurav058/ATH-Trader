# AERONEX PRE-LAUNCH AUDIT REPORT

## 1. PROJECT OVERVIEW
- Business model:
  - Broker technology platform and prop-firm style infrastructure stack (multi-tenant InfraOS + Broker Terminal + Client Terminal) based on repository docs.
  - Classification: broker tech / prop-firm infra platform, delivered as software platform (SaaS-like operation model).
- Target customer:
  - Primary: brokers operating one or more tenant environments.
  - Secondary: internal provider operations teams (InfraOS users).
  - End-user surface: retail/professional traders via Client Terminal.
- Monetization model:
  - Internal invoice and subscription-plan model exists in API.
  - Evidence: aeronex-api/src/app/api/invoices/route.ts, aeronex-api/src/app/api/plans/route.ts, Prisma models Invoice and SubscriptionPlan.
  - External processor integration for billing/payout rails: NOT FOUND in active code path (integration guide marks payment gateway as stub/not wired).
- Current claimed completion % from docs:
  - Explicit numeric overall completion percentage: NOT FOUND.
  - Non-percentage claims found:
    - Client Terminal runtime proof 49/49 pass in ATH-CLIENT-TERMINAL-STAGE-FREEZE.md.
    - Multiple components labeled Production-ready or Functional in AERONEX-LIVE-INTEGRATION-GUIDE.md.

## 2. ARCHITECTURE MAP
- Top-level folders and purpose:
  - .vscode: local editor settings.
  - aeronex-api: shared backend API, auth, RBAC, risk, data layer.
  - aeronex-broker-terminal: broker admin and manager frontend.
  - aeronex-client-terminal: client trading terminal frontend.
  - aeronex-infraos: provider control-plane frontend.
  - docs: architecture and prior audit/report artifacts.
  - scripts: bootstrap, test, validation, and audit scripts.
  - node_modules: installed dependencies.

- ASCII diagram:

  Client Terminal (4101)
        |
        v
  AeroNex API (4103)
        |
        v
  Broker Terminal (4100)
        |
        v
  InfraOS (4102)

- Services/processes from ecosystem.config.js:
  - aeronex-api
    - cwd: ./aeronex-api
    - script: node_modules/next/dist/bin/next
    - args: start -p 4103
    - port: 4103
    - env: NODE_ENV=production, PORT=4103
    - logs: ./logs/aeronex-api-error.log, ./logs/aeronex-api-out.log
  - aeronex-broker
    - cwd: ./aeronex-broker-terminal
    - script: node_modules/next/dist/bin/next
    - args: start -p 4100
    - port: 4100
    - env: NODE_ENV=production, PORT=4100
    - logs: ./logs/aeronex-broker-error.log, ./logs/aeronex-broker-out.log
  - aeronex-client
    - cwd: ./aeronex-client-terminal
    - script: node_modules/next/dist/bin/next
    - args: start -p 4101
    - port: 4101
    - env: NODE_ENV=production, PORT=4101
    - logs: ./logs/aeronex-client-error.log, ./logs/aeronex-client-out.log
  - aeronex-infraos
    - cwd: ./aeronex-infraos
    - script: node_modules/next/dist/bin/next
    - args: start -p 4102
    - port: 4102
    - env: NODE_ENV=production, PORT=4102
    - logs: ./logs/aeronex-infraos-error.log, ./logs/aeronex-infraos-out.log

- Routes/domains from Caddyfile:
  - https://localhost:443 -> reverse_proxy localhost:4100 (Broker Terminal)
  - https://localhost:4443 -> reverse_proxy localhost:4101 (Client Terminal)
  - https://localhost:4444 -> reverse_proxy localhost:4102 (InfraOS)
  - https://localhost:4445 -> reverse_proxy localhost:4103 (API)
  - Shared header policy includes HSTS, X-Frame-Options DENY, X-Content-Type-Options nosniff, X-XSS-Protection, Referrer-Policy.

## 3. TECH STACK (per service)

### aeronex-api
- Framework + version:
  - next 15.0.3
  - react 19.0.0
- Language:
  - TypeScript
- Key dependencies:
  - Database: @prisma/client 5.22.0 + Prisma ORM (PostgreSQL datasource in schema)
  - Auth: next-auth 5.0.0-beta.25 + @auth/prisma-adapter 2.7.4 + bcryptjs 2.4.3
  - Validation: zod 3.23.8
  - Websocket: NOT FOUND
  - SSE streaming: native text/event-stream route handlers (no ws package)
  - Queue: NOT FOUND
  - Payment gateway SDK: NOT FOUND
  - KYC external SDK: NOT FOUND (kyc-provider abstraction exists)
- Dependency counts:
  - dependencies: 8
  - devDependencies: 8
- Deprecated or security-flagged packages:
  - npm audit --omit=dev: critical=1, moderate=1, total=2
  - npm outdated: 15 packages
  - next 15.0.3 flagged in lock/deprecation advisory in other services; API lock shows no deprecated entries count.

### aeronex-client-terminal
- Framework + version:
  - next 15.0.3
  - react 19.0.0
- Language:
  - TypeScript
- Key dependencies:
  - UI: lucide-react, clsx, tailwind-merge
  - Auth/session handling: custom API client + NextAuth session via backend routes
  - Database direct client: NOT FOUND
  - Websocket library: NOT FOUND
  - Queue: NOT FOUND
  - Payment SDK: NOT FOUND
  - KYC SDK: NOT FOUND
- Dependency counts:
  - dependencies: 6
  - devDependencies: 9
- Deprecated or security-flagged packages:
  - npm audit --omit=dev: critical=1, total=1
  - npm outdated: 10 packages
  - package-lock deprecated entries: 1 (next 15.0.3 advisory)

### aeronex-broker-terminal
- Framework + version:
  - next 15.0.3
  - react 19.0.0
- Language:
  - TypeScript
- Key dependencies:
  - UI: lucide-react, clsx, tailwind-merge
  - Auth/session handling: custom API client + NextAuth session via backend routes
  - Database direct client: NOT FOUND
  - Websocket library: NOT FOUND
  - Queue: NOT FOUND
  - Payment SDK: NOT FOUND
  - KYC SDK: NOT FOUND
- Dependency counts:
  - dependencies: 6
  - devDependencies: 9
- Deprecated or security-flagged packages:
  - npm audit --omit=dev: critical=1, total=1
  - npm outdated: 10 packages
  - package-lock deprecated entries: 1 (next 15.0.3 advisory)

### aeronex-infraos
- Framework + version:
  - next 15.0.3
  - react 19.0.0
- Language:
  - TypeScript
- Key dependencies:
  - UI: lucide-react, clsx, tailwind-merge
  - Auth/session handling: custom API client + NextAuth session via backend routes
  - Database direct client: NOT FOUND
  - Websocket library: NOT FOUND
  - Queue: NOT FOUND
  - Payment SDK: NOT FOUND
  - KYC SDK: NOT FOUND
- Dependency counts:
  - dependencies: 6
  - devDependencies: 9
- Deprecated or security-flagged packages:
  - npm audit --omit=dev: critical=1, total=1
  - npm outdated: 14 packages
  - package-lock deprecated entries: 1 (next 15.0.3 advisory)

## 4. BACKEND API DEEP DIVE (aeronex-api)
- Folder structure (tree -L 3 equivalent):

.
├── logs
├── prisma
│   ├── migrations
│   ├── schema.prisma
│   └── seed.ts
├── scripts
│   ├── db-backup.ts
│   ├── db-restore.ts
│   └── sentry-setup.sh
├── src
│   ├── app
│   │   ├── api
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── lib
│   ├── types
│   ├── instrumentation.ts
│   └── middleware.ts
├── uploads
├── .env
├── .env.example
├── docker-compose.yml
├── package.json
└── README.md

- ALL API route files with methods and paths:
  - /api/account-groups GET,POST
  - /api/account-groups/[id] GET,PATCH,DELETE
  - /api/accounts GET,POST,DELETE
  - /api/accounts/[id] GET,PATCH
  - /api/actions POST
  - /api/admin/cleanup POST
  - /api/ai/anomalies GET
  - /api/ai/intent POST
  - /api/audit GET
  - /api/audit/[id] GET
  - /api/auth/[...nextauth] GET,POST (re-exported from lib/auth-handlers)
  - /api/auth/register POST
  - /api/clients GET
  - /api/clients/bulk-status POST
  - /api/clients/[id] GET,PATCH
  - /api/clients/[id]/kyc GET,POST,PATCH
  - /api/clients/[id]/reset-password POST
  - /api/config/branding GET,POST
  - /api/config/email-templates GET,POST,PATCH
  - /api/config/psp GET,POST,PATCH
  - /api/config/smtp GET,POST,PATCH
  - /api/config/system GET,POST,DELETE
  - /api/csrf-token GET
  - /api/dashboard GET
  - /api/features GET,POST
  - /api/feed-providers GET
  - /api/feed-providers/[id] GET,PATCH
  - /api/health GET
  - /api/incidents GET
  - /api/incidents/[id] GET,PATCH
  - /api/incidents/stream GET
  - /api/invoices GET,POST
  - /api/invoices/[id] GET,PATCH
  - /api/login-events GET
  - /api/lps GET,POST
  - /api/lps/[id] GET,PATCH,DELETE
  - /api/me GET,PATCH
  - /api/me/2fa GET,POST
  - /api/me/2fa/verify-step-up POST
  - /api/me/change-password POST
  - /api/me/features GET
  - /api/me/kyc GET,POST
  - /api/me/login-events GET
  - /api/me/sessions GET
  - /api/me/sessions/[id] DELETE
  - /api/me/totp GET,POST,DELETE
  - /api/money/credits GET,POST
  - /api/money/deposits GET,POST
  - /api/money/deposits/[id] GET,PATCH
  - /api/money/transfers GET,POST
  - /api/money/transfers/[id] GET,PATCH
  - /api/money/withdrawals GET,POST
  - /api/money/withdrawals/[id] GET,PATCH
  - /api/notices GET,POST
  - /api/notices/[id] GET
  - /api/ohlc GET
  - /api/plans GET,POST
  - /api/quotes GET
  - /api/quotes/stream GET
  - /api/risk/policy GET,PATCH
  - /api/risk/recompute POST
  - /api/search GET
  - /api/services GET
  - /api/symbols GET,POST,PATCH
  - /api/symbols/[code] GET,PATCH
  - /api/tenants GET,POST
  - /api/tenants/[id] GET,PATCH
  - /api/tenants/[id]/features GET,PATCH
  - /api/tenants/[id]/feed-bindings GET,POST
  - /api/tenants/[id]/feed-bindings/[providerId] DELETE
  - /api/tenants/[id]/lp-bindings GET,POST
  - /api/tenants/[id]/lp-bindings/[lpId] PATCH,DELETE
  - /api/tickets GET,POST
  - /api/tickets/[id] GET,PATCH
  - /api/trades GET,POST
  - /api/trades/[id] GET,PATCH
  - /api/trades/[id]/close POST
  - /api/trades/bulk-close POST
  - /api/trades/floating-pnl GET
  - /api/transactions GET
  - /api/transactions/[id] GET
  - /api/uploads POST
  - /api/users GET,POST
  - /api/users/[id] GET,PATCH
  - /api/watchlist GET,POST
  - /api/watchlist/[symbol] DELETE

- Authentication mechanism:
  - Library: next-auth credentials provider with JWT sessions.
  - Config: aeronex-api/src/lib/auth.ts.
  - Route binding: aeronex-api/src/app/api/auth/[...nextauth]/route.ts -> lib/auth-handlers.
  - Password hash check: bcryptjs compare in auth.ts.
  - Realm and tenant scoping: aeronex-api/src/lib/rbac.ts authorize helper.
  - 2FA TOTP enforcement: auth.ts + lib/totp.ts + /api/me/2fa and verify-step-up routes.

- Database:
  - ORM: Prisma.
  - Connection method: datasource db provider=postgresql url=env(DATABASE_URL) in schema.prisma; singleton client in src/lib/prisma.ts.
  - Models/tables (35):
    - User, Session, Tenant, Client, KycSubmission, Account, AccountGroup, Trade, Invoice, SupportTicket, Notice, FeedProvider, TenantFeedBinding, LiquidityProvider, TenantLPBinding, SymbolMaster, AuditEntry, SecurityEvent, Incident, Deposit, Withdrawal, InternalTransfer, Transaction, Quote, Watchlist, WatchlistSymbol, Feature, TenantFeature, LoginEvent, TenantBranding, SmtpConfig, SubscriptionPlan, PspConfig, SystemConfig, EmailTemplate.

- WebSocket implementation:
  - Dedicated websocket library: NOT FOUND.
  - Real-time transport implemented via SSE (text/event-stream) in:
    - aeronex-api/src/app/api/quotes/stream/route.ts
    - aeronex-api/src/app/api/incidents/stream/route.ts

- Rate limiting:
  - Present in middleware with in-memory sliding window rules for auth/register/password reset/admin cleanup/global.
  - Files:
    - aeronex-api/src/middleware.ts
    - aeronex-api/src/lib/rate-limit.ts (additional route-level limiter utility)

- Input validation:
  - Library: zod.
  - Coverage: present on many mutation routes (POST/PATCH), not universal on every route.
  - Conclusion: partial-to-strong coverage on mutating handlers; full route-level universal schema enforcement: NOT FOUND.

- Error handling:
  - Centralized json helper functions and authorize guard responses in src/lib/rbac.ts.
  - Per-route try/catch appears selectively.
  - Global error middleware framework: NOT FOUND.

- Logging:
  - Structured audit logging via prisma AuditEntry model and src/lib/audit.ts.
  - Runtime logs written by PM2 to log files configured in ecosystem.config.js.
  - Dedicated logging framework (winston/pino): NOT FOUND.

- Environment variables expected (from .env.example):
  - DATABASE_URL
  - AUTH_SECRET
  - AUTH_TRUST_HOST
  - DISABLE_2FA_FOR_LOCAL_TESTING
  - ALLOWED_ORIGIN
  - Note: middleware reads ALLOWED_ORIGINS (plural). Potential configuration mismatch.

## 5. TRADING ENGINE
- Order placement flow (files and sequence):
  - Entry API: aeronex-api/src/app/api/trades/route.ts POST.
  - Sequence:
    - authorize realm BROKER or CLIENT with tenant scope.
    - validate body using zod.
    - verify account ownership/status and client-account ownership when CLIENT realm.
    - determine order type MARKET/LIMIT/STOP.
    - for MARKET, resolve open price from request or live quote via marketPriceFor in pricing.ts.
    - create Trade row (OPEN for MARKET, PENDING for LIMIT/STOP).
    - write audit entry.

- Order matching/execution:
  - Real LP/FIX matching engine: NOT FOUND.
  - Current behavior: internal order persistence and status transitions in DB; no external execution bridge in live path.
  - LP bindings exist as configuration metadata models and endpoints, not matching engine execution path.

- Market data source:
  - Source is Quote table with synthetic jitter in:
    - aeronex-api/src/app/api/quotes/route.ts
    - aeronex-api/src/app/api/quotes/stream/route.ts
  - Historical OHLC also synthetic deterministic generation in aeronex-api/src/app/api/ohlc/route.ts.
  - External market data provider integration in code path: NOT FOUND.

- Supported instruments:
  - From schema enum SymbolGroup: FX, METALS, INDICES, CRYPTO, COMMODITIES, EQUITY.

- Position management:
  - Open/close/modify in:
    - aeronex-api/src/app/api/trades/route.ts
    - aeronex-api/src/app/api/trades/[id]/route.ts
    - aeronex-api/src/app/api/trades/[id]/close/route.ts
    - aeronex-api/src/app/api/trades/bulk-close/route.ts

- P&L calculation:
  - Core logic in aeronex-api/src/lib/pricing.ts.
  - Floating PnL endpoint: /api/trades/floating-pnl.
  - Realized PnL booked as TRADE_PNL transaction on close in trades/[id]/close route.
  - Real-time method: on-demand computation per request and UI polling/SSE-driven refresh, not continuous matching daemon.

## 6. RISK ENGINE (CRITICAL FOR PROP FIRM MODEL)
- Daily drawdown enforcement:
  - NOT FOUND.
- Max drawdown enforcement:
  - NOT FOUND.
- Trailing drawdown:
  - NOT FOUND.
- Consistency rules:
  - NOT FOUND.
- Profit target tracking:
  - NOT FOUND.
- Challenge phase logic (Phase 1 / Phase 2 / Funded):
  - NOT FOUND.
- Breach detection and auto-liquidation:
  - Present.
  - Files:
    - aeronex-api/src/lib/margin.ts
    - aeronex-api/src/app/api/risk/recompute/route.ts
    - aeronex-api/src/app/api/risk/policy/route.ts
  - Logic summary:
    - recomputes equity, used margin, margin level.
    - compares against tenant marginCallLevel and stopOutLevel.
    - can auto-liquidate worst losing trade if autoLiquidate true.
    - can auto-freeze account when autoFreezeOnBreach true.
- Payout eligibility checks:
  - NOT FOUND.

## 7. CLIENT TERMINAL
- Main pages/routes:
  - Core route samples:
    - /terminal
    - /positions, /positions/[id]
    - /orders, /orders/[id]
    - /market, /market/[symbol]
    - /funds/deposit, /funds/withdraw, /funds/transfer, /funds/history
    - /accounts/performance, /accounts/[id], /accounts/notices/[id]
    - /settings/profile, /settings/security, /settings/kyc, /settings/preferences
    - /support/help, /support/messages, /support/tickets/[id]

- Chart library used:
  - Custom in-house chart component.
  - File: aeronex-client-terminal/src/components/chart/candlestick-chart.tsx.
  - Third-party charting SDK dependency (TradingView/LightweightCharts/Highcharts): NOT FOUND.

- Order ticket component path:
  - aeronex-client-terminal/src/components/dialogs/order-ticket-dialog.tsx
  - Additional trade ticket panel: aeronex-client-terminal/src/components/workspace/trade-ticket.tsx

- State management:
  - React Context based shell state.
  - File: aeronex-client-terminal/src/components/shell/shell-context.tsx
  - Redux/Zustand: NOT FOUND.

- Real-time connection to API:
  - SSE hook: aeronex-client-terminal/src/lib/use-sse.ts
  - API transport: aeronex-client-terminal/src/lib/api-client.ts
  - Chart panel SSE usage: aeronex-client-terminal/src/components/workspace/chart-panel.tsx

## 8. BROKER TERMINAL
- Main pages/routes:
  - Representative routes:
    - /clients, /clients/[id]
    - /accounts, /accounts/[id]
    - /trades/open, /trades/orders, /trades/history, /trades/[id]
    - /money/deposits, /money/withdrawals, /money/transfers, /money/credits
    - /risk/policy, /risk/exposure, /risk/symbols, /risk/anomalies, /risk/log/[id]
    - /governance/users, /governance/roles, /governance/compliance, /governance/audit

- Key admin functions:
  - User management: governance users routes + /api/users endpoints.
  - Risk settings: /risk/policy UI + /api/risk/policy PATCH.
  - Payout and money operations: money approval workflows in /api/money/* and broker money pages.
  - Reporting/audit: /governance/audit, /activity, /risk/log with API audit endpoints.

- Multi-tenant support:
  - Yes.
  - Evidence:
    - RBAC authorize requires tenant scope and broker realm restrictions in aeronex-api/src/lib/rbac.ts.
    - Broker routes filter by ctx.tenantId across many handlers.

## 9. SECURITY POSTURE
- HTTPS enforcement:
  - Caddyfile fronts all services with https://localhost endpoints and security headers.
  - HSTS enabled in Caddy response header blocks.

- CORS configuration:
  - API middleware has allowlist CORS handling in aeronex-api/src/middleware.ts.
  - Reads ALLOWED_ORIGINS environment variable.
  - .env.example uses ALLOWED_ORIGIN (singular), creating probable misconfiguration risk.

- Secrets management:
  - Environment-variable based approach present (.env, .env.example).
  - Vault/KMS integration: NOT FOUND.
  - Hardcoded real secret values found in repository-local .env files (see below).

- Password hashing:
  - bcryptjs used in auth and registration/reset flows.
  - Files:
    - aeronex-api/src/lib/auth.ts
    - aeronex-api/src/app/api/auth/register/route.ts
    - aeronex-api/src/app/api/clients/[id]/reset-password/route.ts

- 2FA support:
  - Yes, TOTP enrollment/verify/disable + step-up token flow.
  - Files:
    - aeronex-api/src/lib/totp.ts
    - aeronex-api/src/app/api/me/2fa/route.ts
    - aeronex-api/src/app/api/me/2fa/verify-step-up/route.ts

- SQL injection protection:
  - Primary data access via Prisma ORM query builders and typed filters.
  - Raw SQL usage limited to health SELECT 1 check and backup/restore scripts.

- XSS/CSRF protection:
  - Security headers set in middleware.
  - CSRF header requirement for state-changing requests in middleware with csrf-token flow.
  - XSS sanitization framework for rich user content: NOT FOUND.

- Hardcoded credentials found (redacted values):
  - aeronex-api/.env:2 (DATABASE_URL with embedded credentials)
  - aeronex-api/.env:3 (AUTH_SECRET)
  - aeronex-api/.env:4 (NEXTAUTH_SECRET)
  - aeronex-broker-terminal/.env:2 (AUTH_SECRET)
  - aeronex-api/prisma/seed.ts:11 (hardcoded TOTP seed constant)

## 10. DATABASE
- Which DB:
  - PostgreSQL (Prisma datasource provider=postgresql)

- Migration tool:
  - Prisma Migrate.
  - Evidence: aeronex-api/prisma/migrations/* and scripts in package.json.

- Number of tables/collections:
  - Prisma models: 35
  - Enums: 34

- Key tables presence:
  - users: PRESENT (User)
  - accounts: PRESENT (Account)
  - orders: NOT FOUND (order concept represented through Trade with status PENDING)
  - trades: PRESENT (Trade)
  - balances: NOT FOUND (balance fields embedded in Account, ledger in Transaction)
  - challenges: NOT FOUND

- Backup strategy:
  - Documented and scripted backup/restore exists.
  - Files:
    - aeronex-api/scripts/db-backup.ts
    - aeronex-api/scripts/db-restore.ts
  - Strategy type: manual CLI script workflow using pg_dump/pg_restore and DATABASE_URL.

## 11. PAYMENTS & BILLING
- Monthly license billing implementation:
  - Internal invoice-cycle implementation exists.
  - Files:
    - aeronex-api/src/app/api/invoices/route.ts
    - aeronex-api/src/app/api/plans/route.ts
    - Prisma models Invoice, SubscriptionPlan
  - External payment processor integration (Stripe/Paddle/live PSP execution): NOT FOUND in active backend flow.

- Subscription management:
  - Present at plan level and invoicing level.
  - Files:
    - aeronex-api/src/app/api/plans/route.ts
    - aeronex-api/src/app/api/invoices/route.ts
    - aeronex-api/prisma/schema.prisma (SubscriptionPlan, Invoice)

- Payout to prop traders:
  - Operationally represented by withdrawal workflow and broker approval states.
  - Files:
    - aeronex-api/src/app/api/money/withdrawals/route.ts
    - aeronex-api/src/app/api/money/withdrawals/[id]/route.ts
  - External payout rail integration (banking/PSP settlement API): NOT FOUND.

## 12. DEPLOYMENT & OPS
- Deployment target:
  - Explicit cloud target (AWS/VPS/Vercel/etc.): NOT FOUND.
  - Local/proxy orchestration present via PM2 + Caddy + docker compose for Postgres.

- PM2 ecosystem summary:
  - 4 production Next.js start processes defined in ecosystem.config.js:
    - API 4103
    - Broker 4100
    - Client 4101
    - InfraOS 4102

- CI/CD present:
  - .github/workflows: NOT FOUND.

- Monitoring:
  - Sentry setup script exists: aeronex-api/scripts/sentry-setup.sh
  - Instrumentation files exist in API and frontend services.
  - Full integrated monitoring stack (Datadog/NewRelic/OpenTelemetry pipeline): NOT FOUND.

- Uptime/health check endpoints:
  - API health endpoint present: /api/health (aeronex-api/src/app/api/health/route.ts)
  - Frontend app-level health endpoints: NOT FOUND.

## 13. VALIDATION STATUS
- FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md:
  - Marked complete for static and structural checks, build/type/lint pass context, and UI/runtime behavior validation items.
  - States extensive validation of chrome/layout/toolbar/AI/theme behaviors.
  - Reports pass-oriented completion language for client terminal scope.

- ATH-CLIENT-TERMINAL-STAGE-FREEZE.md:
  - Explicit status FROZEN for client terminal stage.
  - Runtime proof: 49/49 pass recorded.
  - Contains anti-drift rules and allowed post-freeze changes.
  - Pending items explicitly documented (partial close lifecycle, LIMIT/STOP lifecycle hardening, KYC gating before trading, session expiry UX, production build validation).

- AERONEX-LIVE-INTEGRATION-GUIDE.md:
  - Core architecture components marked production-ready/functionally ready.
  - Explicitly marks major external dependencies still pending or stub:
    - Payment processing: stub only
    - KYC external verification: stub only
    - Email/SMS notifications: not wired
    - Real market data feed integration: phase-critical pending integration

- Overall status summary:
  - Complete:
    - Client terminal freeze package and runtime proof artifacts.
    - Core API framework, RBAC, auth, internal ledger, synthetic quotes/ohlc, SSE transport.
  - Pending:
    - External market data feed, production-grade payment rails, external KYC provider wiring, notification delivery integration.
    - Prop-firm specific challenge/drawdown rule set beyond margin stop-out policy.
  - Blocked:
    - Launch-grade realism is blocked by missing external integrations and unresolved security/dependency issues listed below.

## 14. KNOWN GAPS / TODOS
- Grep count per service for TODO/FIXME/HACK/XXX/BUG (source scan):
  - aeronex-api: 2
  - aeronex-client-terminal: 1
  - aeronex-broker-terminal: 1
  - aeronex-infraos: 3

- Top critical findings (max available from scan; total found in service source: 7):
  - aeronex-api/src/app/api/accounts/route.ts:67
  - aeronex-api/src/lib/auth.ts:84
  - aeronex-broker-terminal/src/app/clients/page.tsx:40
  - aeronex-client-terminal/src/app/agreement/page.tsx:59
  - aeronex-infraos/src/app/help/contact/page.tsx:8
  - aeronex-infraos/src/app/help/contact/page.tsx:17
  - aeronex-infraos/src/components/shell/command-menu.tsx:307

- Remaining top-20 entries:
  - NOT FOUND (only 7 service-source matches returned).

## 15. DEPENDENCY HEALTH
- npm outdated summary:
  - aeronex-api: 15 outdated
  - aeronex-client-terminal: 10 outdated
  - aeronex-broker-terminal: 10 outdated
  - aeronex-infraos: 14 outdated

- npm audit --production equivalent (npm audit --omit=dev):
  - aeronex-api: critical=1, high=0, moderate=1, low=0, total=2
  - aeronex-client-terminal: critical=1, high=0, moderate=0, low=0, total=1
  - aeronex-broker-terminal: critical=1, high=0, moderate=0, low=0, total=1
  - aeronex-infraos: critical=1, high=0, moderate=0, low=0, total=1

- Deprecated packages in package-lock:
  - aeronex-api/package-lock.json: 0 deprecated entries
  - aeronex-client-terminal/package-lock.json: 1 deprecated entry
  - aeronex-broker-terminal/package-lock.json: 1 deprecated entry
  - aeronex-infraos/package-lock.json: 1 deprecated entry

- Deprecated package flagged:
  - next 15.0.3 deprecation advisory in client, broker, infra lock files referencing known security vulnerability advisory.

## 16. LAUNCH BLOCKERS (AUDITOR OPINION)
- CRITICAL blockers (must fix before any launch):
  - Real secrets committed in tracked .env files (aeronex-api/.env and aeronex-broker-terminal/.env).
  - External market data feed is not integrated; quotes and OHLC are synthetic.
  - Payment gateway and payout rail integrations are not live; financial flows are internal ledger states only.
  - KYC external verification provider not wired; current flow is internal workflow only.
  - Known critical vulnerabilities from npm audit across all services.
  - Next 15.0.3 flagged as deprecated/security-vulnerable in lockfiles.

- HIGH priority (fix within first week):
  - CORS env mismatch risk: .env.example uses ALLOWED_ORIGIN but middleware reads ALLOWED_ORIGINS.
  - No CI/CD workflows detected; release quality gates are manual.
  - No centralized production logging stack (winston/pino/observability backend) despite audit tables.
  - Risk engine lacks classic prop-firm controls (daily/max/trailing drawdown, phase progression, profit target).

- MEDIUM (first month):
  - No explicit deployment target blueprint in repo (cloud topology, IaC, secret manager pipeline).
  - Frontend health probes beyond API /api/health are absent.
  - Some placeholder/help text and TODO/BUG markers remain in service source.

- NICE TO HAVE:
  - Introduce dedicated event bus/queue for settlement and risk jobs.
  - Add websocket-based market feed transport if required for latency-sensitive UI.
  - Expand structured runbooks and SLO/SLA dashboards.

## 17. FILES FOR EXTERNAL REVIEW
- Top 15 files to read first:
  - aeronex-api/prisma/schema.prisma
  - aeronex-api/src/lib/auth.ts
  - aeronex-api/src/lib/rbac.ts
  - aeronex-api/src/middleware.ts
  - aeronex-api/src/lib/margin.ts
  - aeronex-api/src/lib/pricing.ts
  - aeronex-api/src/app/api/trades/route.ts
  - aeronex-api/src/app/api/trades/[id]/close/route.ts
  - aeronex-api/src/app/api/risk/policy/route.ts
  - aeronex-api/src/app/api/risk/recompute/route.ts
  - aeronex-api/src/app/api/quotes/route.ts
  - aeronex-api/src/app/api/quotes/stream/route.ts
  - aeronex-client-terminal/src/components/workspace/chart-panel.tsx
  - aeronex-client-terminal/src/components/shell/shell-context.tsx
  - ecosystem.config.js

---

## APPENDIX: RAW FILE TREE
Output of tree -L 4 -I node_modules|.next|.git|dist|build equivalent scan:

.
├── .vscode
│   ├── extensions.json
│   └── settings.json
├── aeronex-api
│   ├── logs
│   │   ├── aeronex-api-error.log
│   │   └── aeronex-api-out.log
│   ├── prisma
│   │   ├── migrations
│   │   │   ├── 20260415214945_init
│   │   │   │   └── migration.sql
│   │   │   ├── 20260419000000_add_must_change_password
│   │   │   │   └── migration.sql
│   │   │   ├── 20260419020000_add_platform_config_models
│   │   │   │   └── migration.sql
│   │   │   ├── 20260419030000_add_terms_accepted_at
│   │   │   │   └── migration.sql
│   │   │   ├── 20260420000000_add_close_price_to_trade
│   │   │   │   └── migration.sql
│   │   │   └── migration_lock.toml
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── scripts
│   │   ├── db-backup.ts
│   │   ├── db-restore.ts
│   │   └── sentry-setup.sh
│   ├── src
│   │   ├── app
│   │   │   ├── api
│   │   │   │   ├── account-groups
│   │   │   │   ├── accounts
│   │   │   │   ├── actions
│   │   │   │   ├── admin
│   │   │   │   ├── ai
│   │   │   │   ├── audit
│   │   │   │   ├── auth
│   │   │   │   ├── clients
│   │   │   │   ├── config
│   │   │   │   ├── csrf-token
│   │   │   │   ├── dashboard
│   │   │   │   ├── features
│   │   │   │   ├── feed-providers
│   │   │   │   ├── health
│   │   │   │   ├── incidents
│   │   │   │   ├── invoices
│   │   │   │   ├── login-events
│   │   │   │   ├── lps
│   │   │   │   ├── me
│   │   │   │   ├── money
│   │   │   │   ├── notices
│   │   │   │   ├── ohlc
│   │   │   │   ├── plans
│   │   │   │   ├── quotes
│   │   │   │   ├── risk
│   │   │   │   ├── search
│   │   │   │   ├── services
│   │   │   │   ├── symbols
│   │   │   │   ├── tenants
│   │   │   │   ├── tickets
│   │   │   │   ├── trades
│   │   │   │   ├── transactions
│   │   │   │   ├── uploads
│   │   │   │   ├── users
│   │   │   │   └── watchlist
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── lib
│   │   │   ├── aml-monitor.ts
│   │   │   ├── audit.ts
│   │   │   ├── auth.ts
│   │   │   ├── auth-handlers.ts
│   │   │   ├── csrf.ts
│   │   │   ├── env-guard.ts
│   │   │   ├── error-reporting.ts
│   │   │   ├── features.ts
│   │   │   ├── kyc-provider.ts
│   │   │   ├── login-audit.ts
│   │   │   ├── margin.ts
│   │   │   ├── money.ts
│   │   │   ├── pricing.ts
│   │   │   ├── prisma.ts
│   │   │   ├── rate-limit.ts
│   │   │   ├── rbac.ts
│   │   │   ├── retention-policy.ts
│   │   │   ├── step-up.ts
│   │   │   └── totp.ts
│   │   ├── types
│   │   ├── instrumentation.ts
│   │   └── middleware.ts
│   ├── uploads
│   │   └── BRK-1001
│   │       └── 23da84ed-7bda-4949-b760-fa59864cbc3c.png
│   ├── .env
│   ├── .env.example
│   ├── .gitignore
│   ├── ath_check.sql
│   ├── docker-compose.yml
│   ├── next.config.ts
│   ├── next-env.d.ts
│   ├── package.json
│   ├── package-lock.json
│   ├── README.md
│   ├── tsconfig.json
│   └── tsconfig.tsbuildinfo
├── aeronex-broker-terminal
│   ├── logs
│   │   ├── aeronex-broker-error.log
│   │   └── aeronex-broker-out.log
│   ├── public
│   │   └── aeronex-logo.svg
│   ├── src
│   │   ├── app
│   │   │   ├── account-groups
│   │   │   │   └── page.tsx
│   │   │   ├── accounts
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── activity
│   │   │   │   └── page.tsx
│   │   │   ├── ai-console
│   │   │   │   └── page.tsx
│   │   │   ├── alerts
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── change-password
│   │   │   │   └── page.tsx
│   │   │   ├── clients
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── governance
│   │   │   │   ├── audit
│   │   │   │   ├── compliance
│   │   │   │   ├── features
│   │   │   │   ├── invoices
│   │   │   │   ├── my-security
│   │   │   │   ├── notices
│   │   │   │   ├── roles
│   │   │   │   ├── server
│   │   │   │   ├── settings
│   │   │   │   ├── smtp
│   │   │   │   └── users
│   │   │   ├── integrations
│   │   │   │   └── psp
│   │   │   ├── login
│   │   │   │   └── page.tsx
│   │   │   ├── money
│   │   │   │   ├── credits
│   │   │   │   ├── deposits
│   │   │   │   ├── transfers
│   │   │   │   └── withdrawals
│   │   │   ├── reports
│   │   │   │   └── page.tsx
│   │   │   ├── risk
│   │   │   │   ├── ai-risk
│   │   │   │   ├── alerts
│   │   │   │   ├── anomalies
│   │   │   │   ├── exposure
│   │   │   │   ├── log
│   │   │   │   ├── lp-bridge
│   │   │   │   ├── margin
│   │   │   │   ├── policy
│   │   │   │   ├── symbols
│   │   │   │   └── page.tsx
│   │   │   ├── support
│   │   │   │   └── page.tsx
│   │   │   ├── trades
│   │   │   │   ├── [id]
│   │   │   │   ├── actions
│   │   │   │   ├── copy
│   │   │   │   ├── history
│   │   │   │   ├── open
│   │   │   │   ├── orders
│   │   │   │   ├── pamm
│   │   │   │   └── page.tsx
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components
│   │   │   ├── auth
│   │   │   │   └── realm-guard.tsx
│   │   │   ├── data
│   │   │   │   ├── data-grid.tsx
│   │   │   │   └── summary-card.tsx
│   │   │   ├── dialogs
│   │   │   │   ├── assign-ticket-dialog.tsx
│   │   │   │   ├── bulk-close-dialog.tsx
│   │   │   │   ├── bulk-status-dialog.tsx
│   │   │   │   ├── change-leverage-dialog.tsx
│   │   │   │   ├── close-trade-dialog.tsx
│   │   │   │   ├── freeze-client-dialog.tsx
│   │   │   │   ├── modify-sltp-dialog.tsx
│   │   │   │   ├── new-ticket-dialog.tsx
│   │   │   │   └── order-ticket-dialog.tsx
│   │   │   ├── money
│   │   │   │   └── approval-queue.tsx
│   │   │   ├── shell
│   │   │   │   ├── command-menu.tsx
│   │   │   │   ├── command-palette.tsx
│   │   │   │   ├── page-header.tsx
│   │   │   │   ├── right-drawer.tsx
│   │   │   │   ├── shell-context.tsx
│   │   │   │   ├── shell-frame.tsx
│   │   │   │   ├── sidebar.tsx
│   │   │   │   └── utility-header.tsx
│   │   │   ├── ui
│   │   │   │   ├── badge.tsx
│   │   │   │   ├── button.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   └── modal.tsx
│   │   │   └── theme-provider.tsx
│   │   ├── lib
│   │   │   ├── account-options.ts
│   │   │   ├── adapters.ts
│   │   │   ├── api-client.ts
│   │   │   ├── api-types.ts
│   │   │   ├── cn.ts
│   │   │   ├── features.tsx
│   │   │   ├── mock-data.ts
│   │   │   ├── nav.ts
│   │   │   ├── session.tsx
│   │   │   └── use-api.ts
│   │   ├── types
│   │   │   └── index.ts
│   │   └── middleware.ts
│   ├── .env
│   ├── .env.local.example
│   ├── .eslintrc.json
│   ├── .gitignore
│   ├── next.config.ts
│   ├── next-env.d.ts
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.mjs
│   ├── README.md
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── tsconfig.tsbuildinfo
├── aeronex-client-terminal
│   ├── logs
│   │   ├── aeronex-client-error.log
│   │   └── aeronex-client-out.log
│   ├── public
│   │   └── aeronex-logo.svg
│   ├── src
│   │   ├── app
│   │   │   ├── accounts
│   │   │   │   ├── [id]
│   │   │   │   ├── leverage
│   │   │   │   ├── notices
│   │   │   │   ├── performance
│   │   │   │   └── page.tsx
│   │   │   ├── agreement
│   │   │   │   └── page.tsx
│   │   │   ├── ai-help
│   │   │   │   └── page.tsx
│   │   │   ├── change-password
│   │   │   │   └── page.tsx
│   │   │   ├── copy
│   │   │   │   └── page.tsx
│   │   │   ├── funds
│   │   │   │   ├── deposit
│   │   │   │   ├── history
│   │   │   │   ├── reports
│   │   │   │   ├── transfer
│   │   │   │   └── withdraw
│   │   │   ├── history
│   │   │   │   └── page.tsx
│   │   │   ├── login
│   │   │   │   └── page.tsx
│   │   │   ├── market
│   │   │   │   ├── [symbol]
│   │   │   │   └── page.tsx
│   │   │   ├── orders
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── pamm
│   │   │   │   └── page.tsx
│   │   │   ├── positions
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── register
│   │   │   │   └── page.tsx
│   │   │   ├── settings
│   │   │   │   ├── api-keys
│   │   │   │   ├── kyc
│   │   │   │   ├── notifications
│   │   │   │   ├── preferences
│   │   │   │   ├── profile
│   │   │   │   ├── security
│   │   │   │   └── page.tsx
│   │   │   ├── support
│   │   │   │   ├── help
│   │   │   │   ├── messages
│   │   │   │   ├── tickets
│   │   │   │   └── page.tsx
│   │   │   ├── terminal
│   │   │   │   └── page.tsx
│   │   │   ├── transactions
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components
│   │   │   ├── auth
│   │   │   │   └── realm-guard.tsx
│   │   │   ├── chart
│   │   │   │   └── candlestick-chart.tsx
│   │   │   ├── data
│   │   │   │   └── data-grid.tsx
│   │   │   ├── dialogs
│   │   │   │   ├── close-trade-dialog.tsx
│   │   │   │   ├── modify-sltp-dialog.tsx
│   │   │   │   ├── new-ticket-dialog.tsx
│   │   │   │   └── order-ticket-dialog.tsx
│   │   │   ├── shell
│   │   │   │   ├── ai-help-drawer.tsx
│   │   │   │   ├── command-palette.tsx
│   │   │   │   ├── page-header.tsx
│   │   │   │   ├── shell-context.tsx
│   │   │   │   ├── shell-frame.tsx
│   │   │   │   ├── sidebar.tsx
│   │   │   │   └── utility-header.tsx
│   │   │   ├── ui
│   │   │   │   ├── badge.tsx
│   │   │   │   ├── button.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── error-boundary.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   └── modal.tsx
│   │   │   ├── workspace
│   │   │   │   ├── account-strip.tsx
│   │   │   │   ├── ai-fab.tsx
│   │   │   │   ├── bottom-tabs.tsx
│   │   │   │   ├── chart-panel.tsx
│   │   │   │   ├── market-watch.tsx
│   │   │   │   ├── navigator-panel.tsx
│   │   │   │   ├── status-bar.tsx
│   │   │   │   ├── terminal-layout.tsx
│   │   │   │   ├── trade-ticket.tsx
│   │   │   │   └── workspace-toolbar.tsx
│   │   │   └── theme-provider.tsx
│   │   ├── lib
│   │   │   ├── account-options.ts
│   │   │   ├── adapters.ts
│   │   │   ├── ai-support.ts
│   │   │   ├── api-client.ts
│   │   │   ├── api-types.ts
│   │   │   ├── cn.ts
│   │   │   ├── features.tsx
│   │   │   ├── nav.ts
│   │   │   ├── session.tsx
│   │   │   ├── use-api.ts
│   │   │   ├── use-api-with-refetch.ts
│   │   │   └── use-sse.ts
│   │   ├── types
│   │   │   └── index.ts
│   │   └── middleware.ts
│   ├── .env
│   ├── .env.local
│   ├── .env.local.example
│   ├── .eslintrc.json
│   ├── .gitignore
│   ├── next.config.ts
│   ├── next-env.d.ts
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.mjs
│   ├── README.md
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   ├── tsconfig.tmp.tsbuildinfo
│   └── tsconfig.tsbuildinfo
├── aeronex-infraos
│   ├── logs
│   │   ├── aeronex-infraos-error.log
│   │   └── aeronex-infraos-out.log
│   ├── public
│   │   └── aeronex-logo.svg
│   ├── src
│   │   ├── app
│   │   │   ├── activity
│   │   │   │   └── page.tsx
│   │   │   ├── alerts
│   │   │   │   ├── [id]
│   │   │   │   └── page.tsx
│   │   │   ├── change-password
│   │   │   │   └── page.tsx
│   │   │   ├── config
│   │   │   │   ├── automation
│   │   │   │   ├── dealing-policy
│   │   │   │   ├── flags
│   │   │   │   ├── smtp
│   │   │   │   ├── system
│   │   │   │   └── templates
│   │   │   ├── help
│   │   │   │   ├── constitution
│   │   │   │   ├── contact
│   │   │   │   ├── docs
│   │   │   │   └── release-notes
│   │   │   ├── login
│   │   │   │   └── page.tsx
│   │   │   ├── operations
│   │   │   │   ├── billing
│   │   │   │   ├── notifications
│   │   │   │   ├── quick-actions
│   │   │   │   ├── release
│   │   │   │   └── risk-engine
│   │   │   ├── security
│   │   │   │   ├── access
│   │   │   │   ├── audit
│   │   │   │   ├── compliance
│   │   │   │   ├── cybersecurity
│   │   │   │   ├── my-account
│   │   │   │   └── ssl
│   │   │   ├── tenants
│   │   │   │   ├── [id]
│   │   │   │   ├── domain
│   │   │   │   ├── registry
│   │   │   │   └── support
│   │   │   ├── trading
│   │   │   │   ├── copy
│   │   │   │   ├── feed-bridge
│   │   │   │   ├── health
│   │   │   │   ├── lp
│   │   │   │   ├── pamm
│   │   │   │   └── symbols
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components
│   │   │   ├── auth
│   │   │   │   └── realm-guard.tsx
│   │   │   ├── data
│   │   │   │   ├── data-grid.tsx
│   │   │   │   └── summary-card.tsx
│   │   │   ├── dialogs
│   │   │   │   ├── assign-ticket-dialog.tsx
│   │   │   │   ├── bind-feed-dialog.tsx
│   │   │   │   ├── bind-lp-dialog.tsx
│   │   │   │   ├── new-tenant-dialog.tsx
│   │   │   │   ├── new-ticket-dialog.tsx
│   │   │   │   └── tenant-settings-dialog.tsx
│   │   │   ├── feed
│   │   │   ├── health
│   │   │   ├── registry
│   │   │   ├── shell
│   │   │   │   ├── command-menu.tsx
│   │   │   │   ├── command-palette.tsx
│   │   │   │   ├── page-header.tsx
│   │   │   │   ├── right-drawer.tsx
│   │   │   │   ├── shell-context.tsx
│   │   │   │   ├── shell-frame.tsx
│   │   │   │   ├── sidebar.tsx
│   │   │   │   └── utility-header.tsx
│   │   │   ├── ui
│   │   │   │   ├── badge.tsx
│   │   │   │   ├── button.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   └── modal.tsx
│   │   │   └── theme-provider.tsx
│   │   ├── lib
│   │   │   ├── adapters.ts
│   │   │   ├── api-client.ts
│   │   │   ├── api-types.ts
│   │   │   ├── cn.ts
│   │   │   ├── features.tsx
│   │   │   ├── mock-data.ts
│   │   │   ├── nav.ts
│   │   │   ├── session.tsx
│   │   │   ├── shell-env.ts
│   │   │   ├── use-api.ts
│   │   │   └── use-sse.ts
│   │   ├── types
│   │   │   └── index.ts
│   │   └── middleware.ts
│   ├── .env
│   ├── .env.local.example
│   ├── .eslintrc.json
│   ├── .gitignore
│   ├── next.config.ts
│   ├── next-env.d.ts
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.mjs
│   ├── README.md
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── tsconfig.tsbuildinfo
├── docs
│   ├── reports
│   │   ├── AERONEX-ACCOUNT-ISOLATION-REPORT.md
│   │   ├── AERONEX-API-SECURITY-AUDIT.md
│   │   ├── AeroNex-Architecture-Flowchart.html
│   │   ├── AeroNex-Client-Deployment-GoLive-Verdict-v9.docx
│   │   ├── AeroNex-Final-GoLive-Verdict-v7.docx
│   │   ├── AERONEX-FINAL-LOOPHOLE-AUDIT-REPORT.md
│   │   ├── AERONEX-FINAL-TRUTH-REPORT.md
│   │   ├── AeroNex-Localhost-Testing-Prompt-v10.docx
│   │   ├── AeroNex-Localhost-Testing-Prompt-v10.txt
│   │   ├── AeroNex-Mutation-API-Hardening-Verdict-v8.docx
│   │   ├── AeroNex-Route-Pipeline-Architecture.pdf
│   │   ├── ATH-FINAL-VALIDATION-CLEANUP-REPORT.md
│   │   ├── ATH-GOVERNANCE-FINAL-REPORT.md
│   │   ├── ATH-NAV-SIZING-TOOLBAR-REPORT.md
│   │   ├── CLIENT-TERMINAL-FINAL-QA-VALIDATION.md
│   │   ├── CLIENT-TERMINAL-MANUAL-TEST-CASES.md
│   │   ├── CRITICAL_FIXES_SUMMARY.md
│   │   ├── FRONTEND-UI-VALIDATION-REPORT.md
│   │   └── QA-VALIDATION-EXECUTIVE-SUMMARY.md
│   └── ECOSYSTEM_ARCHITECTURE.md
├── scripts
│   ├── loadtest
│   │   └── k6-aeronex.js
│   ├── audit-all-routes.ps1
│   ├── bootstrap.mjs
│   ├── client-terminal-final-validate.mjs
│   ├── client-terminal-final-validation.json
│   ├── client-terminal-qa-test.ps1
│   ├── client-terminal-terminal-dark.png
│   ├── client-terminal-terminal-light.png
│   ├── fresh-runtime-pass.mjs
│   ├── fresh-runtime-pass-results.json
│   ├── full-audit.mjs
│   ├── live-ui-audit-terminal.png
│   ├── prod-test.ps1
│   └── uat-api-tests.sh
├── .editorconfig
├── .gitignore
├── AERONEX-LIVE-INTEGRATION-GUIDE.md
├── ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md
├── ATH-CLIENT-TERMINAL-STAGE-FREEZE.md
├── Caddyfile
├── ecosystem.config.js
├── FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md
├── package.json
├── package-lock.json
└── README.md
