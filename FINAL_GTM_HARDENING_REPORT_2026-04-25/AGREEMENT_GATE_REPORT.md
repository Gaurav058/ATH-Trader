# Trader Agreement UI Gate — Report

**Date:** 2026-04-25
**Item:** 1 of 10 (v1.0.0-gtm hardening)
**Status:** ✅ PASS

## What shipped

| Artifact | Path |
|---|---|
| Pure decision helpers | [aeronex-client-terminal/src/lib/agreement-gate.ts](../aeronex-client-terminal/src/lib/agreement-gate.ts) |
| Middleware integration | [aeronex-client-terminal/src/middleware.ts](../aeronex-client-terminal/src/middleware.ts) |
| Re-accept page | [aeronex-client-terminal/src/app/agreement/re-accept/page.tsx](../aeronex-client-terminal/src/app/agreement/re-accept/page.tsx) |
| Vitest config | [aeronex-client-terminal/vitest.config.ts](../aeronex-client-terminal/vitest.config.ts) |
| Tests | [aeronex-client-terminal/tests/agreement-gate.test.ts](../aeronex-client-terminal/tests/agreement-gate.test.ts) |

## Behaviour

1. Edge middleware fetches `${AGREEMENT_API_BASE}/api/agreement` (default `http://localhost:4103`) for protected paths when the optimistic `agreement-ok` cookie is missing.
2. If `mustReAccept=true`, redirects to `/agreement/re-accept?from=<original-path>`.
3. Otherwise sets `agreement-ok=1` cookie (TTL 30 min) to skip re-fetch on subsequent requests.
4. Fail-open on transient `/api/agreement` errors (logged at edge; never blocks the user with 500).
5. Re-accept page POSTs `{version}` with CSRF header, sets `agreement-ok` cookie client-side, `router.replace(from)`.

## Tests

```
✓ tests/agreement-gate.test.ts (15 tests) 6ms
Test Files  1 passed (1)
     Tests  15 passed (15)
```

Coverage: allow-listed prefixes, protected prefixes, all 8 redirect-decision permutations.

## Notes

- Vitest v2.x added to `aeronex-client-terminal` for the first time.
- Middleware is `async` now (was sync); Edge runtime supported.
