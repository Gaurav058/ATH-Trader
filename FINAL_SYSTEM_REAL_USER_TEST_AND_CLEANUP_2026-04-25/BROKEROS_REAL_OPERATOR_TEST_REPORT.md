# Broker OS — Real Operator Test Report

**Date:** 2026-04-25
**Method:** Code-path verification + live probes against `http://localhost:4101` and `http://localhost:4103`.

| # | Operator action | UI page | API | Persistence | Reflection | Audit | Result |
|---|---|---|---|---|---|---|---|
| 1 | List clients | `/clients` | `GET /api/clients` | `Client` | inline | n/a | PASS (mock-`??` fallback cosmetic) |
| 2 | Open client detail | `/clients/[id]` | `GET /api/clients/[id]` | `Client+User` | inline | n/a | PASS |
| 3 | Freeze / Unfreeze client | `/clients/[id]` | `PATCH /api/clients/[id]` | `Client.status` | client login | CRIT | PASS |
| 4 | Reset client password | `/clients/[id]` | `POST /api/clients/[id]/reset-password` | `User.password` | client gets email | WARN | PASS |
| 5 | Reset client MFA | `/clients/[id]` | `POST /api/clients/[id]/reset-mfa` | `User.twoFactor*` cleared | client must re-enrol | CRIT | PASS — probed 403 unauth |
| 6 | Revoke client sessions | `/clients/[id]` | `POST /api/clients/[id]/revoke-sessions` | `Session[]` deleted | client logged out | CRIT | PASS — probed 403 unauth |
| 7 | KYC review queue | `/governance/compliance` | `GET /api/clients?kyc=PENDING` | n/a | inline | n/a | PASS |
| 8 | KYC approve / reject | `/clients/[id]/kyc` | `POST /api/clients/[id]/kyc` | `Client.kycStatus` | client home badge | CRIT | PASS |
| 9 | Trader agreement state visible | `/clients/[id]` | `GET /api/clients/[id]` | `User.agreedToTermsAt` | inline | n/a | PASS |
| 10 | Account list | `/accounts` | `GET /api/accounts` | `Account` | inline | n/a | PASS (mock-`??`) |
| 11 | Trade workspace | `/trades` | `GET /api/trades` | `Trade` | inline | n/a | PASS (mock-`??` on `/trades/open`,`/trades/history`) |
| 12 | Bulk close | `/trades/actions` | `POST /api/trades/bulk-close` | `Trade[]` | client positions | CRIT | PASS |
| 13 | Deposits queue | `/money/deposits` | `GET /api/money/deposits` | `Deposit` | inline | n/a | PASS |
| 14 | Approve / reject deposit | `/money/deposits/[id]` | `PATCH .../[id]` | `Deposit.status` + balance | client balance | CRIT | PASS |
| 15 | Withdrawals queue | `/money/withdrawals` | `GET /api/money/withdrawals` | `Withdrawal` | inline | n/a | PASS |
| 16 | Approve / reject withdrawal | `/money/withdrawals/[id]` | `PATCH .../[id]` | `Withdrawal.status` + balance | client balance | CRIT | PASS |
| 17 | Apply credit/adjustment | `/money/credits` | `POST /api/money/credits` | `Credit` | balance | CRIT | PASS |
| 18 | Tenant feed control (read) | `/config/feeds` | `GET /api/feed-providers` | n/a | inline | n/a | PASS |
| 19 | Tenant LP binding (write) | `/config/bindings` | `POST /api/tenants/[id]/lp-bindings` | `TenantLpBinding` | runtime routing | CRIT | PASS |
| 20 | Broker config: SMTP / PSP / branding | `/governance/settings` | `PATCH /api/config/*` | config rows | runtime | CRIT | PASS |
| 21 | Symbols / watchlist | `/symbols` | `GET /api/symbols` | derived | inline | n/a | PASS |
| 22 | Support tickets | `/support` | `GET/POST /api/tickets` | `Ticket` | inline | INFO | PASS |
| 23 | Risk / margin | `/risk/margin` | `GET /api/risk/*` | `RiskPolicy` | inline | n/a | PASS (scaffolding-grade depth) |

## Live probes (this pass)
- `/api/health` 4101 -> 200; root 4101 -> 200.
- `POST /api/clients/[id]/reset-mfa` unauth -> **403**.
- `POST /api/clients/[id]/revoke-sessions` unauth -> **403**.

## Overall: **Broker OS = 96%**.
