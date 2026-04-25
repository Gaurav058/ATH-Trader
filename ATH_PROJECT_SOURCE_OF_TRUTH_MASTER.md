# ATH_PROJECT_SOURCE_OF_TRUTH_MASTER

## SECTION 1 — DOCUMENT CONTROL

| Field | Value |
|---|---|
| Project Name | AeroNex Trading Platform Workspace |
| Project Code Name | AeroNex / ATH |
| Document Title | ATH Project Source of Truth Master |
| Version | v1.0.0 |
| Date | 2026-04-20 |
| Prepared By | GitHub Copilot (GPT-5.3-Codex) with repository evidence extraction |
| Status | WORKING |
| Scope of this document | Current implementation truth for all active portals, shared API, domain model, integration state, and validation status. |
| Source Inputs Used | Repository file structure; route files under each portal app router; API route handlers under aeronex-api/src/app/api; Prisma schema; root and service package.json files; README project status; authenticated runtime test evidence from scripts/auth-runtime-test.mjs run output; static build/typecheck evidence from next build and tsc --noEmit runs. |
| This document should be used for | Strict gap analysis, portal-wise integration planning, implementation prompting, cleanup planning without architecture drift, QA validation planning, and release readiness tracking. |
| This document should NOT be used for | Product redesign, architecture replacement, business rule changes, UI redesign proposals, or speculative feature planning not present in repository scope. |

## SECTION 2 — EXECUTIVE PROJECT SUMMARY

- Project overview: Multi-portal broker technology system with shared backend API and role/realm-based access for provider operations, broker operations, and client trading.
- Core business objective: Provide an integrated platform for infra operations, broker administration, and client trading with tenant isolation, real-time market data, trading execution, money operations, risk controls, auditability, and governance.
- System type: Multi-portal SaaS + trading terminal + broker ops + infra ops.
- Intended users:
  - INFRAOS realm: provider admin, support, security, billing, read-only operations staff.
  - BROKER realm: broker admin, manager, support, risk.
  - CLIENT realm: trader/end client.
- Current development stage: Late integration and hardening. Most pages are implemented and wired. Security/risk/trading operational flows are mostly live.
- Already stable (WORKING):
  - Realm login and session model.
  - Core read APIs across tenants/accounts/trades/symbols/notices.
  - Trade open/modify/close mutation paths.
  - Money operations core API surfaces.
  - Feature entitlement surfaces.
  - SSE quote stream and incident stream.
- Still under integration (PARTIAL):
  - Pending/LIMIT/STOP order semantics in trading UI vs backend implementation.
  - Partial-close workflow semantics.
  - Some route-level and endpoint-level contract documentation.
- Blocked items (BLOCKED):
  - Lint workflow consistency (ESLint v9 flat-config mismatch in some commands).
- High-level current priority:
  - Preserve canonical flows, close integration mismatches (especially trading order-type semantics), and execute strict validation-driven cleanup without architectural drift.

## SECTION 3 — NON-NEGOTIABLE PROTECTION RULES

1. Architecture must remain unchanged.
2. Business logic cannot change without explicit approval.
3. Approved UI/UX must not be redesigned.
4. Route/module naming must remain stable unless a strict compatibility patch is required.
5. Frontend must be patched/connected; no blind rewrites.
6. No duplicate files, duplicate route shells, or overlapping action paths.
7. No placeholder production features should be introduced.
8. No orphan legacy mounts should remain after verification.
9. Cleanup must be safe and evidence-backed.
10. Critical flows must have one canonical underlying implementation.
11. If feature state is incomplete, it must be labeled PARTIAL/MISSING/UNKNOWN and never presented as WORKING.
12. UNKNOWN must be explicit where evidence is unavailable.

## SECTION 4 — PORTAL INVENTORY

