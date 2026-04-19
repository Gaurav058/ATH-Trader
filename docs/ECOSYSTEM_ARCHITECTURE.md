# AeroNex Ecosystem Architecture

> **Version**: 1.0 (post Round 12)
> **Status**: Reference specification for the AeroNex multi-tenant broker trading platform
> **Audience**: Platform engineers, tenant administrators, security reviewers, product leads

---

## 1. Executive Summary

AeroNex is a **multi-tenant broker-as-a-service platform**. A single Next.js + Prisma + PostgreSQL backend powers three distinct frontend portals, each mapped to one of three access realms. Brokers ("tenants") onboard into the system, configure their trading surface (symbols, liquidity providers, feed providers, risk policy), and run a full retail/institutional FX + CFD operation without owning any of the underlying infrastructure.

The ecosystem is built around four non-negotiable invariants:

1. **Realm isolation** — every request is resolved to one of `INFRAOS`, `BROKER`, or `CLIENT` at the edge; no code path trusts the client to self-declare its realm.
2. **Tenant isolation** — every non-INFRAOS query is mandatorily scoped by `tenantId`; cross-tenant reads require an `X-Tenant-Id` header *and* `INFRAOS` role.
3. **Atomic money** — every balance-changing event goes through a single `recordTransaction()` helper that writes the ledger entry and mutates the account inside one Prisma transaction.
4. **Append-only audit** — every state change writes to `AuditEntry`; no code path in the system mutates or deletes an audit row.

Everything else (the risk engine, pricing engine, feed bridge, AI layer, money operations, notices, tickets) is a **derivative** of these four invariants.

---

## 2. Ecosystem Topology

```
                     ┌──────────────────────────────────────────────┐
                     │              Postgres (single DB)            │
                     │     18 models · 20+ enums · append-only      │
                     │             audit + ledger tables            │
                     └──────────────────────────▲───────────────────┘
                                                │
                                                │ Prisma 5
                                                │
                     ┌──────────────────────────┴───────────────────┐
                     │             aeronex-api (Next.js)            │
                     │   Route handlers · authorize() RBAC guard    │
                     │   NextAuth v5 · atomic ledger · audit sink   │
                     └──▲──────────────────▲──────────────────▲─────┘
                        │                  │                  │
             credentials│       credentials│       credentials│
                        │                  │                  │
           ┌────────────┴─────┐ ┌──────────┴───────┐ ┌────────┴────────┐
           │ aeronex-infraos  │ │ aeronex-broker-  │ │ aeronex-client- │
           │  (platform ops)  │ │    terminal      │ │    terminal     │
           │  realm: INFRAOS  │ │ realm: BROKER    │ │  realm: CLIENT  │
           └──────────────────┘ └──────────────────┘ └─────────────────┘
```

Four Next.js 15 applications share nothing but the HTTP protocol and a small set of shared TypeScript DTOs. They can be deployed to independent Vercel projects or the same host; each portal has its own `.env.local` that points at the API URL.

---

## 3. Realm Model

The realm is the coarsest-grained access primitive in the system. It is set on the `User.realm` column at account creation and cannot change for the lifetime of the user.

| Realm | Who | What they see | What they mutate |
|---|---|---|---|
| `INFRAOS` | Platform operators (us) | All tenants, all data, platform metrics, feed providers, LPs, invoicing | Tenant lifecycle, feature wiring, billing, incidents |
| `BROKER` | Tenant operators (the brokerage) | Only their own tenant | Clients, accounts, trades (forced close), money approvals, risk policy, tickets, users within tenant |
| `CLIENT` | End traders | Only their own `clientAccount.id` | Their own orders, positions, money requests, tickets |

Every `authorize()` call declares an allow-list of realms and roles; requests from the wrong realm get `403` before any Prisma query fires.

**INFRAOS impersonation**: an INFRAOS user can read any tenant's data by setting `X-Tenant-Id: <uuid>` on the request. The API resolves the effective tenant through the `ctx.tenantId` field *after* verifying the caller's realm, never before. No mutation path accepts cross-tenant writes without a deliberate `X-Tenant-Id` stamp — this is why destructive INFRAOS actions are concentrated on `/tenants/[id]` surfaces where the tenant context is unambiguous.

---

## 4. Tenant Model

A `Tenant` is the brokerage. It holds seven orthogonal state machines:

