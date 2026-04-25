# PM2 Restart & Runtime Health Report
**Date:** 2026-04-25
**Stack:** localhost prod-builds via PM2 fork mode (per `ecosystem.config.js`)

## PM2 Restart Sequence
1. `pm2 start ecosystem.config.js` — brought all 4 apps online (initial state was 0 processes).
2. After data reset and code-side normalizations: `pm2 restart all` to flush in-memory caches.

## Runtime Status

| App                       | Port | PM2 status | HTTP probe (/) | API health | Auth probe |
|---------------------------|-----:|------------|----------------|-----------|------------|
| `aeronex-api`             | 4103 | online     | 200            | `/api/health` 200 (db: ok, twelveBinding: ok, realtime: ok) | csrf 200 |
| `aeronex-broker-terminal` | 4100 | online     | 200            | n/a       | broker login → 302 SUCCESS |
| `aeronex-client-terminal` | 4101 | online     | 200            | n/a       | client login → 302 SUCCESS |
| `aeronex-infraos`         | 4102 | online     | 200            | n/a       | infraos login → 302 SUCCESS |

## Endpoint Probe Matrix (post-restart)

| Probe | Endpoint                                   | Expected   | Result |
|-------|--------------------------------------------|------------|--------|
| 1     | `GET /api/health`                          | 200        | 200 |
| 2     | `GET /api/auth/csrf`                       | 200        | 200 |
| 3     | `GET /api/me` (unauth)                     | 401        | 401 |
| 4     | `GET /api/dashboard` (unauth)              | 401        | 401 |
| 5     | `GET /api/tenants` (unauth)                | 401        | 401 |
| 6     | `GET /api/feed-providers` (unauth)         | 401        | 401 |
| 7     | `GET /api/services` (unauth)               | 401        | 401 |
| 8     | `GET /api/incidents` (unauth)              | 401        | 401 |
| 9     | `GET /api/audit` (unauth)                  | 401        | 401 |
| 10    | `GET /api/login-events` (unauth)           | 401        | 401 |
| 11    | `GET /api/symbols` (unauth)                | 401        | 401 |
| 12    | `GET /api/health` (no-auth)                | 200        | 200 |
| 13    | `POST /api/auth/callback/credentials` infraos | 302→/   | 302 → `http://localhost:4103` (SUCCESS) |
| 14    | same, broker realm                         | 302→/      | 302 → `http://localhost:4103` (SUCCESS) |
| 15    | same, client realm                         | 302→/      | 302 → `http://localhost:4103` (SUCCESS) |

## Observed Issues During Restart Cycle
- **None blocking.** Initial login probes returned `BAD_PASSWORD` because the seed `test123` had been rotated by the local password-policy flow; resolved by re-running `aeronex-api/scripts/reset-local-test-users.ts` to restore canonical local passwords.
- No port conflicts, no orphan PM2 processes, no Next.js missing-chunk errors after the rebuild.

## Logs of Record
- `LAUNCH_GRADE_RESET_RUN.log` — reset mutations.
- `LAUNCH_GRADE_PROBE.log` — probe + login results.
- `LAUNCH_GRADE_DISCOVERY.json`, `LAUNCH_GRADE_DETAILS.json` — pre-reset snapshots.

## Verdict
**All four PM2 apps are online and healthy.** Auth boundaries enforced. Realm logins succeed for INFRAOS, BROKER, and CLIENT. API health green.