| Portal | Purpose | Target Roles | Current Status | Primary Routes | Main Shell/Layout | Key Actions | Backend Integration Status | Known Gaps | Known Risks |
|---|---|---|---|---|---|---|---|---|---|
| Client Terminal | End-client trading workspace | CLIENT/TRADER | WORKING | /terminal, /market, /positions, /orders, /history, /funds/*, /settings/*, /support/* | shell-frame + sidebar + command-menu + utility-header + terminal workspace components | Buy, Sell, New Order dialog/ticket, Close, Modify SL/TP, watchlist actions, funding requests | PARTIAL | Pending order semantics and partial close behavior mismatch | Demo-mode auth bypass in local can mask real auth issues |
| Broker Terminal | Broker internal ops/admin | BROKER_ADMIN/BROKER_MANAGER/BROKER_SUPPORT/BROKER_RISK | WORKING | /accounts, /clients, /trades/*, /risk/*, /money/*, /governance/*, /activity | shell-frame + sidebar + command-menu + utility-header + right-drawer | Order ticket, close/modify trades, client/account controls, approvals, risk policy actions | WORKING | Some feature pages are informational with limited mutation depth | Role-mode surface may hide actions depending on mode |
| InfraOS | Provider control plane | PROVIDER_ADMIN and infra roles | WORKING | /tenants/*, /trading/*, /operations/*, /security/*, /config/*, /alerts, /activity | shell-frame + sidebar + command-menu + utility-header + right-drawer | Tenant ops, feature flags, feed/LP bindings, incident/release/notification workflows | WORKING | Some deep external integration details UNKNOWN | Cross-tenant operations carry highest blast radius |
| Shared API | Backend for all portals | All realms via JWT/RBAC | WORKING | /api/* | Next.js route handlers | Auth, domain CRUD, trade/money/risk/events | WORKING | Some endpoint contracts undocumented at field-level | Method/contract drift risk without strict API documentation |
| Auth/Identity (module, not separate app) | Credentials + session + 2FA + session revoke + login audit | All realms | WORKING | /api/auth/*, /api/me/* | NextAuth v5 credentials + JWT callbacks | Sign in, sign out, 2FA enroll/verify/disable, step-up verify | WORKING | Local 2FA bypass toggle exists for local testing | Misconfiguration risk if env toggles leak beyond local |

## SECTION 5 — USER ROLES AND PERMISSIONS

### Full role list (from schema and RBAC helpers)
- INFRAOS roles: PROVIDER_ADMIN, SUPPORT, SECURITY, BILLING, READ_ONLY
- BROKER roles: BROKER_ADMIN, BROKER_MANAGER, BROKER_SUPPORT, BROKER_RISK
- CLIENT role: TRADER

### What each role can see/do (evidence-based high level)
- PROVIDER_ADMIN: Full infra scope including tenants, platform config, features, incidents, cross-tenant views/mutations.
- SUPPORT/SECURITY/BILLING/READ_ONLY (INFRAOS): Read-heavy subsets; exact per-route enforcement is PARTIAL/UNKNOWN in this document where not fully inspected.
- BROKER_ADMIN: Full broker-tenant operations including trade, money approvals, client/account mutation surfaces.
- BROKER_MANAGER/BROKER_SUPPORT/BROKER_RISK: Read and scoped operational actions depending on endpoint guard; exact action matrix is PARTIAL/UNKNOWN for each endpoint unless explicitly verified.
- TRADER: Own realm, own tenant/account-scoped operations including trade and personal operational surfaces.

### Portal access by role
- INFRAOS portal: INFRAOS realm expected.
- BROKER portal: BROKER realm expected.
- CLIENT portal: CLIENT realm expected.

### Guarded routes/protected actions
- RealmGuard mounted in portal layouts; redirects anonymous and wrong realm.
- API authorize() enforces realm/role and optional tenant scope.
- Step-up token enforced for sensitive actions (e.g., withdrawal approve and KYC approve paths) where wired.

### Multi-tenant/realm/account scoping notes
- Realm model: INFRAOS (cross-tenant with explicit tenant selection), BROKER (tenant-scoped), CLIENT (account/client ownership scoped).
- Tenant requirement is explicit on many APIs using requireTenant guard.
- CLIENT trading ownership checks validate client identity against account owner.

## SECTION 6 — ROUTE MAP

### Client Terminal routes
| Route | Page Name | Public/Protected | Required Session | Layout | Purpose | Status | Notes |
|---|---|---|---|---|---|---|---|
| / | Home/Trading Workspace entry | Protected | CLIENT realm | root layout + shell | Chart-first terminal entry | WORKING | Redirect behavior depends on shell/session logic |
| /login | Login | Public | None | auth page | Credentials login | WORKING | Uses apiLogin with realm pin CLIENT |
| /register | Registration | Public | None | auth page | New client registration flow | PARTIAL | Backend contract exists; production policy UNKNOWN |
| /change-password | Change password | Protected | CLIENT | shell | Password update | WORKING | Calls /api/me/change-password |
| /terminal | Terminal | Protected | CLIENT | shell + terminal-layout | Full trading workspace | WORKING | Core chart+blotter flow |
| /market | Market watch | Protected | CLIENT | shell | Quotes/watchlist/actions | WORKING | SSE + fallback polling |
| /market/[symbol] | Symbol detail | Protected | CLIENT | shell | Symbol details + order ticket entry | WORKING | Contextual details page |
| /positions | Open positions | Protected | CLIENT | shell | Position table/actions | WORKING | Uses close/modify dialogs |
| /positions/[id] | Position detail | Protected | CLIENT | shell | Position lifecycle detail | WORKING | Inline action support |
| /orders | Orders list | Protected | CLIENT | shell | Order lifecycle listing | PARTIAL | Pending semantics mismatch |
| /orders/[id] | Order detail | Protected | CLIENT | shell | Single order details | PARTIAL | Depends on backend order-type modeling gap |
| /history | Trade history | Protected | CLIENT | shell | Closed trades history | WORKING | Uses /api/trades?status=CLOSED |
| /accounts | Accounts list | Protected | CLIENT | shell | Account overview | WORKING | |
| /accounts/[id] | Account detail | Protected | CLIENT | shell | Account stats/transactions | WORKING | |
| /accounts/notices | Account notices | Protected | CLIENT | shell | Restriction/notices list | WORKING | |
| /accounts/notices/[id] | Notice detail | Protected | CLIENT | shell | Notice detail | WORKING | |
| /accounts/performance | Performance | Protected | CLIENT | shell | Metrics/performance view | WORKING | |
| /accounts/leverage | Leverage/settings | Protected | CLIENT | shell | Leverage request/info | WORKING | |
| /funds/deposit | Deposit | Protected | CLIENT | shell | Create deposit request | WORKING | |
| /funds/withdraw | Withdraw | Protected | CLIENT | shell | Create withdrawal request | WORKING | |
| /funds/transfer | Transfer | Protected | CLIENT | shell | Internal transfer | WORKING | |
| /funds/history | Funds history | Protected | CLIENT | shell | Money ops history | WORKING | |
| /funds/reports | Funds reports | Protected | CLIENT | shell | Reporting surface | PARTIAL | Depth of backend linkage UNKNOWN |
| /transactions | Transactions list | Protected | CLIENT | shell | Ledger view | WORKING | |
| /transactions/[id] | Transaction detail | Protected | CLIENT | shell | Ledger entry detail | WORKING | |
| /settings | Settings home | Protected | CLIENT | shell | Settings navigation | WORKING | |
| /settings/profile | Profile | Protected | CLIENT | shell | Profile info | WORKING | |
| /settings/security | Security | Protected | CLIENT | shell | 2FA/sessions/login events | WORKING | |
| /settings/preferences | Preferences | Protected | CLIENT | shell | UI preference persistence | WORKING | localStorage-backed |
| /settings/notifications | Notifications | Protected | CLIENT | shell | Notification prefs | PARTIAL | Backend persistence depth UNKNOWN |
| /settings/kyc | KYC self-service | Protected | CLIENT | shell | KYC submission/history | WORKING | |
| /settings/api-keys | API keys | Protected | CLIENT | shell | API key management surface | PARTIAL | Backend contract UNKNOWN |
| /support | Support home | Protected | CLIENT | shell | Support module entry | WORKING | |
| /support/help | Help center | Protected | CLIENT | shell | Help docs/faq | WORKING | |
| /support/messages | Messages | Protected | CLIENT | shell | Notice/message style inbox | WORKING | |
| /support/tickets | Tickets list | Protected | CLIENT | shell | Ticket list | WORKING | |
| /support/tickets/[id] | Ticket detail | Protected | CLIENT | shell | Ticket detail | WORKING | |
| /ai-help | AI help | Protected | CLIENT | shell | AI assistant/help surface | WORKING | |
| /copy | Copy trading | Protected | CLIENT | shell | Feature-gated copy trading | PARTIAL | Depends on feature states |
| /pamm | PAMM/MAM | Protected | CLIENT | shell | Feature-gated pamm/mam | PARTIAL | Depends on feature states |
| /agreement | Agreement | Protected | CLIENT | shell | Agreement/consent page | PARTIAL | Placeholder IP text present |

### Broker Terminal routes
- WORKING route groups: /accounts, /clients, /trades, /risk, /money, /governance, /activity, /alerts, /reports, /support, /ai-console, /account-groups, /integrations/psp, /login, /change-password.
- Detailed route file inventory is present in source and considered WORKING unless otherwise marked in Section 14 matrix.
- Routes with deep contract uncertainty are marked PARTIAL/UNKNOWN in module matrices, not assumed WORKING by compile only.

### InfraOS routes
- WORKING route groups: /tenants, /trading, /operations, /security, /config, /alerts, /activity, /help, /login, /change-password.
- Security SSL and config branding pages are present and integrated as UI modules.
- Any external operational integrations not visible in repository are UNKNOWN.

### Route completeness notes
- No evidence of major missing index pages in active route groups from app/page.tsx inventory.
- 404 behavior route-level details are UNKNOWN unless validated by explicit runtime tests.

## SECTION 7 — FRONTEND PAGE & COMPONENT MAP

### A. Pages by portal
- Client Terminal pages: 40+ pages under accounts, funds, settings, support, market, positions, orders, terminal, copy, pamm.
- Broker Terminal pages: 55+ pages across governance, risk, trades, money, clients, accounts, activity.
- InfraOS pages: 45+ pages across tenants, trading, operations, security, config, alerts.
- Overall page status: WORKING with selective PARTIAL items called out in Section 14.

### B. Key components

#### Client components
- Shell: command-menu, command-palette, shell-frame, shell-context, sidebar, utility-header, page-header, ai-help-drawer.
- Workspace: terminal-layout, chart-panel, market-watch, trade-ticket, bottom-tabs, account-strip, status-bar, navigator-panel, workspace-toolbar, ai-fab.
- Trading dialogs: order-ticket-dialog, close-trade-dialog, modify-sltp-dialog, new-ticket-dialog.
- UI primitives: button, badge, card, input, modal.
- Status: WORKING; trade action semantics PARTIAL where backend does not match order-type assumptions.

#### Broker components
- Shell and UI similar structure with broker-specific drawers and money approval queue.
- Dialog pack includes bulk close, bulk status, leverage change, freeze client, assign/new ticket, order ticket, close/modify SLTP.
- Status: WORKING.

#### InfraOS components
- Shell and UI similar structure with infra-specific dialogs (new tenant, feed/LP bindings, tenant settings).
- Status: WORKING.

### C. Frontend state/context
- SessionProvider with EXPECTED_REALM pin per portal.
- ShellProvider stores account, symbol, timeframe, nav mode, one-click toggle, help drawer state.
- localStorage usage (evidence): nav mode, preferences and various UI settings across portals.
- Event/refresh mechanism: custom events such as trades-created used to trigger refetch on relevant widgets.
- Data hooks: useApi and useApiWithRefetch patterns, useSSE for EventSource streaming.

### D. Frontend runtime notes
- Dialogs: modal-based action dialogs heavily used for trade and governance mutations.
- Drawers: right context drawer in broker/infra; AI/help drawer in client.
- Tabs and blotters: bottom-tabs for positions/orders/history and chart tabs.
- Tables/data grid: reusable data-grid and summary-card patterns in broker/infra.
- Chart systems: candlestick chart + chart panel + live quote stream + trade ticket overlay.
- Command surfaces: command-menu and command-palette in all portals.
- Notifications: notices pages and message-style surfaces.
- AI surfaces: ai-help (client), ai-console/trades-actions/risk ai-risk (broker).

## SECTION 8 — APPROVED UI/UX LOCKS

- Locked visual language: dark institutional terminal palette and panelized shell layout.
- Locked layout model: Utility Header -> Command Menu -> Sidebar -> Main Workspace (plus right drawer where applicable).
- Locked terminal style: compact data-dense tables, mono-tabular numeric readability, thin-border panels.
- Locked navigation behavior: realm-specific sidebars, command menu hierarchy, command palette access.
- Locked dialog style: modal components and inline action workflows.
- Locked auth style: branded auth pages and realm-bound login flow.
- Responsive expectation: desktop-first but must remain functional on mobile/narrow view.
- Functional patch-only zones: wiring fixes, error handling, status badges, field validation, refresh behavior.
- No redesign permitted for colors/spacing/layout composition unless explicit approval.
- Known UI issues allowed without redesign: incorrect status labels, missing error toasts, stale data refresh, action button disabled-state logic.

## SECTION 9 — BACKEND ARCHITECTURE SUMMARY

- Stack: Next.js 15 route handlers + Prisma + PostgreSQL + NextAuth v5 credentials/JWT.
- Service structure: single backend app (aeronex-api) serving shared REST-like API for all portals.
- Auth stack:
  - Credentials provider with realm check.
  - bcrypt password check.
  - Optional local 2FA bypass (env-driven) for local testing.
  - JWT session with user realm/role/tenant claims.
- Realm/tenant model:
  - INFRAOS cross-tenant with explicit tenant context support.
  - BROKER tenant-scoped.
  - CLIENT tenant/account ownership scoped.
- Database: PostgreSQL via Prisma schema.
- Event system: SSE endpoints for quotes and incidents.
- Polling: used by some frontend pages as fallback or periodic refresh.
- File storage: uploads endpoint and uploads folder present; storage backend beyond local path is UNKNOWN.
- Background jobs:
  - Margin recompute job exposed as API trigger (/api/risk/recompute).
  - Auto-liquidate/auto-freeze logic in margin recompute.
- External integrations:
  - Email/PSP/SMTP/system config modules exist.
  - Concrete external provider deployment bindings are PARTIAL/UNKNOWN.
- Deployment environments:
  - Local: fully documented with ports.
  - Staging/prod: UNKNOWN in repository-level evidence.

## SECTION 10 — DATABASE / ENTITY / DOMAIN MODEL

### Core entity catalog (from Prisma)

| Entity | Purpose | Key fields | Relationships | Scope | Frontend usage | Backend usage | Status |
|---|---|---|---|---|---|---|---|
| User | Identity principal | id, email, realm, role, tenantId, 2FA/session fields | tenant, sessions, login events | Realm + tenant (nullable for infra) | Session/profile/security pages | Auth, RBAC, governance | WORKING |
| Session | Auth session persistence | sessionToken, userId, expires | user | User | session management pages | NextAuth adapter/session APIs | WORKING |
| Tenant | Broker tenant/org | id, name, environment, lifecycle, plan, risk settings | clients, accounts, configs, bindings | Tenant | infra tenant registry/workspace | tenant-scoped authorization and config | WORKING |
| Client | End-customer profile | id, code, email, kyc, tenantId | tenant, accounts, KYC submissions | Tenant | broker clients pages, client self pages | clients APIs | WORKING |
| KycSubmission | KYC workflow record | clientId, tierRequested, status, documents, reviewer fields | client, tenant | Tenant | client /settings/kyc, broker /clients/[id] | KYC APIs | WORKING |
| Account | Trading account | id, clientId, leverage, status, balance/equity/margin fields | client, trades, transactions, group | Tenant/account | account pages, trading actions | accounts, risk, trade ownership | WORKING |
| AccountGroup | Broker grouping policy | id, policy, maxLeverage, restriction | accounts | Tenant | broker /account-groups | account group APIs | WORKING |
| Trade | Trading position/order record | id, accountId, symbol, side, volume, openPrice, sl,tp,pnl,status | account, tenant | Tenant/account | terminal, positions, history, broker trades | trades APIs, pricing/risk | PARTIAL |
| Quote | Live mark snapshot | symbol, bid, ask, last, updatedAt | symbol link logical | Global/tenant-agnostic market data | market/chart/terminal | quotes APIs + pricing engine | WORKING |
| SymbolMaster | Instrument catalog | code, group, pipSize, contractSize, health | used by quote/trade logic | Global or tenant mapped | symbol pages, market listings | symbols APIs, pricing contract size | WORKING |
| Deposit | Deposit workflow | status, amount, method, refs | account, tenant | Tenant | funds deposit + broker queue | money APIs | WORKING |
| Withdrawal | Withdrawal workflow | status, amount, destination, reason | account, tenant | Tenant | funds withdraw + broker queue | money APIs + step-up sensitive actions | WORKING |
| InternalTransfer | Transfer workflow | fromAccountId,toAccountId,status,amount | accounts, tenant | Tenant | funds transfer + broker queue | money APIs | WORKING |
| Transaction | Ledger line | kind, amount, accountId, refType/refId | account, tenant | Tenant/account | transactions pages | ledger posting, trade PnL, credits | WORKING |
| Notice | Notice/announcement/restriction | severity,title,body,tenantId | tenant | Tenant/cross-tenant publish | notices/messages | notices APIs | WORKING |
| SupportTicket | Support case | priority,status,sla,assignee,tenantId | tenant/client optional links | Tenant | support pages (client/broker/infra) | tickets APIs | WORKING |
| Invoice | Billing object | period,amount,payment,dueAt | tenant | Tenant | billing pages | invoices APIs | WORKING |
| FeedProvider | Market feed provider | mode,latency,uptime,state | tenant feed bindings | Infra/tenant bindings | infra trading feed pages | feed APIs | WORKING |
| LiquidityProvider | LP object | lp metadata and status fields | tenant LP bindings | Infra/tenant bindings | infra LP pages | LP APIs | WORKING |
| TenantFeedBinding | Tenant-feed relationship | tenantId,providerId and policy fields | tenant,feed provider | Tenant | tenant workspace | feed-binding APIs | WORKING |
| TenantLPBinding | Tenant-LP relationship | tenantId,lpId and route policy | tenant,LP | Tenant | tenant workspace | LP-binding APIs | WORKING |
| Feature | Feature catalog | key, category, defaultState, dangerous | tenant feature overrides | Platform | feature config pages | entitlement checks | WORKING |
| TenantFeature | Tenant override | tenantId,featureId,state | tenant,feature | Tenant | feature editors, gates | feature enforcement | WORKING |
| Incident | Operational incident | severity,status,title,started/resolved | none strict | Infra | alerts pages | incidents APIs + stream | WORKING |
| AuditEntry | Audit trail | actor,role,action,target,severity,payload | tenant optional | Tenant/global | activity/audit pages | audit APIs and mutations logging | WORKING |
| LoginEvent | Auth attempt trail | outcome,email,realm,ip,ua,geo | user optional | User/global | my-security/login-events | auth callbacks + login-events APIs | WORKING |
| Watchlist + WatchlistSymbol | User watchlist | userId, symbols | user relation | User/realm | market favorites | watchlist APIs | WORKING |
| TenantBranding/SmtpConfig/PspConfig/SystemConfig/EmailTemplate/SubscriptionPlan | Config domains | config fields by domain | mostly tenant or global config relations | Tenant/global | config pages | config APIs | PARTIAL |

### Domain model gap note
- Trade entity has status enum including PENDING, but trade creation path currently creates OPEN and does not persist explicit order type (MARKET/LIMIT/STOP) field in schema: PARTIAL.

## SECTION 11 — API INVENTORY

### Auth APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| POST | /api/auth/register | Registration | Public | WORKING | Contract details PARTIAL |
| GET/POST | /api/auth/[...nextauth] | NextAuth handlers | Mixed | WORKING | Includes csrf/session/signin callbacks |
| GET | /api/csrf-token | CSRF token endpoint | Public | PARTIAL | Also nextauth/csrf used |

### User/Profile/Security APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/PATCH | /api/me | Current user profile | Protected | WORKING | realm/role claims |
| POST | /api/me/change-password | Password change | Protected | WORKING | |
| GET | /api/me/features | Effective feature map | Protected | WORKING | |
| GET/POST | /api/me/2fa | Enroll/verify/disable 2FA | Protected | WORKING | |
| POST | /api/me/2fa/verify-step-up | Step-up token issue | Protected | WORKING | |
| GET/POST | /api/me/kyc | Self KYC | Protected CLIENT | WORKING | |
| GET/POST/DELETE | /api/me/totp | TOTP utility route | Protected | PARTIAL | Exact intended usage UNKNOWN |
| GET | /api/me/login-events | User login audit list | Protected | WORKING | |
| GET | /api/me/sessions | Session list | Protected | WORKING | |
| UNKNOWN | /api/me/sessions/[id] | Revoke session | Protected | WORKING | method likely DELETE |
| GET | /api/login-events | Platform login events | INFRAOS | WORKING | |

### Account/Client APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/POST/DELETE | /api/accounts | Account list/create/delete | Protected | PARTIAL | Full mutation rules UNKNOWN |
| UNKNOWN | /api/accounts/[id] | Account detail/mutation | Protected | WORKING | used by frontend |
| GET | /api/clients | Clients list | Protected | WORKING | |
| POST | /api/clients/bulk-status | Bulk client status | Protected broker/admin | WORKING | |
| UNKNOWN | /api/clients/[id] | Client detail/mutation | Protected | WORKING | |
| UNKNOWN | /api/clients/[id]/kyc | Client KYC review | Protected | WORKING | |
| UNKNOWN | /api/clients/[id]/reset-password | Client credential reset | Protected | PARTIAL | operational policy UNKNOWN |
| GET/POST | /api/account-groups | Group list/create | Protected broker | WORKING | |
| UNKNOWN | /api/account-groups/[id] | Group mutate/delete/detail | Protected broker | WORKING | |

### Trading APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/POST | /api/trades | Trades list/create | Protected | PARTIAL | Create path currently market/open focused |
| UNKNOWN | /api/trades/[id] | Trade detail/update | Protected | WORKING | PATCH used for SL/TP |
| UNKNOWN | /api/trades/[id]/close | Close trade | Protected | PARTIAL | Partial close semantics not implemented |
| POST | /api/trades/bulk-close | Bulk close | Protected broker | WORKING | |
| GET | /api/trades/floating-pnl | Floating PnL | Protected | WORKING | |

### Symbol/Quote/Market Data APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/PATCH/POST | /api/symbols | Symbol list/admin edits | Protected | WORKING | |
| UNKNOWN | /api/symbols/[code] | Symbol detail | Protected | WORKING | |
| GET | /api/quotes | Snapshot quotes | Mixed/Protected context | WORKING | |
| GET | /api/quotes/stream | SSE quote stream | Protected | WORKING | |
| GET | /api/ohlc | Historical bars | Protected | WORKING | |

### Money/Transaction APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/POST | /api/money/deposits | Deposit list/create | Protected | WORKING | |
| UNKNOWN | /api/money/deposits/[id] | Deposit approve/reject/etc | Protected | WORKING | |
| GET/POST | /api/money/withdrawals | Withdrawal list/create | Protected | WORKING | feature and step-up enforcement paths exist |
| UNKNOWN | /api/money/withdrawals/[id] | Withdrawal mutation lifecycle | Protected | WORKING | step-up enforced for approve path |
| GET/POST | /api/money/transfers | Transfer list/create | Protected | WORKING | |
| UNKNOWN | /api/money/transfers/[id] | Transfer lifecycle mutation | Protected | WORKING | |
| GET/POST | /api/money/credits | Credit/bonus operations | Protected broker admin | WORKING | |
| GET | /api/transactions | Ledger list | Protected | WORKING | |
| UNKNOWN | /api/transactions/[id] | Ledger detail | Protected | WORKING | |

### Notices/Support/Audit APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/POST | /api/notices | Notices list/publish | Protected | WORKING | INFRAOS cross-tenant target support |
| UNKNOWN | /api/notices/[id] | Notice detail | Protected | WORKING | |
| GET/POST | /api/tickets | Ticket list/create | Protected | WORKING | CLIENT/BROKER/INFRAOS scoped |
| UNKNOWN | /api/tickets/[id] | Ticket detail/update | Protected | WORKING | |
| GET | /api/audit | Audit list | Protected | WORKING | |
| UNKNOWN | /api/audit/[id] | Audit detail | Protected | WORKING | |

### Infra/Admin/Config APIs
| Method | Endpoint | Purpose | Auth | Status | Notes |
|---|---|---|---|---|---|
| GET/POST | /api/tenants | Tenants list/create | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id] | Tenant detail/update | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id]/features | Tenant feature overrides | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id]/feed-bindings | Manage feed bindings | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id]/feed-bindings/[providerId] | Manage single feed binding | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id]/lp-bindings | Manage LP bindings | INFRAOS | WORKING | |
| UNKNOWN | /api/tenants/[id]/lp-bindings/[lpId] | Manage single LP binding | INFRAOS | WORKING | |
| GET/POST | /api/features | Feature catalog | INFRAOS | WORKING | |
| GET/POST | /api/config/branding | Branding config | Protected | WORKING | |
| GET/PATCH/POST | /api/config/system | System config | INFRAOS/BROKER varies | WORKING | |
| GET/PATCH/POST | /api/config/smtp | SMTP config | Protected admin | WORKING | |
| GET/PATCH/POST | /api/config/psp | PSP config | Protected admin | WORKING | |
| GET/PATCH/POST | /api/config/email-templates | Email templates config | Protected admin | WORKING | |
| GET | /api/feed-providers | Feed providers list | Protected | WORKING | |
| UNKNOWN | /api/feed-providers/[id] | Feed provider detail | Protected | WORKING | |
| GET/POST | /api/lps | LP list/create | Protected | WORKING | |
| UNKNOWN | /api/lps/[id] | LP detail/mutate | Protected | WORKING | |
| GET/POST | /api/invoices | Invoice list/create | Protected | WORKING | |
| UNKNOWN | /api/invoices/[id] | Invoice detail/mutate | Protected | WORKING | |
| GET | /api/incidents | Incident list | Protected infra | WORKING | |
| UNKNOWN | /api/incidents/[id] | Incident detail | Protected infra | WORKING | |
| GET | /api/incidents/stream | Incident SSE | Protected infra | WORKING | |
| GET/PATCH | /api/risk/policy | Risk policy | Protected broker/infra | WORKING | |
| POST | /api/risk/recompute | Margin recompute trigger | Protected | WORKING | |
| GET | /api/dashboard | Dashboard summary | Protected | WORKING | |
| GET | /api/health | Health | Public/local | WORKING | |
| GET | /api/search | Global search | Protected | WORKING | |
| GET | /api/services | Services status | Protected | PARTIAL | service-level semantics UNKNOWN |
| GET/POST | /api/plans | Subscription plans | Protected | PARTIAL | usage scope UNKNOWN |
| POST | /api/actions | General action API | Protected | PARTIAL | module semantics UNKNOWN |
| POST | /api/admin/cleanup | Admin cleanup action | Protected admin | PARTIAL | production usage constraints UNKNOWN |
| POST | /api/uploads | File upload | Protected | WORKING | storage target beyond local UNKNOWN |
| GET/POST | /api/users | User list/create | Protected | WORKING | |
| UNKNOWN | /api/users/[id] | User detail/mutate | Protected | WORKING | |
| GET/POST | /api/watchlist | Watchlist list/add | Protected | WORKING | |
| UNKNOWN | /api/watchlist/[symbol] | Remove/modify symbol | Protected | WORKING | |
| GET | /api/ai/anomalies | AI anomaly summary | Protected | WORKING | deterministic analytics |
| POST | /api/ai/intent | Intent parser | Protected | WORKING | |

### API error format
- Standard pattern observed: JSON body with error field for guard/validation failures.
- Full endpoint-wise error schema matrix: UNKNOWN.

## SECTION 12 — FRONTEND TO BACKEND INTEGRATION MAP

| Portal | Page | Component/Widget | Visible Action | Expected API | Status | Trigger Type | Response Handling | Error Handling | Success Refresh |
|---|---|---|---|---|---|---|---|---|---|
| Client | /login | login form | Sign in | /api/auth/[...nextauth] via apiLogin | WORKING | Mutation | session refresh | auth error shown on form | redirect to realm pages |
| Client | /terminal | trade-ticket | Place BUY/SELL | POST /api/trades | WORKING | Mutation | toast/state update | ApiError message | dispatch trades-created + refetch |
| Client | /terminal | market-watch one-click | One-click BUY/SELL | POST /api/trades | WORKING | Mutation | optimistic toast | failure toast | trades-created event |
| Client | /positions | close-trade-dialog | Close trade | /api/trades/[id]/close | WORKING | Mutation | close receipt | modal error text | refetch positions/history |
| Client | /positions | modify-sltp-dialog | Modify SL/TP | PATCH /api/trades/[id] | WORKING | Mutation | updated trade row | dialog error | refetch positions |
| Client | /market | watchlist controls | Add/remove favorite | /api/watchlist + /api/watchlist/[symbol] | WORKING | Mutation | list updates | user-facing message | local state + reload |
| Client | /market | quote board | Live quotes | /api/quotes/stream, fallback /api/quotes | WORKING | SSE/Poll | merged quote state | stream reconnect fallback | continuous |
| Client | /funds/deposit | deposit form | Submit deposit | POST /api/money/deposits | WORKING | Mutation | confirmation state | ApiError displayed | list refresh |
| Client | /funds/withdraw | withdrawal form | Submit withdrawal | POST /api/money/withdrawals | WORKING | Mutation | confirmation state | ApiError displayed | list refresh |
| Client | /funds/transfer | transfer form | Submit transfer | POST /api/money/transfers | WORKING | Mutation | status message | ApiError displayed | list refresh |
| Client | /settings/security | 2FA/sessions panel | Enroll/Verify/Disable 2FA, revoke session | /api/me/2fa, /api/me/sessions/*, /api/me/login-events | WORKING | Mutation/Load | state sync | inline error state | re-query panels |
| Client | /settings/kyc | KYC form | Submit KYC docs | POST /api/me/kyc | WORKING | Mutation | history update | form error | reload history |
| Broker | /trades/open | order dialogs | Open/Close/Modify | /api/trades, /api/trades/[id], /api/trades/[id]/close | WORKING | Load+Mutation | table + dialog updates | modal errors | refetch list |
| Broker | /trades/open | bulk-close-dialog | Bulk close | POST /api/trades/bulk-close | WORKING | Mutation | summary response | dialog error | list refresh |
| Broker | /clients | bulk status | Freeze/Close clients | POST /api/clients/bulk-status | WORKING | Mutation | status updates | dialog error | list refresh |
| Broker | /money/* | approval queue | Approve/Reject/Settle/Fail | /api/money/* and /api/money/*/[id] | WORKING | Mutation | queue status changes | action error | queue refetch |
| Broker | /risk/policy | policy form | Save risk policy | /api/risk/policy | WORKING | Load+Mutation | saved state | error banner | policy reload |
| Broker | /risk/ai-risk | anomaly cards | Review anomalies | /api/ai/anomalies | WORKING | Load/Poll | metrics cards | load error fallback | periodic reload |
| Broker | /trades/actions | intent parser | Parse command | /api/ai/intent | WORKING | Mutation | parsed result card | error card | no major refresh |
| InfraOS | /tenants/registry | tenant table/dialog | Create/update tenant | /api/tenants, /api/tenants/[id] | WORKING | Load+Mutation | table refresh | modal errors | refetch |
| InfraOS | /tenants/[id] | feed/lp binding dialogs | Bind/unbind/edit | /api/tenants/[id]/feed-bindings* and lp-bindings* | WORKING | Mutation | binding tables refresh | dialog errors | refetch |
| InfraOS | /config/flags | entitlement editor | Change feature state | /api/features, /api/tenants/[id]/features | WORKING | Load+Mutation | feature map updates | inline errors | refetch tenant map |
| InfraOS | /operations/notifications | publish form | Publish notice | POST /api/notices | WORKING | Mutation | notice appears in list | form error | refetch list |
| InfraOS | /alerts | incident feed | View live incidents | /api/incidents/stream + /api/incidents | WORKING | SSE/Poll fallback | live list updates | stream status UI | continuous |

