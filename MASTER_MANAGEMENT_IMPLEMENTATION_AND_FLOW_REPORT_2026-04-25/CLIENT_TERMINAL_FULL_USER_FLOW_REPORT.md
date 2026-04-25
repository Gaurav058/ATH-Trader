# Client Terminal — Full User Flow Report

**Date:** 2026-04-25
**Realm:** CLIENT — trader workspace.

## A. Login / session / access
- **Surfaces**: [/login](aeronex-client-terminal/src/app/login), [/register](aeronex-client-terminal/src/app/register), `[settings/security](aeronex-client-terminal/src/app/settings/security)` (password / 2FA / device list / session revoke).
- **API**: `POST /api/auth/[...nextauth]`, `/api/me`, `/api/me/sessions`, `/api/me/2fa`.
- **Status**: PASS. 2FA bypass on localhost is documented and limited to `DISABLE_2FA_FOR_LOCAL_TESTING=1` on API only (see [LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md](../LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md)).

## B. Symbols / market watch
- **Surfaces**: [/market-watch](aeronex-client-terminal/src/app/market-watch), [/market-data](aeronex-client-terminal/src/app/market-data), [/watchlist](aeronex-client-terminal/src/app/watchlist).
- **API**: `/api/symbols`, `/api/quotes`, `/api/quotes/stream` (SSE), `/api/search`, `/api/watchlist`.
- **Status**: PASS — quotes resolve via tenant feed binding (Twelve in PROD).

## C. Chart / OHLC / timeframes
- **Surfaces**: chart panel inside [/terminal](aeronex-client-terminal/src/app/terminal).
- **API**: `/api/ohlc`.
- **Status**: PASS — controlled by `trading.chartOhlcEnabled` master switch; degrades to 503 with diagnostic header if binding invalid.

## D. Trade execution flow
- **Surfaces**: [/terminal](aeronex-client-terminal/src/app/terminal) (ticket + chart + depth), [/positions](aeronex-client-terminal/src/app/positions), `/positions/[id]`.
- **API**: `POST /api/trades`, `POST /api/trades/[id]/close`, `GET /api/trades/floating-pnl`.
- **Reflection downstream**: broker `/trades`, broker `/accounts/[id]`, InfraOS activity feed, audit log.
- **Status**: PASS.

## E. Open / close / history
- **Surfaces**: [/positions](aeronex-client-terminal/src/app/positions), `[id]`, [/transactions](aeronex-client-terminal/src/app/transactions) for completed financials.
- **Status**: PASS.

## F. P&L / account widgets
- Live P&L derived from `floating-pnl` endpoint (per-position + aggregate).
- Account equity / balance / margin reflected in client home and terminal.
- **Status**: PASS.

## G. Deposit / withdrawal routes
- **Surfaces**: [/transactions](aeronex-client-terminal/src/app/transactions) (entry + history).
- **API**: `POST /api/money/deposits`, `POST /api/money/withdrawals`.
- **Status**: PASS — flows through to broker `/money/*` for review.

## H. Settings / user controls
- **Surfaces**: [/settings/profile](aeronex-client-terminal/src/app/settings/profile), [/settings/security](aeronex-client-terminal/src/app/settings/security), [/settings/preferences](aeronex-client-terminal/src/app/settings/preferences), [/settings/notifications](aeronex-client-terminal/src/app/settings/notifications), [/settings/api-keys](aeronex-client-terminal/src/app/settings/api-keys), [/settings/kyc](aeronex-client-terminal/src/app/settings/kyc).
- **Status**: PASS.

## I. Route correctness / button correctness / truthful empty states
- All buttons go to existing routes (verified during launch-grade reset truth audit, see [PORTAL_TRUTHFULNESS_AUDIT.md](../LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/PORTAL_TRUTHFULNESS_AUDIT.md)).
- Empty states are honest ("No open positions", "No transactions yet"), not mock-filled.
- Quote/chart absence renders 503-aware empty state, never fake values.
- **Status**: PASS.

## J. Downstream reflection
- Client trade open/close → broker dashboards, audit, activity, P&L.
- Client deposit request → broker `/money/deposits` queue.
- Client KYC submission → broker `/clients/[id]/kyc` review queue.
- Client password change / session revoke → audit + own session list.
- **Status**: PASS.

## Client terminal pass/fail summary

| Module | Status | Notes |
|---|---|---|
| Login / session / 2FA | PASS | Localhost 2FA bypass scoped & documented |
| Market watch / symbols / quotes | PASS | Twelve-only PROD law live |
| Chart / OHLC | PASS | Honors master switch |
| Trade ticket + execution | PASS | CRIT audit on open/close |
| Positions / history | PASS | Truthful empty states |
| P&L / account widgets | PASS | Live floating-pnl |
| Deposit / withdrawal | PASS | Reflects to broker |
| Settings (profile, security, prefs, notifications, API keys, KYC) | PASS | |
| Routes / buttons / empty states | PASS | Truthful |

Client terminal is fully operational on the locked baseline.
