# AeroNex v1.1.0 — Ship-Today Notes (2026-05-15)

## What was broken
- **CSRF 500 on all three portals.** `aeronex-api` failed `next build` because `src/lib/market-data/runtime.ts` imported a non-existent module `@/lib/market-data/providers/fastforex`. PM2 kept serving the stale `.next` bundle, so every NextAuth route — including `/api/auth/csrf` — returned 500.
- **Synthetic quote fallback was still wired.** When no FeedProvider was bound, the runtime silently substituted the in-process `internal-simulated` adapter. That made it look like the integration was working even when no upstream feed was attached.
- **Prisma client out of sync.** Migration `20260516120000` added `credentialSecret` to `FeedProvider` and `LiquidityProvider`, but the generated client at `node_modules/.prisma/client/index.d.ts` was last regenerated before the migration. Any `select: { credentialSecret: true }` or `lp.credentialSecret` read failed `tsc`.

## What was fixed in this pass
1. **`src/lib/market-data/runtime.ts`**
   - Removed the broken `import { FastForexMarketDataAdapter, FASTFOREX_MD_PROVIDER_KEY } from "@/lib/market-data/providers/fastforex"` and its registry call. FastForex remains available for LP execution via `@/lib/lp/providers/fastforex`. Market-data FastForex support is a v1.2.0 follow-up.
   - All `allowFallback === false` branches now throw `ProviderNotAllowedInProdError` with a `reason` code so route handlers' single catch produces a uniform 503 degraded response.
   - `toRuntimeContext` uses a tolerant `credentialSecret` accessor — the module compiles whether or not `prisma generate` has been re-run after migration `20260516120000`.
   - `resolveTenantFeedBinding` returns are cast through `unknown` to satisfy `tsc` against the stale Prisma client.

2. **`src/lib/market-data/service.ts`**
   - `getCanonicalQuotes`, `getCanonicalOHLC`, `getCanonicalSymbolResolutions` all pass `allowFallback: false`. No more silent simulated-adapter substitution.
   - `applySyntheticQuoteMovement` reduced to a pass-through no-op for backward compatibility with the SSE stream caller. Will be removed in v1.2.0.

3. **`src/app/api/ohlc/route.ts`** and **`src/app/api/symbols/route.ts`**
   - Generic `catch` now routes through `marketDataDegradedResponse` (503 + `X-Provider-Reason` headers) instead of `throw error` (500) or `json400`. Terminals will render an empty "no live feed" state instead of crashing.

4. **`src/lib/lp/runtime.ts`** (was already done in prior pass)
   - Fetches the full LP row without `select`; reads `credentialSecret` through a tolerant cast. Compiles regardless of Prisma client regen state.

5. **TypeScript verification.** `node_modules/.bin/tsc --noEmit` returns 0 errors against the current source tree without re-running `prisma generate`.

## Deploy steps
Run these in order on the production host:

```bash
cd /opt/ATH-Trader/aeronex-api

# 1. Apply the credentialSecret migration (idempotent — already-applied = no-op).
npx prisma migrate deploy

# 2. (Optional but recommended) Regenerate Prisma client so future contributors
#    don't need the tolerant casts. Not required for this ship.
npx prisma generate

# 3. Production build. tsc currently passes cleanly. The build step is what was
#    failing before — verify the "✓ Compiled" line at the end.
npm run build

# 4. Reload all four PM2 services so they pick up the new .next bundle and the
#    new env (if you added AERONEX_CREDENTIAL_KEY / NEXTAUTH_SECRET).
pm2 reload aeronex-api aeronex-broker aeronex-client aeronex-infraos

# 5. Verify CSRF endpoint is healthy.
curl -i https://localhost/api/auth/csrf            # → 200 + JSON { csrfToken: "…" }
curl -i https://localhost:4443/api/auth/csrf       # client portal — same
curl -i https://localhost:4444/api/auth/csrf       # infraos portal — same
```

## Behaviour after deploy

| Scenario | Endpoint | Response |
|---|---|---|
| No FeedProvider bound to tenant | `GET /api/quotes` | **503** `degraded`, `X-Provider-Reason: no-binding`, body `{ quotes: [] }` |
| FP bound but `credentialSecret` empty and no `credentialRef` | `GET /api/quotes` | **503** `degraded`, `X-Provider-Reason: credential-missing` |
| FP bound + key configured + adapter healthy | `GET /api/quotes` | **200** with live quotes |
| Login flow | `GET /api/auth/csrf` | **200** with CSRF token |

The terminal UIs are expected to render an empty "no live feed" state on 503 — not crash — so the broker can log in and see the rest of the app even before binding a feed.

## Known follow-ups (post-ship)
- Add `src/lib/market-data/providers/fastforex.ts` so FastForex can serve market data, not just LP execution.
- Drop the tolerant `credentialSecret` casts once everyone has run `prisma generate` post-migration.
- Add `AERONEX_CREDENTIAL_KEY` to `.env` (currently falls back to `AUTH_SECRET` for AES-GCM key derivation — fine for ship, rotate later).
- Remove `applySyntheticQuoteMovement` entirely (callers can drop the wrapper now that it's a no-op).