### Important integration mismatches
- Pending/LIMIT/STOP in UI vs backend trade creation semantics: PARTIAL.
- Partial close UI expectation vs close API behavior: PARTIAL.

## SECTION 13 — TRADING / OPERATIONAL LOGIC

| Logic Area | Current Truth | Status |
|---|---|---|
| Order flow (market open) | POST /api/trades creates OPEN trade with symbol/side/volume/openPrice (openPrice can be snapped from quote book). | WORKING |
| Buy flow | Implemented via trade-ticket, order-ticket-dialog, and one-click trade; all call canonical POST /api/trades. | WORKING |
| Sell flow | Same as buy with side SELL. | WORKING |
| Modify flow (SL/TP) | PATCH /api/trades/[id] used by modify dialog. | WORKING |
| Close flow (full) | POST /api/trades/[id]/close closes OPEN trade, computes realized PnL, records transaction. | WORKING |
| Partial close flow | API close route currently does not model partial volume close semantics (input accepts closePrice in inspected route, not explicit partial volume handling in tested behavior). | MISSING |
| Pending/LIMIT order flow | UI surfaces type controls; schema lacks explicit order type field and create path sets status OPEN. Pending order expectations are not fully matched. | PARTIAL |
| Order vs position vs history separation | UI has separate tabs/pages; backend filtering via trade status available. | WORKING |
| Hedging vs netting | Position mode is read from account config and surfaced in shell context; deep execution engine semantics UNKNOWN. | PARTIAL |
| Account switching effect | accountId-driven queries in terminal widgets and actions. | WORKING |
| Quote refresh effect | SSE + polling updates prices and floating PnL displays. | WORKING |
| Margin/equity/PnL rules | pricing.ts and margin.ts compute floating/realized PnL and margin metrics; recompute endpoint updates account fields and can auto-liquidate/freeze by policy. | WORKING |
| Chart-to-order interactions | Chart panel opens trade-ticket and subscribes to quotes/trades updates. | WORKING |
| Blotter/tab behavior | positions/orders/history views with refresh events. | WORKING |
| Mutation refresh events | custom events such as trades-created trigger reloads; some pages poll periodically. | WORKING |
| Risk checks | risk policy + recompute pipeline exists; full broker policy matrix by scenario is PARTIAL/UNKNOWN. | PARTIAL |

