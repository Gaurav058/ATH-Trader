# CONFIG_AND_ENV_RECHECK_REPORT
Date: 2026-04-25.

## .env values observed
| App | `NODE_ENV` | `NEXTAUTH_URL` | Other |
|---|---|---|---|
| `aeronex-api` | production | `http://localhost:4103` | `DISABLE_2FA_FOR_LOCAL_TESTING="1"` (localhost-gated) |
| `aeronex-broker-terminal` | production | `http://localhost:4100` | `NEXT_PUBLIC_DEMO_MODE=0`; `/api/*` rewritten to `http://localhost:4103` |
| `aeronex-client-terminal` | production | `http://localhost:4101` | `NEXT_PUBLIC_DEMO_MODE=0`; rewrite → `4103` |
| `aeronex-infraos` | production | `http://localhost:4102` | `NEXT_PUBLIC_DEMO_MODE=0`; rewrite → `4103` |

- `ALLOWED_ORIGINS` is commented out on API — API middleware default allow-list covers `localhost` and `127.0.0.1` on ports `4100/4101/4102/4111`.
- `NEXT_PUBLIC_API_URL` is intentionally unset on all portals; `api-client.ts` uses same-origin through the Next.js rewrite, and falls back to `http://localhost:4103` for auth endpoints.
- No portal references `127.0.0.1` in env. All portals and the API are pinned to `localhost`.

## Consistency check
- `DISABLE_2FA_FOR_LOCAL_TESTING` set only on API. ✓
- No portal uses a non-localhost auth host. ✓
- No `localhost`/`127.0.0.1` mismatch in config. ✓
- No stale dev-only flags. ✓

## Verdict
**Config clean — matches the documented localhost contract exactly.**
