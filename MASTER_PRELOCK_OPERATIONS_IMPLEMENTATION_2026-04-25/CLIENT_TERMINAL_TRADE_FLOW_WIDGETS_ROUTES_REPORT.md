# 4. Client Terminal — Trade Flow / Widgets / Routes Report

`aeronex-client-terminal/` is the end-user trading surface. No master controls. Tenant-scoped via session.

## C1. Symbols / Market Watch

| Capability             | API                                       | UI                                                                       | State |
|------------------------|-------------------------------------------|--------------------------------------------------------------------------|-------|
| Symbol list            | `GET /api/symbols`                        | [market](aeronex-client-terminal/src/app/market/page.tsx)                | ✅ |
| Live quotes            | `GET /api/quotes` + `GET /api/quotes/stream` (SSE) | market + terminal                                                | ✅ |
| Watchlist (per user)   | `GET/POST /api/watchlist`                 | market + terminal                                                         | ✅ |
| Watchlist add/remove   | `POST/DELETE /api/watchlist/[symbol]`     | market star toggle                                                        | ✅ |
| Search / filter        | client-side; search by code/group         | market                                                                    | ✅ |
| Truthful empty state   | "No symbols / No favorites" cards         | market                                                                    | ✅ |
| Stale quote handling   | `Quote.updatedAt` driven; SSE pushes      | market                                                                    | ✅ |

## C2. Chart / OHLC

| Capability                 | API                            | UI                                                                                       | State |
|----------------------------|--------------------------------|------------------------------------------------------------------------------------------|-------|
| OHLC bars                  | `GET /api/ohlc?symbol=&tf=`    | [terminal](aeronex-client-terminal/src/app/terminal/page.tsx) chart panel                | ✅ |
| Timeframe selector         | tf=1m/5m/15m/1h/4h/1d          | terminal chart panel                                                                      | ✅ |
| Symbol switching           | drives `symbol` param refresh  | terminal                                                                                  | ✅ |
| SSE quote overlay          | `/api/quotes/stream`           | terminal chart                                                                            | ✅ |
| Honest empty/error state   | "No data" card on empty bars   | chart panel                                                                               | ✅ |

## C3. Trade Execution

| Capability                | API                                | UI                                                                | State |
|---------------------------|-------------------------------------|-------------------------------------------------------------------|-------|
| Open order ticket         | terminal `<TradeTicket>` component | terminal                                                           | ✅ |
| BUY / SELL submit         | `POST /api/trades`                  | trade ticket                                                       | ✅ |
| Validate volume / margin  | server-side validation (account leverage, free margin, group policy) | API                          | ✅ |
| Submit response (success/failure) | structured `{ ok, trade } / { error }` | UI toast surfaces both                                       | ✅ |
| Position reflection       | `GET /api/trades?status=OPEN`       | [positions](aeronex-client-terminal/src/app/positions/page.tsx) + terminal bottom panel | ✅ |
| Close trade               | `POST /api/trades/[id]/close`       | positions row → close button                                       | ✅ |
| History update            | `GET /api/trades?status=CLOSED`     | [history](aeronex-client-terminal/src/app/history/page.tsx)        | ✅ |
| No silent failure         | every API path returns explicit error JSON | UI never swallows | ✅ |
| Read-only / FROZEN account | server returns 403 if `Account.status` is READ_ONLY/FROZEN/CLOSED | trade ticket disables, shows reason | ✅ |

## C4. P&L / Account Summary / Trade Widgets

| Widget                        | Data source                        | UI                                                                | State |
|-------------------------------|------------------------------------|-------------------------------------------------------------------|-------|
| Balance                       | `Account.balance`                  | dashboard, terminal status bar                                    | ✅ |
| Equity                        | computed                           | same                                                              | ✅ |
| Used margin                   | computed                           | same                                                              | ✅ |
| Free margin                   | computed                           | same                                                              | ✅ |
| Margin level (%)              | computed                           | same                                                              | ✅ |
| Floating P&L                  | `GET /api/trades/floating-pnl`     | terminal status bar                                               | ✅ |
| Realized P&L                  | sum of CLOSED `Trade.pnl`          | history                                                           | ✅ |
| Positions widget              | open trades list                   | terminal + positions page                                         | ✅ |
| Trade history widget          | closed trades list                 | history page                                                      | ✅ |
| Account summary widget        | account list                       | [accounts](aeronex-client-terminal/src/app/accounts/page.tsx)     | ✅ |
| Truthful zero state           | numeric zeros + "No open positions" copy | every widget                                                | ✅ |