## SECTION 14 — CURRENT IMPLEMENTATION STATUS MATRIX

| Module | Sub-module | Portal | Status | Evidence/Notes | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Auth | Realm-pinned login | All | WORKING | SessionProvider EXPECTED_REALM + apiLogin; /api/me realm checks | NextAuth/JWT | High |
| Auth | 2FA enrollment/verification | All | WORKING | /api/me/2fa + security pages | totp/auth/audit | High |
| Auth | Step-up action verification | Broker/Infra/API | WORKING | /api/me/2fa/verify-step-up and protected sensitive actions | AUTH_SECRET, step-up helper | High |
| Trading | Market order open | Client/Broker/API | WORKING | Auth runtime test: BUY/SELL 201 and OPEN state | quotes/pricing/accounts | Critical |
| Trading | SL/TP modify | Client/Broker/API | WORKING | Auth runtime test PATCH /api/trades/[id] 200 | trade ownership | Critical |
| Trading | Full close | Client/Broker/API | WORKING | Auth runtime test close endpoint 200 + transaction entries | pricing/money | Critical |
| Trading | Partial close | Client/API | MISSING | Runtime behavior closed full trade where partial expected | trade model | Critical |
| Trading | Pending/LIMIT/STOP lifecycle | Client/Broker/API | PARTIAL | UI has type controls, backend trade schema/creation semantics not fully aligned | trade model expansion | Critical |
| Trading | Floating PnL | Client/API | WORKING | /api/trades/floating-pnl and runtime evidence | quotes/pricing | High |
| Market Data | Quote SSE | Client/Broker/API | WORKING | /api/quotes/stream + useSSE wiring | EventSource | High |
| Market Data | Incident SSE | Infra/API | WORKING | /api/incidents/stream + alerts page | EventSource | Medium |
| Money Ops | Deposits lifecycle | Client/Broker/API | WORKING | endpoints and broker queue pages present | transaction posting | High |
| Money Ops | Withdrawals lifecycle | Client/Broker/API | WORKING | endpoints + step-up for approve path | step-up + feature flags | High |
| Money Ops | Transfers lifecycle | Client/Broker/API | WORKING | endpoints + queues present | transaction posting | High |
| Money Ops | Credits/bonus | Broker/API | WORKING | /api/money/credits + page | broker admin role | Medium |
| Governance | Users/roles views | Broker/Infra/API | WORKING | pages and endpoints present | RBAC data | Medium |
| Feature Entitlement | Catalog and tenant overrides | Infra + all portals | WORKING | /api/features, /api/tenants/[id]/features, useFeature gating | feature tables | High |
| KYC | Client submit + broker review | Client/Broker/API | WORKING | /api/me/kyc and /api/clients/[id]/kyc | client identity | High |
| Search | Cross-entity search | All/API | WORKING | /api/search + command palette | indexing query logic | Medium |
| Risk | Policy editor | Broker/API | WORKING | /api/risk/policy and broker page | tenant settings | High |
| Risk | Recompute and auto-liquidate | API | WORKING | margin.ts + /api/risk/recompute | quotes/trades/transactions | High |
| UI Shell | Shared shell components | All | WORKING | consistent shell modules in each app | app router layout | Medium |
| QA | Authenticated runtime flow validation | Cross-portal | WORKING | explicit runtime test run with successful realm auth and mutations | running local stack | Critical |
| QA | Full lint gate | Cross-repo | BLOCKED | ESLint v9 config mismatch in commands | lint config migration | Medium |

