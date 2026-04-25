# Portal Truthfulness Audit
**Question for every panel:** "Is what's on the screen real, current, and correct after the reset?"
**Verdict legend:** REAL AND CORRECT · REAL BUT STALE · MISLEADING (FAKE/SYNTHETIC) · EMPTY AND CORRECT

## InfraOS (http://localhost:4102)

| Panel / Widget                                | Source                                  | Verdict | Notes |
|-----------------------------------------------|------------------------------------------|---------|-------|
| Header — current user / realm                 | `/api/me`                                | REAL AND CORRECT | |
| Tenants page                                  | `/api/tenants`                           | REAL AND CORRECT | 1 tenant: BRK-1001 LIVE |
| Tenant detail — feed bindings                 | `/api/tenants/[id]/feed-bindings`        | REAL AND CORRECT | `BRK-1001 → FP-TD1` |
| Tenant detail — LP bindings                   | `/api/tenants/[id]/lp-bindings`          | REAL AND CORRECT | `BRK-1001 → LP-01` |
| Feed providers — registry list                | `/api/feed-providers`                    | REAL AND CORRECT | 6 rows |
| Feed providers — telemetry (latency/uptime/symbols/quality) | DB `FeedProvider` row | REAL AND CORRECT | Synthetic noise zeroed; only Twelve Data has live runtime |
| Feed provider — connection test status        | `/api/feed-providers/[id]/connection-test` + `lastConnectionTestAt/Status/Detail` | REAL AND CORRECT | Stamped on demand only |
| LP registry                                   | `/api/lps`                               | REAL AND CORRECT | 6 rows; orphan test/audit LPs removed |
| Incidents — list                              | `/api/incidents`                         | EMPTY AND CORRECT | 0 incidents |
| Audit log                                     | `/api/audit`                             | EMPTY AND CORRECT | 0 entries |
| Login events                                  | `/api/login-events`                      | EMPTY AND CORRECT | Cleared |
| Symbol master                                 | `/api/symbols`                           | REAL AND CORRECT | 17 ACTIVE |
| System / SMTP / PSP / Branding config         | `/api/config/*`                          | REAL AND CORRECT | Untouched config |
| Plans                                         | `/api/plans`                             | REAL AND CORRECT | |
| **Services dashboard — `state` column**       | `/api/services` derived (DB ping, provider state, LP state, open incidents) | REAL AND CORRECT | Real signals |
| **Services dashboard — `uptime30` column**    | `/api/services` hardcoded constants       | **MISLEADING** | Static literals 99.70–99.99 in `services/route.ts`; not from any monitoring source. Recommended fix: replace with `null` and render `—`. |
| Health endpoint                               | `/api/health`                            | REAL AND CORRECT | DB + Twelve binding + realtime |

## Broker OS (http://localhost:4100)

| Panel / Widget                       | Source                          | Verdict | Notes |
|--------------------------------------|----------------------------------|---------|-------|
| Header — broker / tenant             | `/api/me`, `/api/tenants/[me]`   | REAL AND CORRECT | |
| Dashboard KPIs                       | `/api/dashboard`                 | EMPTY AND CORRECT | All counts → 0 (no trades, deposits, tickets) |
| Clients list / detail                | `/api/clients`                   | REAL AND CORRECT | 8 clients on BRK-1001 |
| KYC queue                            | `/api/clients/[id]/kyc`          | EMPTY AND CORRECT | 0 pending |
| Accounts list                        | `/api/accounts`                  | REAL AND CORRECT | 3 accounts, balances zero |
| Trades — open / history              | `/api/trades`                    | EMPTY AND CORRECT | 0 trades |
| Finance — deposits/withdrawals/transfers | `/api/money/*`               | EMPTY AND CORRECT | 0 movements |
| Invoices                             | `/api/invoices`                  | EMPTY AND CORRECT | |
| Tickets                              | `/api/tickets`                   | EMPTY AND CORRECT | |
| Notices                              | `/api/notices`                   | EMPTY AND CORRECT | |
| Symbols / quotes / OHLC              | `/api/symbols`, `/api/quotes`, `/api/ohlc` | REAL AND CORRECT | Twelve-data backed |
| Risk policy                          | `/api/risk/policy`               | REAL AND CORRECT | |
| Login events (broker scope)          | `/api/login-events`              | EMPTY AND CORRECT | |
| Search                               | `/api/search`                    | REAL AND CORRECT | |

## Client Terminal (http://localhost:4101)

| Panel / Widget               | Source                              | Verdict | Notes |
|------------------------------|--------------------------------------|---------|-------|
| Account header (balance/equity/freeMargin/marginLevel) | `/api/me`, `/api/accounts/[id]` | REAL AND CORRECT | All zero |
| Open trades                  | `/api/trades?status=OPEN`            | EMPTY AND CORRECT | 0 |
| Trade history                | `/api/trades?status=CLOSED`          | EMPTY AND CORRECT | 0 |
| Deposits / withdrawals       | `/api/money/*`                       | EMPTY AND CORRECT | 0 |
| Watchlist                    | `/api/watchlists`                    | EMPTY AND CORRECT | 0 |
| Symbols list                 | `/api/symbols`                       | REAL AND CORRECT | 17 |
| Quotes / chart (Twelve Data) | `/api/quotes/stream`, `/api/ohlc`    | REAL AND CORRECT | Live broker binding |
| Notices                      | `/api/notices`                       | EMPTY AND CORRECT | |
| Tickets                      | `/api/tickets`                       | EMPTY AND CORRECT | |
| KYC status                   | `/api/clients/me/kyc`                | EMPTY AND CORRECT | |

## Synthetic / Misleading Data Found and Resolved

| Finding | Where | Resolution |
|---------|-------|------------|
| Demo trades / open positions on launch tenant | DB `Trade` (57) | DELETED |
| Demo deposits / withdrawals / transfers / transactions | DB ledger (92 rows) | DELETED |
| Demo incidents (INC-4409/4410/4411) | DB `Incident` | DELETED |
| Demo audit / login events | DB | DELETED (342 + 659) |
| Demo support tickets / notices / KYC | DB | DELETED |
| Synthetic feed-provider telemetry (5 internal-simulated rows) | DB `FeedProvider` | **NORMALIZED** to zero/UNKNOWN/STANDBY |
| Synthetic balance/equity on `Account` rows | DB `Account` | **NORMALIZED** to 0 |
| Cached stale `Quote` rows (17) | DB | DELETED |
| Orphan `LP-TEST-*` / `LP-AUDIT-*` rows | DB `LiquidityProvider` | DELETED |

## Synthetic / Misleading Data Found and NOT Yet Resolved (flagged)

| Finding | Where | Recommended Fix | Risk |
|---------|-------|-----------------|------|
| Hardcoded `uptime30: 99.xx` constants for 13 services | `aeronex-api/src/app/api/services/route.ts` | Replace literals with `null`, render `—` in InfraOS UI | LOW — cosmetic; does not drive any decision |

## Final Truthfulness Verdict
- **InfraOS:** truthful except for the cosmetic `uptime30` constants flagged above.
- **Broker OS:** truthful — all panels reflect real DB state (mostly empty after reset, which is correct for a launch baseline).
- **Client Terminal:** truthful — empty-state surfaces are honestly empty; market data is real (Twelve Data).
