# API ROUTE AND GATE AUDIT

## Scope

Backend service: aeronex-api
Inventory artifact: API_INVENTORY.csv

## Route Inventory Summary

- Discovered route handler files: 87
- Guarding model: centralized authorize(...) checks with realm/role/tenant constraints
- Common guard sets observed:
  - INFRAOS_READ / INFRAOS_WRITE
  - BROKER_READ / BROKER_ADMIN
  - CLIENT_TRADER

Note: API_INVENTORY.csv is static-analysis generated and may include false negatives for hasAuthorize in some files. Runtime probes were used to validate critical gate behavior.

## Runtime Gate Evidence

Authenticated probes against http://127.0.0.1:4103:

CLIENT realm (trader@example.com):
- GET /api/quotes?symbols=EURUSD,XAUUSD -> 200
- GET /api/trades -> 200
- GET /api/feed-providers -> 403 (Realm not permitted)

INFRAOS realm (admin@aeronex.io):
- GET /api/feed-providers -> 200
- GET /api/tenants/BRK-1001/feed-bindings -> 200
- GET /api/services -> 200

Assessment: role/realm gating is materially effective for these tested paths.

## Strengths

- Gate checks are consistently applied in many route handlers.
- Tenant scoping is present in high-risk data routes (accounts/trades/clients).
- Unauthorized cross-realm access was blocked in live probe.

## Weaknesses and Risks

- Route governance is broad but not yet fully evidenced by automated route policy tests (matrix not enforced in CI).
- Some routes rely on re-exported handlers, which complicates simple static compliance checks.
- Public-facing auth/register and related routes require strict anti-abuse hardening validation before production.

## Classification

PARTIALLY VERIFIED

## Required Improvements

1) Add route-policy tests in CI
- For each critical route, assert expected 200/401/403 across all realms.

2) Add machine-readable route manifest
- Generate authoritative route->realm/role/tenant policy map from code.

3) Add security regression tests
- Include CSRF, rate-limit, and auth abuse scenarios for auth and onboarding endpoints.
