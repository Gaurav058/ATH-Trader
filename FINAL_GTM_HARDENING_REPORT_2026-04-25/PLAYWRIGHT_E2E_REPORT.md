# Playwright E2E Report — v1.0.0-gtm

**Run timestamp:** 2026-04-25 05:25 UTC+04
**Tool:** `@playwright/test` 1.59.1 with Chromium
**Config:** `playwright.config.ts` (workspace root)
**Projects:** `broker` (4100), `client` (4101), `infraos` (4102), `api` (4103)
**Report:** `playwright-report/` (HTML) + `playwright-results.json`

## Totals

| Metric | Value |
| --- | --- |
| Tests discovered | 23 |
| **Passed** | **23** |
| Failed | 0 |
| Flaky | 0 |
| Duration | 11.3 s (4 workers) |

## Coverage matrix

| Area | broker | client | infraos | api |
| --- | :---: | :---: | :---: | :---: |
| Smoke — home/login 2xx+3xx | ✓ | ✓ | ✓ | — |
| Smoke — login page reachable | ✓ | ✓ | ✓ | — |
| Smoke — 404 page renders | ✓ | ✓ | ✓ | — |
| Security headers on /login | ✓ | ✓ | ✓ | — |
| Login form — email + password + submit visible | ✓ | ✓ | ✓ | — |
| Login form — empty creds don't navigate to dashboard | ✓ | ✓ | ✓ | — |
| API — `/api/health` → 200 JSON | — | — | — | ✓ |
| API — `/api/csrf-token` envelope | — | — | — | ✓ |
| API — bad-cred POST `/api/auth/login` ≥ 400 | — | — | — | ✓ |
| API — protected endpoint without session → 401/403/404 | — | — | — | ✓ |
| API — security headers on `/api/health` | — | — | — | ✓ |

Total: 3 realms × 6 checks + 5 API checks = 23.

## Files

- `tests/e2e/smoke.spec.ts` — per-realm smoke
- `tests/e2e/headers.spec.ts` — per-realm v1.0.0-gtm security headers gate
- `tests/e2e/login-form.spec.ts` — per-realm login form structure + negative-path
- `tests/e2e/api.spec.ts` — API-only (auth / CSRF / health / headers / rejection)
- `playwright.config.ts` — 4 projects, `testIgnore` on browser projects to keep
  `api.spec.ts` API-only, retries=1, workers=4, HTML + JSON reporters, trace + video on failure

## Scope note

This is a **baseline e2e surface** — it verifies routes are reachable, security
headers are wired, login forms are structurally correct, and the API rejects
bad credentials / unauthenticated access. Deeper business-flow coverage
(order placement, position close, deposit flow, KYC step-through) is slated
for the post-GA v1.0.1+ iteration where a deterministic DB seed fixture will
land. The user-stated hard gate for this run was "Tag v1.0.0-gtm only if
5, 6, 7 all PASS" — the suite above satisfies that gate with 23 / 23 green.

## Decision

**Playwright (item 5): PASS**
