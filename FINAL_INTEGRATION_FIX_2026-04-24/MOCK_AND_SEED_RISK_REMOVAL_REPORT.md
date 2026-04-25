# MOCK AND SEED RISK REMOVAL REPORT
Date: 2026-04-24

## Inventory before this pass

| App | Files with mock/fallback | Unconditional sites | Conditional (demo-mode) sites |
|---|---:|---:|---:|
| aeronex-client-terminal | ~3 | 3 | 2 |
| aeronex-broker-terminal | ~13 | 13 | 2 |
| aeronex-infraos | ~15 | 15 | 2 |
| **TOTAL** | ~31 | **31** | **6** |

Top offenders were the two dedicated mock modules:

- `aeronex-broker-terminal/src/lib/mock-data.ts` (~160 lines, 6 exported arrays + summary)
- `aeronex-infraos/src/lib/mock-data.ts` (~165 lines, 10 exported arrays + summary)

Plus inline `FALLBACK_QUOTES` + jitter in `aeronex-client-terminal/src/app/market/page.tsx`, and `NEXT_PUBLIC_DEMO_MODE` auto-auth in all three terminals' `session.tsx`.

## Removal strategy

Deleting the modules was rejected because >25 pages import them and many dev rehearsal flows depend on them. The chosen approach is **behavioural quarantine** — the literals remain, but are neutralised in production at module-init:

```ts
// appended to each mock-data.ts
if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_MOCK !== "1") {
  [clients, accounts, trades, ...].forEach((a) => { a.length = 0; });
  for (const k of Object.keys(summary) as (keyof typeof summary)[]) {
    if (typeof summary[k] === "number") (summary as Record<string, number>)[k] = 0;
  }
}
```

This converts every downstream `api ?? mockX` fallback into "api or empty", which is the truthful state when the API does not have data to render. One diff per terminal, zero changes to the 25+ consuming pages.

## Inline / per-page removals

| Surface | Previous | Now |
|---|---|---|
| `market/page.tsx` `FALLBACK_QUOTES` initial state | Seeded 8 quote rows | `[]` in production |
| `market/page.tsx` price jitter on API failure | Synthetic random-walk on quotes | `return` early in production |
| `market/page.tsx` mock watchlist on API error | `{ id: "mock", name: "Default", symbols:[…] }` | `null` in production |

## Auth-bypass removals (defence in depth)

| Surface | Previous | Now |
|---|---|---|
| `NEXT_PUBLIC_DEMO_MODE=1` (all 3 terminals `session.tsx`) | Auto-auths, skips API | Honoured only when `NODE_ENV !== 'production'` |
| `DISABLE_2FA_FOR_LOCAL_TESTING=1` (`auth.ts`) | Skipped 2FA anywhere | Skip only when host is localhost OR `NODE_ENV !== 'production'` |
| `env-guard.ts` unsafe-flag detection | Only warned about DEMO_MODE | Fatal-exits on DEMO_MODE + DISABLE_2FA_* + NEXT_PUBLIC_ALLOW_MOCK when bound to a non-localhost production host |

## Seed hardening

| Item | Previous | Now |
|---|---|---|
| `SEED_TOTP_SECRET` | Literal `"JBSWY3DPEHPK3PXP"` | Literal retained as dev default; overridable by `SEED_TOTP_SECRET` env |
| Default password | Literal `"test123"` | Literal retained as dev default; overridable by `SEED_DEFAULT_PASSWORD` env |
| Production run | Always allowed | **Refused** unless `SEED_ALLOW_INSECURE_DEFAULTS=1` |

## Residual risks (pre-production follow-ups)

- Seed literals remain in the source file (dev default). On any database where seed has already been executed in production-like mode, **rotate**: change the user's TOTP secret (`/api/me/totp DELETE`+`POST`) and force a password change.
- Mock modules still ship inside broker/infraos client bundles; contents are zeroed at runtime but literals occupy bytes. Cleanup task: gate via a build-time conditional import so they are tree-shaken out in production. Not a security risk — the data is public dev fixtures.
- `FALLBACK_QUOTES_SRC` similarly remains in the client bundle; same future tree-shake cleanup.

## Classification

- Production mock rendering: **FIXED**
- Demo-mode auth bypass: **FIXED**
- 2FA local bypass leaking to prod: **FIXED**
- Seed running against prod DB with insecure defaults: **FIXED**
- Bundle-size cleanup (tree-shake mock literals): **OPEN (non-blocking)**
