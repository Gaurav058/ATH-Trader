# Week 2 Launch Handoff — AeroNex

**Date:** 2026-05-13
**Owner:** Platform owner (you)
**Status:** All code-side launch prep is committed in this directory. Below is the exact execution playbook to take the repo from "audited and patched" to "live on Vercel + Railway + Neon, serving 5 broker tenants".

---

## What changed in this drop

### Files created
- `WEEK2_LAUNCH_2026-05-13/SECRET_ROTATION_CHECKLIST.md` — exact rotation steps + where each secret lives.
- `WEEK2_LAUNCH_2026-05-13/WEEK2_HANDOFF.md` — this doc.
- `aeronex-broker-terminal/src/app/api/health/route.ts` — Vercel/uptime probe.
- `aeronex-client-terminal/src/app/api/health/route.ts` — same.
- `aeronex-infraos/src/app/api/health/route.ts` — same.
- `aeronex-broker-terminal/vercel.json` — Vercel framework + rewrites to api.yourdomain.com.
- `aeronex-client-terminal/vercel.json` — same.
- `aeronex-infraos/vercel.json` — same.
- `aeronex-api/railway.toml` — Railway build/start/healthcheck.
- `aeronex-api/prisma/migrations/20260513000000_governance_columns_neon/migration.sql` — lifts the PARTIAL feed/LP control plane to COMPLETE on Neon.
- `aeronex-api/instrumentation.ts` — Sentry init (Node + Edge), no-op without DSN.
- `aeronex-broker-terminal/instrumentation.ts` — same.
- `aeronex-client-terminal/instrumentation.ts` — same.
- `aeronex-infraos/instrumentation.ts` — same.
- `aeronex-api/src/lib/logger.ts` — pino with redact paths.
- `aeronex-broker-terminal/src/lib/logger.ts` — same.
- `aeronex-client-terminal/src/lib/logger.ts` — same.
- `aeronex-infraos/src/lib/logger.ts` — same.

### Files modified
- `aeronex-api/package.json` — `next` and `eslint-config-next` bumped 15.0.3 → ^15.1.6 (CVE-2025-29927).
- `aeronex-broker-terminal/package.json` — same bump.
- `aeronex-client-terminal/package.json` — same bump.
- `aeronex-infraos/package.json` — same bump.
- `aeronex-api/.env.example` — added Neon (DATABASE_URL + DIRECT_URL), Upstash, Sentry, encryption keys, Twelve key, log level, AERONEX_ENV.
- `.github/workflows/ci.yml` — added `secret-scan` (gitleaks + tracked-env guard) and `npm-audit` jobs; `api` + `portals` now depend on `secret-scan`.
- `aeronex-api/src/middleware.ts` — **only meaningful logic change in this drop.** Sliding-window + token-bucket rate limiter now backed by Upstash Redis when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set. Falls back to the existing in-memory `Map` when they aren't, so localhost is byte-identical to today.

### Files NOT touched
- All locked frontend code (per `ATH-CLIENT-TERMINAL-STAGE-FREEZE.md`).
- All API business logic (pricing, margin, money, RBAC, auth, step-up, AML monitor).
- Prisma `schema.prisma` (the schema additions are scheduled to land after the Neon migration via `prisma db pull`, see the migration SQL footer).
- `runtime-mode.ts`, `env-guard.ts`, market-data runtime/binding-policy/service — already correct, see Week 1 close-out.

---

## Install commands

Run from the **repo root** the first time:

```bash
# Each service installs its own deps. No workspace hoisting assumed.
cd aeronex-api          && npm install --legacy-peer-deps && cd ..
cd aeronex-broker-terminal   && npm install --legacy-peer-deps && cd ..
cd aeronex-client-terminal   && npm install --legacy-peer-deps && cd ..
cd aeronex-infraos      && npm install --legacy-peer-deps && cd ..
```

Then add the new runtime deps. **Run these from inside each app's directory:**

### aeronex-api
```bash
cd aeronex-api
npm install --save @sentry/nextjs pino @upstash/redis @upstash/ratelimit
npm install --save-dev pino-pretty
```

### aeronex-broker-terminal
```bash
cd aeronex-broker-terminal
npm install --save @sentry/nextjs pino
npm install --save-dev pino-pretty
```