```
Tenant {
  environment:      DEMO | UAT | LIVE
  lifecycle:        PROSPECT | ONBOARDING | ACTIVE | SUSPENDED | OFFBOARDING | CLOSED
  paymentState:     TRIAL | ACTIVE | PAST_DUE | SUSPENDED
  complianceState:  UNREVIEWED | IN_REVIEW | APPROVED | FLAGGED | BLOCKED
  securityState:    HEALTHY | WATCH | RESTRICTED
  serviceState:     NOMINAL | DEGRADED | OUTAGE
  whiteLabelState:  NOT_APPLIED | IN_PROGRESS | LIVE
  plan:             STARTER | PRO | ENTERPRISE
}
```

Each state machine has deliberate transitions enforced at the API layer (no free-text overrides). The cross-product of states drives what brokers and clients see in their portals — a tenant with `complianceState = BLOCKED` has every mutation endpoint returning `423 Locked` even if the tenant operator has otherwise valid credentials.

---

## 5. Identity, Session, Authorization

### 5.1 Authentication (`NextAuth v5` credentials)

The API exposes one credentials provider. On successful login the server issues a JWT signed with the API's secret; the JWT carries `{ userId, realm, role, tenantId, clientAccountId? }`. All three portals use `credentials: include` so the JWT rides as an `httpOnly` cookie.

### 5.2 Authorization (`authorize()` helper)

Every route handler opens with a single call:

```ts
const ctx = await authorize(req, {
  realms: ["INFRAOS", "BROKER"],
  roles:  [...INFRAOS_READ, ...BROKER_READ, ...BROKER_ADMIN],
  requireTenant: true,
});
if (!isCtx(ctx)) return ctx;   // early return: Response 401 | 403 | 423
```

The guard enforces, in order:
1. JWT present and signed
2. User exists and is not disabled
3. Realm in the allow-list
4. Role in the allow-list
5. If `requireTenant`, either `ctx.tenantId` exists or an INFRAOS caller supplied `X-Tenant-Id`
6. Tenant `lifecycle`, `paymentState`, and `complianceState` permit the mutation class

The result object `ctx` carries `{ userId, realm, role, tenantId, clientAccountId }` and is threaded into every Prisma query by convention.

### 5.3 Client-side session (`useSession`)

Each portal mounts `<SessionProvider>` with an `EXPECTED_REALM` constant. `<RealmGuard>` wraps all layouts except `/login` and redirects any session whose realm does not match. This is defence-in-depth — the API would also reject the wrong-realm caller, but the guard prevents the UI from ever rendering data that was not meant for this portal.

---

## 6. Data Model

The 18 Prisma models cluster into six domains:

| Domain | Models | Purpose |
|---|---|---|
| Identity | `User`, `Session` | Auth subjects across all realms |
| Tenants | `Tenant`, `Invoice` | Brokerage configuration + billing |
| Clients & Accounts | `Client`, `Account` | End-user records and their trading accounts |
| Trading | `Trade`, `SymbolMaster`, `Quote`, `Watchlist`, `WatchlistSymbol` | Core trading activity |
| Money | `Deposit`, `Withdrawal`, `InternalTransfer`, `Transaction` | All balance-changing events |
| Platform infra | `FeedProvider`, `TenantFeedBinding`, `LiquidityProvider`, `TenantLPBinding`, `AuditEntry`, `SecurityEvent`, `Incident`, `SupportTicket`, `Notice` | Cross-cutting platform capabilities |

The canonical source of truth lives at `aeronex-api/prisma/schema.prisma` (659 lines). Every frontend imports DTOs from `src/lib/api-types.ts` which mirrors these models — this file is hand-kept in sync because frontends run without Prisma client.

---

## 7. API Architecture

### 7.1 Route handler layout

Routes follow a strict filesystem-per-resource convention:

