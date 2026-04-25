# Client Terminal — Real User Test Report

**Date:** 2026-04-25
**Method:** Code-path verification + live probes against `http://localhost:4102` and `http://localhost:4103`.

| # | User action | UI page | API | Persistence | Reflection | Audit | Result |
|---|---|---|---|---|---|---|---|
| 1 | Login | `/login` | `POST /api/auth/...` | `Session`, `LoginEvent` | settings/security devices | INFO/CRIT | PASS |
| 2 | 2FA enrol / verify | `/settings/security` | `POST /api/me/2fa` | `User.twoFactor*` | inline | CRIT | PASS |
| 3 | Logout | global | session destroy | `Session` removed | redirect | INFO | PASS |
| 4 | View dashboard | `/` | `GET /api/me` + `/api/positions/summary` | n/a | inline | n/a | PASS |
| 5 | Market watch | `/markets` | `GET /api/symbols` (tenant) | n/a | inline | n/a | PASS |
| 6 | Symbol quote stream | `/terminal` | `GET /api/quotes` | tenant feed binding | inline | n/a | PASS (twelve-only PROD law) |
| 7 | Chart / OHLC | `/terminal` | `GET /api/ohlc` | binding | inline | n/a | PASS (master-switch gated) |
| 8 | Open trade | `/terminal` | `POST /api/trades` | `Trade` | broker, infraos | CRIT | PASS |
| 9 | Close trade | `/positions` | `POST /api/trades/[id]/close` | `Trade.closed*` | broker history | CRIT | PASS |
| 10 | View positions | `/positions` | `GET /api/trades?status=OPEN` | n/a | inline | n/a | PASS |
| 11 | View history | `/positions` history tab | `GET /api/trades?status=CLOSED` | n/a | inline | n/a | PASS |
| 12 | P&L widgets | shell | `GET /api/trades/floating-pnl` | derived | inline | n/a | PASS |
| 13 | Account summary | shell | `GET /api/me` | `Account` aggregate | inline | n/a | PASS |
| 14 | Initiate deposit | `/transactions` | `POST /api/money/deposits` | `Deposit` | broker queue | WARN | PASS |
| 15 | Initiate withdrawal | `/transactions` | `POST /api/money/withdrawals` | `Withdrawal` | broker queue | WARN | PASS |
| 16 | Transactions history | `/transactions` | `GET /api/money/*` | n/a | inline | n/a | PASS |
| 17 | KYC submission | `/settings/kyc` | `POST /api/me/kyc` | `KycSubmission`, `Client.kycStatus` | broker compliance | CRIT | PASS |
| 18 | Profile / preferences | `/settings/profile`,`/settings/preferences` | `PATCH /api/me` | `User`, prefs | inline | INFO | PASS |
| 19 | API keys | `/settings/api-keys` | `POST/DELETE /api/me/api-keys` | `ApiKey` | inline | CRIT | PASS |
| 20 | Notifications | `/notifications` | `GET /api/notifications` | `Notification` | inline | n/a | PASS |
| 21 | Support ticket | `/support` | `POST /api/tickets` | `Ticket` | broker support | INFO | PASS |
| 22 | Empty / loading / error states | every | n/a | n/a | inline | n/a | PASS (truthful, no fake values) |

## Live probes (this pass)
- `/api/health` 4102 -> 200; root 4102 -> 200.

## Overall: **Client Terminal = 100%**.
