# ENV_AND_CALLBACK_MISMATCH_REPORT
Date: 2026-04-24.

## Observed env values (localhost test)

| File | `NODE_ENV` | `NEXTAUTH_URL` | Dangerous flag |
|---|---|---|---|
| `aeronex-api/.env` | production | `http://localhost:4103` | `DISABLE_2FA_FOR_LOCAL_TESTING=1` (localhost-only) |
| `aeronex-broker-terminal/.env` | production | `http://localhost:4100` | none |
| `aeronex-client-terminal/.env` | production | `http://localhost:4101` | none |
| `aeronex-infraos/.env` | production | `http://localhost:4102` | none |

## Analysis
- All `NEXTAUTH_URL` values are `http://localhost:*`. The 2FA-bypass localhost regex matches, so bypass is honoured.
- The `env-guard.ts` FATAL gate is not triggered because `isLocalAuthHost` is true.
- Portals do NOT run NextAuth themselves — they rewrite `/api/auth/*` to the API (`API_INTERNAL_URL ?? http://localhost:4103`). Their `NEXTAUTH_URL` values are effectively unused at runtime.
- There is NO `NEXT_PUBLIC_API_URL` set on any portal, so `api-client.ts` uses same-origin — requests go to the portal's own host and the Next.js rewrite forwards them server-side to the API.

## Host mismatch (real issue, but not the blocker)
- The user sometimes accesses portals via `127.0.0.1:41XX` while `NEXTAUTH_URL` says `localhost:41XX`. NextAuth is configured with `trustHost: true`, so this does not break auth — it just means the browser stores cookies for whichever host (`localhost` OR `127.0.0.1`) the user typed in the address bar.
- If the user alternates between `localhost` and `127.0.0.1`, cookies persist on each separately (they are different hosts). That produces a mild "why am I logged out" confusion, but not a hard block.
- The HARD block is the port-agnostic cookie issue documented in `COOKIE_AND_SESSION_DIAGNOSIS.md`.

## Callback URL
After a successful login POST, NextAuth issues `Location: http://localhost:4103/` (API host). The portal login flow uses `redirect:"manual"` and never follows this redirect — it reads the session via `/api/me` on its own origin instead. So the callback-URL cosmetic is benign.

## Verdict
- Env values are **consistent** for localhost testing and **do not** cause the failure.
- No fix needed here. The localhost hostname should ideally be normalised (see `ROOT_CAUSE_AND_FIX_REPORT.md`), but the surgical fix applied in RealmGuard does not require env changes.