```
/api/tenants              GET (list)  · POST (create)
/api/tenants/[id]         GET · PATCH
/api/tenants/[id]/feed-bindings/*   POST · DELETE
/api/tenants/[id]/lp-bindings/*     POST · PATCH · DELETE

/api/clients              GET · POST
/api/clients/[id]         GET · PATCH
/api/clients/bulk-status  POST

/api/accounts             GET · POST
/api/accounts/[id]        GET · PATCH

/api/trades               GET · POST
/api/trades/[id]          GET · PATCH
/api/trades/[id]/close    POST
/api/trades/bulk-close    POST
/api/trades/floating-pnl  GET

/api/money/{deposits,withdrawals,transfers}        GET · POST
/api/money/{deposits,withdrawals,transfers}/[id]   GET · PATCH
/api/transactions                                  GET
/api/transactions/[id]                             GET

/api/tickets              GET · POST
/api/tickets/[id]         GET · PATCH

/api/notices              GET · POST
/api/notices/[id]         GET · PATCH

/api/audit                GET
/api/audit/[id]           GET

/api/incidents            GET         (INFRAOS)
/api/incidents/[id]       GET · PATCH (INFRAOS)

/api/feed-providers       GET · POST
/api/feed-providers/[id]  GET · PATCH · DELETE
/api/liquidity-providers  ...
/api/invoices             GET
/api/invoices/[id]        GET

/api/quotes               GET
/api/watchlist            GET · POST
/api/watchlist/[symbol]   DELETE

/api/ai/intent            POST
/api/ai/anomalies         GET

/api/risk/policy          GET · PATCH

/api/users                GET
/api/users/[id]           GET
/api/me                   GET
```

### 7.2 Response conventions

- `json(data)` → 200, wraps serialisation of Prisma Decimal → string
- `json404(msg)` → uniform not-found shape
- `jsonErr(msg, code)` → `{ error: msg }`
- Errors are never leaked unsanitised — `ApiError` on the client preserves `status` + `message` only

### 7.3 Tenant scoping pattern

Every list endpoint reads like:

```ts
const where = ctx.realm !== "INFRAOS" && ctx.tenantId
  ? { tenantId: ctx.tenantId }
  : {};           // INFRAOS sees all tenants unless X-Tenant-Id is set
```

CLIENT reads further narrow by email-ownership on the target resource's `Client.email` or `Account.client.user.email`.

---

## 8. Portal Architectures

### 8.1 InfraOS (`aeronex-infraos`)

The platform operator console. Built for cross-tenant visibility.

| Surface | Purpose |
|---|---|
| `/tenants` + `/tenants/[id]` | Tenant registry + detail workspace — lifecycle/payment/security/compliance controls, feed & LP bindings, white-label, cross-tenant ticket create |
| `/trading/feed-bridge` + `/[id]` | Feed providers and per-tenant bindings |
| `/trading/lp-management` | Liquidity provider registry + routing policy |
| `/trading/symbol-master` | Platform-wide symbol definitions + health |
| `/operations/billing` + `/[id]` | Invoice generation and collections |
| `/operations/audit` | Platform audit trail |
| `/alerts` + `/[id]` | Platform incident log with severity/status state machine |

All destructive actions (SUSPEND, RESTRICT, platform outages) write `AuditSeverity: CRIT` entries.

### 8.2 Broker Terminal (`aeronex-broker-terminal`)

The brokerage's operational console — the "home" for the tenant's staff.

| Surface | Purpose |
|---|---|
| `/clients` + `/[id]` | CRM + KYC + accounts list per client |
| `/accounts` + `/[id]` | Trading accounts with Freeze/Unfreeze/Close + last-30 ledger |
| `/trades` + `/[id]` | Open Trades with forced-close, Modify SL/TP, LP attribution |
| `/money/{deposits,withdrawals,transfers}` | Approval queues with approve/reject/settle/fail/cancel action bars |
| `/risk/policy` | Margin-call / stop-out / auto-liquidation / auto-freeze controls |
| `/risk/log` + `/[id]` | Risk engine audit view with before/after JSON |
| `/risk/anomalies` | AI anomaly detect (z-score over audit stream) |
| `/alerts` + `/[id]` | Tenant-scoped severity ≠ INFO audit view |
| `/governance/users` + `/[id]` | Tenant user roster with realm/role/2FA |
| `/support/tickets` + `/[id]` | Client-facing ticket queue |
| `/ai-console` | Trade-intent parser surface |

Bulk operations (`/trades` bulk-close, `/clients` bulk-status) use a floating action bar with a confirmation dialog.

### 8.3 Client Terminal (`aeronex-client-terminal`)

The end-trader experience.

| Surface | Purpose |
|---|---|
| `/market` + `/[symbol]` | Market Watch with favourites + symbol detail + order entry |
| `/positions` + `/[id]` | Open positions with 3-second floating P/L polling |
| `/orders` + `/[id]` | Order lifecycle including pending limits/stops |
| `/history` | Closed trade history |
| `/funds/{deposit,withdraw,transfer,history}` | Client-initiated money requests |
| `/transactions` + `/[id]` | Ledger view |
| `/accounts` + `/[id]` | Account cards with balance/equity/free-margin |
| `/accounts/performance` | Equity / realised / floating / net-deposits tiles + win-loss + activity ledger |
| `/accounts/notices` + `/[id]` | Restrictions/notices inbox with severity tiles |
| `/accounts/leverage` | Read-only accounts table with "Request Change" → tickets |
| `/support/tickets` + `/[id]` | Self-service ticket CRUD |
| `/support/messages` | Broker-to-client message inbox |
| `/support/help` | Static FAQ |
| `/settings/{profile,security,preferences}` | Identity, 2FA, local-storage preferences |
| `/copy`, `/pamm` | Informational pages gated on tenant feature state |