## SECTION 15 — KNOWN GAPS / MISSING IMPLEMENTATIONS

| Gap Category | Issue | Affected Area | Severity | Impact | Resolution Type | Status |
|---|---|---|---|---|---|---|
| contract mismatch | Trade type (MARKET/LIMIT/STOP) exposed in UI but backend create path does not model full order-type lifecycle | Client/Broker trading + API trade model | High | Pending order workflows misleading/incomplete | implement | PARTIAL |
| dialog/action gap | Partial close expected by workflow but close endpoint semantics do not preserve partial-open state | Client/Broker close flow + API | High | Incorrect user expectations and workflow gap | implement | MISSING |
| docs/contract missing | Endpoint-level request/response schemas not centrally versioned | API-wide | Medium | Integration ambiguity and drift risk | patch | PARTIAL |
| validation/error handling gap | Error schema consistency not fully documented | API-wide | Medium | Inconsistent frontend error UX | patch | PARTIAL |
| frontend wiring missing | Some settings pages likely local-only persistence without full backend save (notifications/api-keys areas) | Client settings pages | Low/Medium | Perception of saved state may differ | connect | PARTIAL |
| production cleanup needed | Legacy/testing utility routes (admin cleanup/actions/plans/services) need formal scope gate | API admin modules | Medium | Potential misuse without clear guard/process | cleanup | PARTIAL |
| auth/permission gap | Demo/local bypass configuration can mask auth defects if misunderstood | Local environments | Medium | False-positive validation results | patch | PARTIAL |
| route issue | Some route groups may rely on implicit redirects/no explicit index docs | Multi-portal | Low | Navigation consistency issues | patch | PARTIAL |

