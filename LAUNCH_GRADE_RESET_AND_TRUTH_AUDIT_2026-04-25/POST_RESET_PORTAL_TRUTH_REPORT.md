# Post-Reset Portal Truth Report
**Probed:** 2026-04-24T21:59Z
**Live runtime:** PM2 confirms 4 processes online — `aeronex-api` (4103), `aeronex-broker` (4100), `aeronex-client` (4101), `aeronex-infraos` (4102). All 4 ports return HTTP 200; `GET /api/health` returns `{"ok":true,"ts":"2026-04-24T21:59:16.525Z"}`.

Verdict legend: REAL AND CORRECT · EMPTY AND CORRECT · STALE / MISLEADING

## InfraOS — http://localhost:4102

| Screen / panel                          | Backing API                                  | Live data observed                       | Verdict |
|-----------------------------------------|-----------------------------------------------|------------------------------------------|---------|
| Tenants                                 | `/api/tenants`                                | 1 row: BRK-1001 LIVE                     | REAL AND CORRECT |
| Feed Providers list                     | `/api/feed-providers`                         | 6 rows; only FP-TD1 RUNNING; rest UNKNOWN | REAL AND CORRECT |
| Feed Provider runtime metrics           | provider table fields                         | All zeros (no synthetic noise)           | REAL AND CORRECT |
| Tenant Feed Bindings                    | `/api/tenants/[id]/feed-bindings`             | 1: BRK-1001 → FP-TD1                     | REAL AND CORRECT |
| Liquidity Providers                     | `/api/lps`                                    | 6 rows; orphans removed                  | REAL AND CORRECT |
| Tenant LP Bindings                      | `/api/tenants/[id]/lp-bindings`               | 1: BRK-1001 → LP-01                      | REAL AND CORRECT |
| Incidents                               | `/api/incidents`                              | 0                                        | EMPTY AND CORRECT |
| Audit log                               | `/api/audit`                                  | 0                                        | EMPTY AND CORRECT |
| Login events                            | `/api/login-events`                           | 9 (post-reset auth probes only)          | REAL AND CORRECT |
| Symbols                                 | `/api/symbols`                                | 17 ACTIVE                                | REAL AND CORRECT |
| System / SMTP / PSP / Branding config   | `/api/config/*`                               | unchanged                                | REAL AND CORRECT |
| Plans                                   | `/api/plans`                                  | unchanged                                | REAL AND CORRECT |
| Services dashboard — `state` column     | `/api/services` derived (DB ping + provider/LP states + open incidents) | live signals | REAL AND CORRECT |
| Services dashboard — `uptime30` column  | `aeronex-api/src/app/api/services/route.ts` literals | 99.70–99.99 hardcoded constants | **STALE / MISLEADING — flagged cosmetic placeholder** |
| Health                                  | `/api/health`                                 | `{ ok: true, ... }`                      | REAL AND CORRECT |

## Broker OS — http://localhost:4100

| Screen / panel             | Backing API                              | Live data observed                | Verdict |
|----------------------------|-------------------------------------------|-----------------------------------|---------|
| Header (broker / tenant)   | `/api/me`, `/api/tenants/[me]`            | BRK-1001 LIVE                     | REAL AND CORRECT |
| Dashboard KPIs             | `/api/dashboard`                          | 0 trades / 0 deposits / 0 tickets | EMPTY AND CORRECT |
| Clients list               | `/api/clients`                            | 8 rows on BRK-1001                | REAL AND CORRECT |
| KYC queue                  | `/api/clients/[id]/kyc`                   | 0                                 | EMPTY AND CORRECT |
| Accounts                   | `/api/accounts`                           | 3 rows; balance/equity/freeMargin = 0 | REAL AND CORRECT |
| Trades — open / history    | `/api/trades`                             | 0 / 0                             | EMPTY AND CORRECT |
| Finance (deposits/withdrawals/transfers/transactions) | `/api/money/*` | 0 / 0 / 0 / 0           | EMPTY AND CORRECT |
| Invoices                   | `/api/invoices`                           | 0                                 | EMPTY AND CORRECT |
| Tickets                    | `/api/tickets`                            | 0                                 | EMPTY AND CORRECT |
| Notices                    | `/api/notices`                            | 0                                 | EMPTY AND CORRECT |
| Symbols / quotes / OHLC    | `/api/symbols`, `/api/quotes`, `/api/ohlc` | 17 symbols; live Twelve Data feed | REAL AND CORRECT |
| Risk policy                | `/api/risk/policy`                        | unchanged                         | REAL AND CORRECT |
| Login events (broker)      | `/api/login-events`                       | post-reset only                   | REAL AND CORRECT |

## Client Terminal — http://localhost:4101

| Screen / panel                              | Backing API                          | Live data observed                       | Verdict |
|---------------------------------------------|---------------------------------------|------------------------------------------|---------|
| Account header (balance/equity/freeMargin)  | `/api/me`, `/api/accounts/[id]`       | 0 / 0 / 0; marginLevel null              | REAL AND CORRECT |
| Open trades                                 | `/api/trades?status=OPEN`             | 0                                        | EMPTY AND CORRECT |
| Trade history                               | `/api/trades?status=CLOSED`           | 0                                        | EMPTY AND CORRECT |
| Deposits / withdrawals                      | `/api/money/*`                        | 0                                        | EMPTY AND CORRECT |
| Watchlist                                   | `/api/watchlists`                     | 0                                        | EMPTY AND CORRECT |
| Symbols                                     | `/api/symbols`                        | 17 rows                                  | REAL AND CORRECT |
| Quotes / chart (Twelve Data)                | `/api/quotes/stream`, `/api/ohlc`     | live ticks via FP-TD1 binding            | REAL AND CORRECT |
| Notices                                     | `/api/notices`                        | 0                                        | EMPTY AND CORRECT |
| Tickets                                     | `/api/tickets`                        | 0                                        | EMPTY AND CORRECT |
| KYC banner                                  | `/api/clients/me/kyc`                 | per-user state (no submissions)          | EMPTY AND CORRECT |

## Confirmation Statements
- ✅ No stale demo trades remain anywhere.
- ✅ No stale incidents remain anywhere.
- ✅ No fake uptime metrics remain on Feed Providers (all zero / honest UNKNOWN).
- ⚠ One cosmetic placeholder remains: `uptime30` constants in `services/route.ts` for the InfraOS Services widget. Explicitly flagged here and in [PORTAL_TRUTHFULNESS_AUDIT.md](PORTAL_TRUTHFULNESS_AUDIT.md). Does not drive any decision.