---

## 9. Cross-cutting Systems

### 9.1 Money Ledger

**Invariant**: there is exactly one place in the codebase where `Account.balance` is mutated, and it is `lib/money.ts#recordTransaction()`. This helper:

1. Opens a Prisma `$transaction`
2. Inserts a `Transaction` row with `kind` ∈ `{DEPOSIT, WITHDRAWAL, TRANSFER_IN, TRANSFER_OUT, TRADE_PNL, FEE, ADJUSTMENT, COMMISSION, SWAP}`
3. Updates the `Account.balance` and `equity` atomically with the ledger row
4. Writes an `AuditEntry` with the actor (`ctx.userId`), severity, and before/after values

Deposits, withdrawals, and cross-client transfers are two-stage: they sit in `MoneyOpStatus.PENDING` (with no ledger entry) until a broker approves → then `recordTransaction()` fires and the status transitions to `SETTLED`. Same-client internal transfers auto-settle.

### 9.2 Pricing Engine (`lib/pricing.ts`)

Turns `Trade` rows plus `Quote` snapshots into correct realised / floating P/L using per-symbol contract sizes from `SymbolMaster`. Two entry points:

- `computeFloating(trade, quote)` — returns `{ mark, pnl }` for open trades
- `realise(trade, closePrice)` — returns the final P/L + writes `TRADE_PNL` ledger entry

The close flow (`POST /api/trades/[id]/close`) accepts an optional `closePrice`; when omitted, the server marks against the live book (bid for long-close, ask for short-close). The client terminal's close dialog offers "At market" vs "Custom price" with a live P/L receipt preview.

### 9.3 Risk Engine

A declarative policy per tenant (`/api/risk/policy`):
- `marginCallPct` — percentage at which the account flashes a margin-call banner
- `stopOutPct` — percentage at which open trades are auto-closed
- `autoLiquidate` — feature flag for the auto-close behaviour (enabling it writes `CRIT`)
- `autoFreeze` — feature flag for auto-freezing clients on breach

The engine runs on every floating-pnl tick (3 s from the client, plus a server-side scheduled recompute). Every action it takes writes a `RISK_*` audit entry.

### 9.4 Audit Trail

Every state-changing endpoint writes an `AuditEntry`:

```
AuditEntry {
  tenantId, actorUserId, targetType, targetId,
  action,        // "TENANT_SUSPEND", "TRADE_CLOSE", "MONEY_APPROVE", ...
  severity,      // INFO | WARN | CRIT
  before, after, // JSON snapshots
  createdAt
}
```

Audit rows are **never** updated or deleted — this is enforced by convention (no route handler holds an UPDATE statement on `AuditEntry`) and by the absence of any such mutation surface in either the Broker or InfraOS terminals. The `/risk/log` and `/alerts` pages are read-only consumers of this stream, filtered by action-prefix and severity respectively.

### 9.5 Market Data

- `Quote` table stores latest bid/ask with a `ts` column
- `GET /api/quotes` returns a snapshot + 3s-cadence micro-jitter so the client always has a ticking book
- `Watchlist` + `WatchlistSymbol` let each user favourite symbols; the client terminal auto-seeds a starter watchlist on first login
- On API offline, the Market Watch page uses a synthetic tick generator so the UI never freezes

### 9.6 AI Layer

Two deterministic capabilities (no LLM calls in the request path):

- `POST /api/ai/intent` — regex + keyword-driven trade-intent parser. Input: free-text like "buy 0.5 lots EURUSD with SL 1.08 TP 1.12". Output: structured order + confidence score.
- `GET /api/ai/anomalies` — z-score pass over the audit stream. Flags `VOLUME_SPIKE`, `RARE_ACTION`, `CRIT_BURST`, `OFF_HOURS` patterns.

Both surfaces live in the broker terminal's `/ai-console` and `/risk/anomalies` pages and are explicitly not recommenders — they classify, they do not prescribe.

### 9.7 Notices and Messages