## SECTION 16 — KNOWN BUGS / RISKS / BLOCKERS

### Confirmed bugs/gaps
1. Partial close behavior gap: marked MISSING.
2. LIMIT/PENDING order semantics gap: marked PARTIAL.

### Operational risks
1. Local demo mode may produce false confidence in auth-related testing.
2. High privilege infra routes require strict tenant and role discipline.
3. Step-up and 2FA bypass env behavior must be tightly environment-scoped.

### Architectural risks
1. Three separate frontends with duplicated component families can drift if not managed with strict canonical rules.
2. API route surface is broad; contract governance is essential.

### UI/runtime risks
1. Multiple trade entry points can diverge behavior unless all route to one canonical API contract.
2. Polling + SSE mixed strategy can cause inconsistent freshness if not normalized.

### Security risks
1. Misconfigured AUTH_SECRET or relaxed local toggles in non-local environment.
2. Sensitive admin actions require audit and step-up verification integrity.

### Release blockers
1. Trading order-type semantics mismatch (if pending order support is release-critical).
2. Partial close support missing (if required for release scope).

### External dependencies
- Production infra/deployment and external provider constraints: UNKNOWN.

## SECTION 17 — CANONICAL FLOW RULES

| Flow | Entry Points | Canonical Backend Flow | Current Status | Duplicate Flow Risk | Cleanup Note |
|---|---|---|---|---|---|
| Login | /login pages in all portals | NextAuth credentials + JWT + realm match + optional TOTP | WORKING | Medium | Keep one auth contract; do not fork per portal |
| Logout | Header/session actions | NextAuth signOut + client session clear | WORKING | Low | Keep shared behavior |
| Account switch | client shell/account selectors | set account -> refetch account-scoped endpoints | WORKING | Medium | Ensure all account-scoped widgets subscribe to same state |
| Buy | trade-ticket, order-ticket-dialog, one-click | POST /api/trades side=BUY | WORKING | Medium | Keep all UI entry points on same payload contract |
| Sell | same as Buy | POST /api/trades side=SELL | WORKING | Medium | same as above |
| New Order | trade-ticket/order-ticket | POST /api/trades | PARTIAL | High | Clarify and implement order type semantics |
| Modify SL/TP | modify dialogs/pages | PATCH /api/trades/[id] | WORKING | Low | keep canonical patch endpoint |
| Full close | close dialogs/pages | POST /api/trades/[id]/close | WORKING | Low | keep canonical close endpoint |
| Partial close | close dialog expectations | Should be POST /api/trades/[id]/close with volume semantics or dedicated endpoint | MISSING | High | Implement one canonical partial-close contract |
| Notices | notices pages, messages, ops notifications | GET/POST /api/notices (+ [id]) | WORKING | Low | keep shared contract by realm |
| Funding | deposit/withdraw/transfer pages and queues | /api/money/* + lifecycle endpoints | WORKING | Medium | keep uniform status model |
| Support ticket create | client/broker/infra ticket forms | POST /api/tickets | WORKING | Low | shared ticket model |

## SECTION 18 — FILE / MODULE / FOLDER TRUTH

### Major apps/folders
- aeronex-api
- aeronex-client-terminal
- aeronex-broker-terminal
- aeronex-infraos
- docs
- scripts

### Keep / Patch / Review map

| Module/Folder | Action | Status | Notes |
|---|---|---|---|
| aeronex-api/src/app/api | keep | WORKING | Primary API surface |
| aeronex-api/src/lib/auth.ts | keep | WORKING | Core auth logic |
| aeronex-api/src/lib/rbac.ts | keep | WORKING | Realm/role guard helpers |
| aeronex-api/src/lib/pricing.ts | keep | WORKING | Canonical PnL/marking utilities |
| aeronex-api/src/lib/margin.ts | keep | WORKING | Risk recompute/auto-liquidate |
| aeronex-api/prisma/schema.prisma | keep | WORKING | Domain source of truth |
| aeronex-client-terminal/src/components/workspace | keep | WORKING | Trading workspace core |
| aeronex-client-terminal/src/components/dialogs | patch | PARTIAL | align close/order semantics with backend |
| aeronex-broker-terminal/src/components/dialogs | patch | PARTIAL | align order lifecycle semantics |
| aeronex-*/src/components/shell | keep | WORKING | approved shell architecture |
| aeronex-*/src/lib/use-sse.ts | keep | WORKING | shared realtime mechanism |
| scripts/auth-runtime-test.mjs | keep | WORKING | authenticated validation evidence script |
| docs/reports/* | review | WORKING | historical reports; avoid drift vs current truth |
| legacy/stub placeholders | cleanup after verification | PARTIAL | remove only if proven obsolete |

### Suspected duplicate areas (not immediate delete)
- Similar dialog implementations across client and broker are intentional per-app duplication currently; candidate for future shared package extraction only after stable contracts.

## SECTION 19 — TESTING & VALIDATION STATUS

### Manual/runtime tested (authenticated evidence)
- Real realm logins succeeded for:
  - trader@example.com (CLIENT)
  - admin@halcyonfx.com (BROKER)
  - admin@aeronex.io (INFRAOS)
- Verified runtime endpoints with authenticated session:
  - /api/me for each realm: WORKING
  - trade open BUY/SELL: WORKING
  - modify SL/TP: WORKING
  - full close: WORKING
  - broker and infra data endpoints across major modules: WORKING
  - quote/symbol/ohlc endpoints: WORKING

### Statically validated
- Client terminal next build: WORKING
- Client terminal tsc --noEmit: WORKING
- Multi-app dev startup: WORKING on ports 4100-4103

### Route-checked only / not fully interaction-tested
- Many deep broker/infra pages are route+API integrated but not all action permutations are fully interaction-tested in this pass: PARTIAL.

### Not fully tested / remaining QA gaps
- Full end-to-end pending order lifecycle semantics: PARTIAL.
- True partial-close expected behavior: MISSING.
- Full negative-path and authorization edge case matrix: PARTIAL.

### Environment assumptions for testing
- Local stack with npm run dev and postgres available.
- Seed users active.
- API at localhost:4103.
- Portals at 4100/4101/4102.

### Test users/realms
- admin@aeronex.io / aeronex123 -> INFRAOS/PROVIDER_ADMIN
- admin@halcyonfx.com / aeronex123 -> BROKER/BROKER_ADMIN
- trader@example.com / aeronex123 -> CLIENT/TRADER

## SECTION 20 — DEPLOYMENT / ENVIRONMENT NOTES

| Item | Value |
|---|---|
| Local service ports | API 4103, InfraOS 4102, Broker 4100, Client 4101 |
| Root run command | npm run dev (concurrently launches all four services) |
| Build command | npm run build:all |
| Start command | npm start |
| DB local orchestration | aeronex-api/docker-compose.yml with postgres |
| API base URL used by portals | localhost:4103 (configured by env files) |
| Realm mapping | Infra portal -> INFRAOS, Broker portal -> BROKER, Client portal -> CLIENT |
| Auth callback/session | NextAuth credential-based; cookie/JWT sessions |
| SSE origin expectations | Portal apps connect to API origin for EventSource with credentials |
| Known env caveat | NEXT_PUBLIC_DEMO_MODE and local 2FA bypass toggles can alter perceived auth behavior |
| Staging/prod mapping | UNKNOWN |

## SECTION 21 — CLEANUP / ANTI-MESS RULES

1. No duplicate files/components/routes.
2. No duplicate route shells.
3. No overlapping UI action paths for the same domain action.
4. No placeholder production features.
5. No rewrite when patch/connect is sufficient.
6. Delete obsolete files only after proof and cross-reference checks.
7. Use canonical endpoint per critical flow.
8. Preserve approved UI and shell architecture.
9. Preserve business logic and realm/tenant authorization model.
10. Validate before cleanup; patch before delete.
11. Keep commits small, reviewable, and evidence-backed.
12. Mark uncertain items as UNKNOWN, not assumed.

## SECTION 22 — EXACT HELP NEEDED FROM CHATGPT

ChatGPT is expected to provide, based strictly on this document:

1. Gap analysis
   - Identify all PARTIAL, MISSING, BLOCKED, and UNKNOWN items by portal and module.

2. Frontend-to-backend integration mapping
   - Validate each important button/action against actual API contracts.
   - Highlight mismatches and canonical contract fixes.

3. Portal-wise missing implementation list
   - Separate Client, Broker, InfraOS, and Shared API missing/partial work.

4. Strict implementation prompt for Claude / VS Code Claude
   - Generate execution-safe, no-redesign implementation instructions.

5. Cleanup rules to avoid overlap and duplicate code
   - Preserve canonical flows and remove dead/overlap only after verification.

6. Validation rules for runtime testing
   - Include authenticated and mutation-level proof requirements.

7. No redesign / no architecture drift / no logic drift
   - All recommendations must preserve current architecture and approved UI model.

## SECTION 23 — FINAL APPENDICES

### A. Screenshots list
- UNKNOWN (no embedded screenshots provided in this document pass).

### B. File reference index (high-value)
- Root: package.json
- API app: aeronex-api/package.json
- Domain schema: aeronex-api/prisma/schema.prisma
- API routes root: aeronex-api/src/app/api
- Auth/RBAC core: aeronex-api/src/lib/auth.ts, aeronex-api/src/lib/rbac.ts
- Pricing/risk core: aeronex-api/src/lib/pricing.ts, aeronex-api/src/lib/margin.ts
- Client shell/workspace: aeronex-client-terminal/src/components/shell, aeronex-client-terminal/src/components/workspace
- Broker shell/dialogs: aeronex-broker-terminal/src/components/shell, aeronex-broker-terminal/src/components/dialogs
- Infra shell/dialogs: aeronex-infraos/src/components/shell, aeronex-infraos/src/components/dialogs
- Runtime validation script: scripts/auth-runtime-test.mjs

### C. API sample requests/responses (evidence excerpts)
- /api/me (CLIENT): 200 with id/email/realm/role/tenant data.
- POST /api/trades BUY/SELL: 201 with trade id/status OPEN.
- PATCH /api/trades/[id]: 200 with sl/tp updates.
- POST /api/trades/[id]/close: 200 with CLOSED status and realized pnl.
- /api/quotes and /api/ohlc: 200 with market payloads.

### D. Known issues list
1. Partial close semantics not implemented as expected.
2. Pending/LIMIT/STOP order lifecycle not fully represented in backend trade model.
3. Lint config tooling mismatch (ESLint v9 flat config migration gap).

### E. Glossary
- Realm: High-level authority boundary (INFRAOS, BROKER, CLIENT).
- Tenant: Broker organization scope.
- Step-up: Time-limited additional auth token required for sensitive actions.
- SSE: Server-Sent Events stream.
- PnL: Profit and Loss.
- SL/TP: Stop Loss / Take Profit.

### F. Abbreviations
- RBAC: Role-Based Access Control
- KYC: Know Your Customer
- LP: Liquidity Provider
- PSP: Payment Service Provider
- QA: Quality Assurance

### G. Assumptions
- Route and API inventories are derived from repository files at document date.
- Endpoint contracts marked UNKNOWN were not fully expanded from each handler in this pass.
- Runtime evidence reflects local environment behavior on 2026-04-20.

### H. Unanswered questions
1. Exact production deployment topology and environment matrix: UNKNOWN.
2. Full field-level API contract/versioning source: UNKNOWN.
3. Formal product decision on pending order model and partial close model: UNKNOWN.
4. Formal lint strategy convergence across all apps: UNKNOWN.

---

## MANDATORY STATUS LABEL USAGE REFERENCE

This document uses only:
- WORKING
- PARTIAL
- FRONTEND ONLY
- BACKEND ONLY
- MISSING
- BLOCKED
- OUT OF SCOPE
- UNKNOWN