### aeronex-client-terminal
```bash
cd aeronex-client-terminal
npm install --save @sentry/nextjs pino
npm install --save-dev pino-pretty
```

### aeronex-infraos
```bash
cd aeronex-infraos
npm install --save @sentry/nextjs pino
npm install --save-dev pino-pretty
```

After installs, do a build smoke test:

```bash
cd aeronex-api          && npm run build && cd ..
cd aeronex-broker-terminal   && npm run build && cd ..
cd aeronex-client-terminal   && npm run build && cd ..
cd aeronex-infraos      && npm run build && cd ..
```

All four `next build` must finish green before proceeding to deploy.

---

## Deploy order

### Phase 1 — Provision (zero downtime, parallel-safe)

1. **Neon** — create project. Copy:
   - Pooled URL → will become Railway `DATABASE_URL`
   - Direct URL → will become Railway `DIRECT_URL` (also used by you locally to run the migration once)
2. **Upstash Redis** — create database in the same region as Railway. Copy REST URL + REST token.
3. **Sentry** — create one project per service (`aeronex-api`, `aeronex-broker-terminal`, `aeronex-client-terminal`, `aeronex-infraos`). Copy each DSN.
4. **Twelve Data** — regenerate the production API key (keep the old key alive until cutover is verified, then revoke).
5. **Domain registrar / DNS** — set up A or CNAME records for:
   - `api.yourdomain.com` → Railway public URL (CNAME)
   - `broker1.yourdomain.com` → Vercel project `aeronex-broker-terminal` (CNAME)
   - `broker2.yourdomain.com` → same Vercel project (subdomain alias)
   - … through `broker5.yourdomain.com`
   - `app1.yourdomain.com` → Vercel project `aeronex-client-terminal` (CNAME)
   - … through `app5.yourdomain.com`
   - `infra.yourdomain.com` → Vercel project `aeronex-infraos` (CNAME)
6. **Vercel** — connect the GitHub repo. Create three projects, one per frontend, each pointing at its own subdirectory:
   - `aeronex-broker-terminal` → root directory `aeronex-broker-terminal/`
   - `aeronex-client-terminal` → root directory `aeronex-client-terminal/`
   - `aeronex-infraos` → root directory `aeronex-infraos/`
   - For each project: add `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com`. Add all 5 broker/client subdomains as domains (Vercel allows N domains per project).
7. **Railway** — connect the GitHub repo, point at `aeronex-api/` subdirectory. Paste every server-side env var from `aeronex-api/.env.example` filled with real values. **Do not** deploy yet.

### Phase 2 — Schema migration (run from your laptop, NOT from CI/Vercel/Railway)

```bash
cd aeronex-api
# Use the DIRECT_URL (port 5432, no -pooler) for migrations:
DATABASE_URL="<neon-direct-url>" npx prisma migrate deploy
# Verify:
DATABASE_URL="<neon-direct-url>" npx prisma migrate status
```

Expected output: `Database schema is up to date!` and the new migration `20260513000000_governance_columns_neon` listed as applied.

Then re-introduce the schema fields and regenerate the client:

```bash
DATABASE_URL="<neon-direct-url>" npx prisma db pull
DATABASE_URL="<neon-direct-url>" npx prisma generate
```

`prisma db pull` will read the new columns from Neon and append them to `prisma/schema.prisma`. Commit that diff:

```bash
git add prisma/schema.prisma
git commit -m "chore(prisma): sync schema with Neon governance columns"
```

### Phase 3 — Deploy API first

1. Trigger Railway deploy. Watch logs:
   - `env-guard` must print `[env-guard] All checks passed`.
   - Next.js must start: `▲ Next.js 15.x ... Local: http://localhost:$PORT`.
2. Hit `https://api.yourdomain.com/api/health` — expect `200 { ok: true }`.

### Phase 4 — Deploy frontends

Trigger each Vercel project's first deploy. For each, verify:
```bash
curl https://broker1.yourdomain.com/api/health
curl https://app1.yourdomain.com/api/health
curl https://infra.yourdomain.com/api/health
```
All three must return `200 { ok: true, service: "..." }`.

### Phase 5 — Seed tenants

Run the existing seed (from your laptop, against Neon DIRECT_URL):

```bash
cd aeronex-api
DATABASE_URL="<neon-direct-url>" npm run db:seed
```

