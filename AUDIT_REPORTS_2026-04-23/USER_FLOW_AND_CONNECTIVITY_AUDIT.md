# USER FLOW AND CONNECTIVITY AUDIT

## Scope

Cross-app user flow realism:
- aeronex-client-terminal
- aeronex-broker-terminal
- aeronex-infraos

## Critical Finding

Status: FAILING

All three terminals still contain broad mock fallback behavior in core user journeys.

This means users can receive apparently functional screens while data may be simulated or stale when API connectivity is degraded.

## Evidence Highlights

Client terminal:
- Market/watchlist views initialize fallback quotes/symbols and keep UI moving with synthetic jitter when API fails.
- Order dialogs and market pages contain fallback symbol/quote logic.

Broker terminal:
- Accounts, open/history trades, reports, risk views, and dashboard use mock data fallbacks.
- Several pages map API data but default to mock datasets when missing.

InfraOS:
- Dashboard, tenant registry/support, feed/lp pages, alerts/activity, health/security pages include mock fallback patterns.
- Some views explicitly display offline mock badges, confirming expected fallback usage in current implementation.

## Connectivity Flow Verdict

- Authentication/session flow: PARTIALLY VERIFIED (runtime login probes succeeded for CLIENT and INFRAOS).
- Live data continuity: FAILING in production-readiness terms due to mock substitution patterns.

## Additional Note: OHLC interval semantics

- API expects tf values: 1m, 5m, 15m, 1h, 4h, 1d, 1w.
- Client UI timeframe labels (M1, M5, etc.) are mapped to API format in chart panel logic.
- Direct M1 API calls return 400 by contract design; mapped UI calls should use 1m and succeed.

## Classification

FAILING

## Required Remediation

1) Disable mock fallback in production mode across all terminals.
2) Replace mock substitution with explicit error-state UX and actionable retry/reconnect flows.
3) Introduce realm-specific end-to-end smoke tests that fail CI when mock paths activate under production profile.