## C5. Deposit / Withdrawal / Wallet

| Capability                | API                                | UI                                                                                   | State |
|---------------------------|-------------------------------------|--------------------------------------------------------------------------------------|-------|
| Deposit form              | `POST /api/money/deposits`          | [funds/deposit](aeronex-client-terminal/src/app/funds/deposit/page.tsx)              | ✅ |
| Deposit status tracker    | `GET /api/money/deposits` (own)     | funds/deposit                                                                         | ✅ |
| Withdrawal form           | `POST /api/money/withdrawals`       | [funds/withdraw](aeronex-client-terminal/src/app/funds/withdraw/page.tsx)            | ✅ |
| Internal transfer         | `POST /api/money/transfers`         | [funds/transfer](aeronex-client-terminal/src/app/funds/transfer/page.tsx)            | ✅ |
| Transaction history       | `GET /api/transactions`             | [funds/history](aeronex-client-terminal/src/app/funds/history/page.tsx) + [transactions](aeronex-client-terminal/src/app/transactions/page.tsx) | ✅ |
| Statements / reports      | grouped transactions render          | [funds/reports](aeronex-client-terminal/src/app/funds/reports/page.tsx)              | ✅ |
| Empty state               | "No transactions yet"                | every funds page                                                                       | ✅ |
| No fake values            | numeric zero + null states honest    | every funds page                                                                       | ✅ |

## C6. Routes & Buttons — Critical Flow Check

| Flow                          | Route                          | State |
|-------------------------------|---------------------------------|-------|
| Login                         | [/login](aeronex-client-terminal/src/app/login/page.tsx) | ✅ |
| Register                      | [/register](aeronex-client-terminal/src/app/register/page.tsx) | ✅ |
| Dashboard                     | `/`                              | ✅ |
| Market watch                  | `/market`                        | ✅ |
| Trading terminal              | `/terminal`                      | ✅ |
| Open positions                | `/positions`                     | ✅ |
| Trade history                 | `/history`                       | ✅ |
| Pending orders                | `/orders`                        | ✅ |
| Account list                  | `/accounts`                      | ✅ |
| Deposit                       | `/funds/deposit`                 | ✅ |
| Withdraw                      | `/funds/withdraw`                | ✅ |
| Transfer                      | `/funds/transfer`                | ✅ |
| Transaction ledger            | `/transactions`                  | ✅ |
| Profile                       | `/settings/profile`              | ✅ — now PATCHable via `/api/me` |
| Preferences                   | `/settings/preferences`          | ✅ |
| Security (2FA, password)      | `/settings/security`             | ✅ |
| Support tickets               | `/support/tickets`               | ✅ |
| Agreement / KYC               | `/agreement`                     | ⚠ partial — formal Agreement model deferred |
| AI help                       | `/ai-help`                       | ✅ |

## Truthful UI Behaviour

- Every list endpoint returns `[]` when empty; UI renders explicit empty-state cards (verified in [aeronex-client-terminal/src/app/positions/page.tsx](aeronex-client-terminal/src/app/positions/page.tsx) and similar).
- No mock numbers — server-side seed data was zeroed in the launch-grade reset; balances/equity/margin all read from real DB rows.
- No dead clicks — every primary button has a wired handler; trade ticket disables itself with a reason badge when account is not ACTIVE.
- Stale-quote detection: status bar shows "stale" tag when `Quote.updatedAt` is older than the configured freshness window.

## Verdict for Client Terminal

**OPERATIONAL.** End-user trading surfaces fully wired against real APIs. The only deferred user-facing item is a formal "trader agreement acceptance" record, which is documented in the gap list of the final report.