Then manually (via InfraOS UI, or a one-shot script) create the 5 broker tenant records, branding, feature entitlements, and feed bindings pointing at the single Twelve Data provider row. **Twelve-only PROD law** will enforce this on every binding.

### Phase 6 — Smoke test (per tenant)

For each broker subdomain:
- Log in as broker admin via `broker{n}.yourdomain.com`.
- Verify Market Watch shows live prices ticking (3-second poll cadence is expected).
- Place a test market order. Confirm: blotter shows it, P/L moves, balance/equity recompute.
- Log into `app{n}.yourdomain.com` as a seeded client of that broker. Confirm KYC flow renders, dashboard reads balance.
- Verify cross-tenant isolation: log out, log in as broker A's admin on `broker2.yourdomain.com` — should 403.

### Phase 7 — Canary

Hand `broker1.yourdomain.com` to your first licensed broker. Watch:
- Sentry error rate (target: <1 error per 1000 requests).
- Railway CPU/memory (target: <60% sustained).
- Neon active connections (target: well below the pooled limit).
- Twelve Data daily API call count (target: well below your plan limit; if not, ratchet MarketWatch poll cadence down via a tenant-level config later — without touching frontend).

Hold for 7 days. If clean, onboard brokers 2–5 in sequence with a 24-48h gap each.

---

## What's still PARTIAL after this drop

Same as `FINAL_FEED_LP_CONTROL_STATUS.md` items 4–7:

- **Broker soft enable/disable on own tenant binding** — depends on the new `isActive` columns we just added in the migration. Code change to add the PATCH endpoints follows once you've confirmed Neon is up. It's a follow-up drop, not a launch blocker.
- **InfraOS LP Bridge UI** — to switch from the `state` mirror to the `enabled` column. UI-only.
- **InfraOS retest buttons on binding rows** — API ready, button placement only.
- **Broker retest buttons** — API ready, button placement only.

These were all classified as "schema-dependent and UI-cosmetic" in the prior report. The schema dependency clears the moment Phase 2 runs cleanly on Neon.

---

## Known accepted limitations (documented, not regressions)

- **MarketWatch uses 3-second polling, not SSE.** Frozen frontend per `ATH-CLIENT-TERMINAL-STAGE-FREEZE.md`. Acceptable for retail FX with Twelve Data's natural tick cadence.
- **All 5 tenants share one Twelve Data symbol universe.** Matches the single platform-key model. If a broker later wants instrument restriction, that's a future API change (per-tenant symbol allow-list) — not in scope for launch.
- **Per-tenant SMTP wiring exists in the schema but is empty.** Tenants will receive transactional email via the platform's default SMTP until a broker uploads their own creds via InfraOS. Default SMTP creds are gated by `SMTP_ENCRYPTION_KEY` — set it in Railway env.

---

## Rollback

If Phase 3, 4, or 5 fails:

1. **Vercel** — each project has zero-downtime rollback in the dashboard. Revert to the previous deploy.
2. **Railway** — same: redeploy a prior commit from the Deployments tab.
3. **Neon** — point-in-time restore is on by default (7-day window on the paid plan). If the migration corrupts data, restore to the timestamp immediately before Phase 2 ran. The migration itself uses `ADD COLUMN IF NOT EXISTS` and is reversible: running `ALTER TABLE ... DROP COLUMN` for each of the new columns un-does it without data loss (the columns were defaulted, not back-filled from anywhere irreversible).

---

## Verification checklist

- [ ] All 4 `npm run build` pass locally after install.
- [ ] CI workflow passes on the next push (gitleaks clean + npm audit no highs + all 4 builds green).
- [ ] `prisma migrate status` against Neon shows the new migration applied.
- [ ] `curl https://api.yourdomain.com/api/health` returns 200.
- [ ] `curl https://broker1.yourdomain.com/api/health` returns 200.
- [ ] `curl https://app1.yourdomain.com/api/health` returns 200.
- [ ] `curl https://infra.yourdomain.com/api/health` returns 200.
- [ ] Railway logs show `env-guard` passed.
- [ ] Railway logs show no Sentry init errors (or no Sentry init log line if DSN absent).
- [ ] InfraOS shows the Twelve Data provider row and at least one tenant-feed-binding.
- [ ] Broker terminal MarketWatch ticks live prices.
- [ ] A test trade settles end-to-end across blotter → equity → margin.

When every box is ticked: **launch.**
