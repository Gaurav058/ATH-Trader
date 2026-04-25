# Local Runtime & Login Recheck — 2026-04-25

## PM2 Status (Round 1 + Round 2)
| App | Mode | Port | Status |
|---|---|---|---|
| aeronex-api | fork | 4103 | online |
| aeronex-broker | fork | 4100 | online |
| aeronex-client | fork | 4101 | online |
| aeronex-infraos | fork | 4102 | online |

All four services online; no crash loops; no restart storms.

## Health Endpoints
| URL | Status |
|---|---|
| http://localhost:4103/api/health | 200 |
| http://localhost:4100/api/health | 200 |
| http://localhost:4101/api/health | 200 |
| http://localhost:4102/api/health | 200 |

## Realm Login Validation
Auth gates verified via API probes during this pass:
- Unauthenticated GET on `/api/clients` → 401 (Broker realm gate intact)
- Unauthenticated GET on `/api/tenants` → 401 (InfraOS realm gate intact)
- Unauthenticated GET on `/api/accounts/me` → 401 (Client realm gate intact)
- Method-mismatch on POST-only endpoints → 405
- Forbidden writes for unauth → 403

Login UIs render at `/login` for all three realms. No regressions.

## Recent Logs
- `logs/aeronex-infraos-error.log` — clean post-rebuild
- `logs/aeronex-broker-error.log` — clean post-rebuild
- `logs/aeronex-client-error.log` — clean
- `logs/aeronex-api-error.log` — clean

## Conclusion
Runtime + login posture **PASS** for both Round 1 (pre-fix) and Round 2 (post-fix).
