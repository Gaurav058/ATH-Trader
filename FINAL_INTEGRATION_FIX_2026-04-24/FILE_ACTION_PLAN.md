# FILE ACTION PLAN
Date: 2026-04-24

## Classification

- **E** = Edited (in-place fix)
- **P** = Preserved (no change; already correct)
- **Q** = Quarantined (gated behind flag; behaviourally inert in production)
- **D** = Deleted (none in this pass)
- **M** = Merged (none in this pass)

## Actions Taken

| # | Action | File | Reason / Risk |
|---|---|---|---|
| 1 | **E** | `aeronex-api/src/lib/env-guard.ts` | Extended dangerous-flag detection (DEMO_MODE, DISABLE_2FA_FOR_LOCAL_TESTING, NEXT_PUBLIC_ALLOW_MOCK). Localhost carve-out so local PM2 `next start` (NODE_ENV=production) stacks still boot, while real production hosts hard-fail. |
| 2 | **E** | `aeronex-api/src/lib/auth.ts` | `skipTotpForLocalTesting` now requires non-production host OR localhost binding. Prevents 2FA bypass via env leak on a production host. |
| 3 | **E** | `aeronex-api/prisma/seed.ts` | Refuses to run against `NODE_ENV=production` unless `SEED_ALLOW_INSECURE_DEFAULTS=1`. Shared TOTP + default password now overridable via `SEED_TOTP_SECRET` / `SEED_DEFAULT_PASSWORD` env. |
| 4 | **E** | `aeronex-broker-terminal/src/lib/mock-data.ts` | Appended production mock kill-switch — arrays emptied, summary zeroed unless `NEXT_PUBLIC_ALLOW_MOCK=1`. |
| 5 | **E** | `aeronex-infraos/src/lib/mock-data.ts` | Same treatment — 10 arrays emptied + summary zeroed in production. |
| 6 | **E** | `aeronex-client-terminal/src/app/market/page.tsx` | `FALLBACK_QUOTES` becomes `[]` in production; jitter loop early-returns; mock watchlist fallback returns `null` instead of synthetic default. |
| 7 | **E** | `aeronex-client-terminal/src/lib/session.tsx` | `DEMO_MODE` requires `NODE_ENV!=='production'`. |
| 8 | **E** | `aeronex-broker-terminal/src/lib/session.tsx` | Same. |
| 9 | **E** | `aeronex-infraos/src/lib/session.tsx` | Same. |

## Preserved (intentionally not touched)

| File | Why |
|---|---|
| `aeronex-api/src/lib/pricing.ts`, `margin.ts` | Trading math is the VERIFIED green module. Constitution #11/#12: protect calculations before cosmetics. No defects found — do not rewrite. |
| `aeronex-api/src/app/api/trades/**` | Open/close lifecycle is transactional + server-side. Preserved. |
| `aeronex-api/src/lib/market-data/**` | Canonical provider abstraction + fallback. Architecture Law #9. Preserved. |
| `aeronex-api/src/app/api/auth/[...nextauth]/route.ts` | NextAuth wiring unchanged. |
| `aeronex-api/src/app/api/**` route handlers | Gate coverage already materially effective; runtime probe preserves prior results. |
| All terminal chart/navigation components | Constitution #5 — do not rewrite correct code. |

## Quarantined (gated but not deleted)

| File | Gate | Behaviour in production |
|---|---|---|
| Mock literal arrays in `mock-data.ts` (x2) | `NEXT_PUBLIC_ALLOW_MOCK===1` | Contents are mutated to `[]` at module init; still present in bundle but behaviourally inert. |
| `FALLBACK_QUOTES_SRC` in client `market/page.tsx` | `NEXT_PUBLIC_ALLOW_MOCK===1` or non-prod | Computed array `FALLBACK_QUOTES` is `[]` in prod. |
| DEMO_MODE / DEMO_USER objects in session files | `NODE_ENV!=='production'` | Constants defined but never consumed in prod builds. |
| `SEED_TOTP_SECRET` literal in seed.ts | `NODE_ENV!=='production'` OR `SEED_ALLOW_INSECURE_DEFAULTS===1` | seed exits before use. |

## Deferred (post-go-live cleanup, not blocking)

| Candidate | Reason deferred |
|---|---|
| Remove `DEMO_STRUCTURES` / `DEMO_MASTERS` from broker PAMM/copy pages | Already behaviourally inert with mock-data.ts empty; literal is small and not exposing secrets. |
| Remove SEED PSP configs from `broker-terminal/integrations/psp/page.tsx` | Same — inert when combined with empty API result. |
| Remove synthetic WebSocket status generator in `broker-terminal/risk/lp-bridge/page.tsx` | UI labelled "Mock" so user-evident; replace with real `/api/lps` status in a follow-up. |
| Delete historical PM2 restart counters | One-shot `pm2 delete && pm2 start ecosystem.config.js` at next deploy. Not a code change. |
| Add CI route-policy matrix | Audit P1 item; scripted probe now covers the 7 most critical realm/role transitions. |

## Not-deleted (explanation)

No files were deleted in this pass. Rationale (constitution #5–#7): "Preserve correct working architecture and correct working code. Remove or disable stale, dead, conflicting, or production-risk logic." The mock data files are still referenced by >25 pages across broker and infraos. Deleting them would cascade into forced edits on every consumer and risk breaking dev rehearsal scenarios. Behavioural quarantine is the least-invasive production-safe option.