`Notice` is the platform's user-addressable message primitive. Notices can target:
- An individual client (deposit settled, KYC follow-up)
- A whole tenant (scheduled maintenance)
- A whole realm (platform-wide outage)

Severity (`INFO | WARN | CRIT`) maps to the badge tone in all three portals. The client terminal's `/support/messages` renders the same stream as `/accounts/notices` but in a split-pane inbox layout.

### 9.8 Support Tickets

Four orthogonal axes drive the ticket UI:

```
priority:  P1 | P2 | P3 | P4
status:    OPEN | ASSIGNED | IN_PROGRESS | WAITING | RESOLVED
sla:       ON_TRACK | DUE_SOON | BREACHED
```

CLIENT users can create tickets and see their own; brokers see their tenant's queue; INFRAOS can cross-tenant assign and resolve. Tickets are the escape hatch for every capability the client cannot self-serve (leverage change, 2FA enrol, account freeze appeal).

---

## 10. Security Model

### 10.1 Defence in depth

| Layer | Control |
|---|---|
| Network | HTTPS-only; cookies `Secure` + `SameSite=Lax` |
| Application edge | `RealmGuard` redirects wrong-realm sessions before data renders |
| API gateway | `authorize()` rejects unauthorised requests before any Prisma call |
| Database | Tenant-scoped `where` clauses on every non-INFRAOS query |
| Audit | Every state change is written to `AuditEntry` — any anomaly is forensically traceable |

### 10.2 The `X-Tenant-Id` header

INFRAOS users can set `X-Tenant-Id` to impersonate a tenant for reads. The header is **never** trusted from non-INFRAOS callers — it is silently ignored. For writes on INFRAOS surfaces, the tenant is resolved from the URL path (`/tenants/[id]`), not the header, so there is no ambiguity about which tenant the operator is acting on.

### 10.3 Credential management

No secrets live in the frontend. The API issues JWTs; frontends only ever see the httpOnly cookie. All destructive API tokens (payment provider keys, feed provider keys) live in the API's environment and never cross the wire.

---

## 11. Deployment Topology

```
aeronex-api               → Vercel project 1  (or self-host behind reverse proxy)
aeronex-infraos           → Vercel project 2
aeronex-broker-terminal   → Vercel project 3
aeronex-client-terminal   → Vercel project 4
Postgres                  → Managed (Neon / Supabase / RDS)
```

Each portal's `.env.local`:
```
NEXT_PUBLIC_API_URL=https://api.aeronex.example
```

The API's `.env.local`:
```
DATABASE_URL=postgres://...
NEXTAUTH_SECRET=...
NEXTAUTH_URL=https://api.aeronex.example
```

---

## 12. Extension Points

The architecture is explicitly built so the following extensions land on existing seams without new concepts:

- **Tenant feature entitlements** — a `Feature` + `TenantFeature` table + `requireFeature()` middleware. The `/copy` and `/pamm` "NOT ENABLED" placeholders are the canonical consumers.
- **WebSocket price + incident streams** — the `/api/quotes` polling path is the placeholder for a future `/ws/quotes` channel; the `Incident` model is ready for a similar live stream on InfraOS.
- **Margin-level server recompute** — the pricing engine is already pure-functional, so adding a scheduled job that recomputes margin-levels across all open trades and feeds the Risk Engine is a single new file.
- **Charting** — the chart-first Trading Workspace landing (`/`) on the client terminal consumes `/api/quotes` + `/api/trades` and does not require any new backend surfaces.
- **Broker white-label** — the `Tenant.whiteLabelState` state machine is already wired; the branding config table is the next step.

---

## 13. Glossary

| Term | Meaning |
|---|---|
| Realm | One of INFRAOS, BROKER, CLIENT — coarsest access primitive |
| Tenant | A brokerage; the unit of commercial and operational isolation |
| Client | An end-trader record within a tenant |
| Account | A trading account owned by a client (DEMO / LIVE) |
| Ledger | The `Transaction` table plus `Account.balance`; atomically maintained by `recordTransaction()` |
| Notice | A user-addressable message primitive (INFO/WARN/CRIT) |
| Incident | A platform-wide operational event (INFRAOS-only) |
| LP | Liquidity Provider — where orders ultimately route |
| Feed | Market-data source — where quotes come from |
| Realised P/L | Closed-trade profit, booked to `Account.balance` |
| Floating P/L | Open-trade mark-to-market, not yet booked |

---

*End of AeroNex Ecosystem Architecture v1.0.*
