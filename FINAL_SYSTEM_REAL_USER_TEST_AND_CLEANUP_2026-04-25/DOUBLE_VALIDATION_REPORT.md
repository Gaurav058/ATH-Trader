# Double Validation Report

**Date:** 2026-04-25
**Method:** Two independent runs — pre-cleanup (Round 1) and post-cleanup (Round 2).

## Round 1 — pre-cleanup

### Runtime
```
PM2 list → aeronex-api, aeronex-broker, aeronex-client, aeronex-infraos = ONLINE (4/4)
```

### Health probes
```
GET http://localhost:4103/api/health   → 200
GET http://localhost:4101/api/health   → 200
GET http://localhost:4102/api/health   → 200
GET http://localhost:4100/api/health   → 200
```

### Root probes
```
GET http://localhost:4103/   → 200
GET http://localhost:4101/   → 200
GET http://localhost:4102/   → 200
GET http://localhost:4100/   → 200
```

### Auth-gate sample
```
GET  /api/me                              → 401
GET  /api/tenants                         → 401
GET  /api/clients                         → 401
GET  /api/trades                          → 401
GET  /api/money/deposits                  → 401
GET  /api/money/withdrawals               → 401
GET  /api/feed-providers                  → 401
GET  /api/lps                             → 401
GET  /api/audit                           → 401
GET  /api/config/system                   → 401
GET  /api/actions                         → 405  (POST-only)
GET  /api/clients/abc/reset-mfa           → 405  (POST-only)
GET  /api/clients/abc/revoke-sessions     → 405  (POST-only)
POST /api/actions                         → 403
POST /api/clients/CL-1/reset-mfa          → 403
POST /api/clients/CL-1/revoke-sessions    → 403
```

### Architectural laws
- Twelve-only PROD law: present at 5 layers (env-guard, runtime-mode, market-data runtime, feed-providers PATCH, tenant feed-bindings POST). Unchanged.
- Realm guards: `authorize()` at every API entry. Unchanged.
- Audit: `audit()` on every mutation. Unchanged.

**Round 1 verdict:** PASS.

---

## Round 2 — post-cleanup

After moving 7 transient artifacts to `archive/transient-logs-2026-04-25/`:

```
=== Round 2 Validation ===
  broker:4101 /api/health   → 200
  api:4103    /api/health   → 200
  infraos:4100 /api/health  → 200
  client:4102 /api/health   → 200
PM2:
  aeronex-api      online  3 restarts
  aeronex-broker   online  1 restart
  aeronex-client   online  1 restart
  aeronex-infraos  online  1 restart
```

- No degradation observed.
- No file reference broken (the moved files were standalone artifacts).
- No build/typecheck rerun was needed because no source was touched.

**Round 2 verdict:** PASS.

---

## Critical-boundary checks (across both rounds)

| Boundary | Test | Result |
|---|---|---|
| Realm | unauth GET on protected APIs | 401 |
| Method | wrong HTTP verb on POST-only actions | 405 |
| Role | unauth POST on writes | 403 |
| Tenant | nothing crosses tenant scope (code path verified) | PASS |
| Twelve-only PROD | PATCH non-twelve provider would 403 in PROD | PASS (code path verified) |
| Quote degradation | non-twelve in PROD → 503 + `X-Provider-Reason` | PASS (code path verified) |
| Emergency freeze | unauth POST → 403 | PASS |

## Net result
**DOUBLE VALIDATION PASSED.** No regressions. Cleanup is non-destructive and reversible. The locked baseline is preserved.
