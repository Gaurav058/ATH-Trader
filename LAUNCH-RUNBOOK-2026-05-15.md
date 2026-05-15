# AeroNex Launch Runbook — 2026-05-15

**Target:** Production deployment of 4-app monorepo to `aeronexsoftsolutions.com`
**Stack:** Vercel (apps) + Supabase (Postgres) + custom DNS
**Status:** Cold start — all accounts being created today

---

## Domain plan

| App | Subdomain | Vercel project name | Source folder |
|-----|-----------|---------------------|---------------|
| API | `api.aeronexsoftsolutions.com` | `aeronex-api` | `aeronex-api/` |
| InfraOS portal | `infraos.aeronexsoftsolutions.com` | `aeronex-infraos` | `aeronex-infraos/` |
| Broker portal | `broker.aeronexsoftsolutions.com` | `aeronex-broker` | `aeronex-broker-terminal/` |
| Client portal | `app.aeronexsoftsolutions.com` | `aeronex-client` | `aeronex-client-terminal/` |
| Marketing (later) | `aeronexsoftsolutions.com` + `www` | TBD | — |

---

## STEP 1 — Register accounts (5 min)

Open each in a new tab, sign up with `athbusinesslive@gmail.com`:

1. **Vercel** — https://vercel.com/signup → "Continue with Email" → verify
2. **Supabase** — https://supabase.com/dashboard/sign-up → verify
3. **GitHub** (if needed) — https://github.com/signup → verify

Stay logged in to all three.

---

## STEP 2 — Push code to GitHub (5 min)

From a terminal at the workspace root:

```bash
cd /Users/gaurav/.../ATH-Trader   # wherever your local copy lives
git init
git add -A
git commit -m "Initial AeroNex launch commit"
```

Then on GitHub: **New repository** → name `ath-trader` → **Private** → DO NOT add README/license → Create.

GitHub shows you a "push existing repo" block — copy the three lines, e.g.:

```bash
git remote add origin https://github.com/<your-handle>/ath-trader.git
git branch -M main
git push -u origin main
```

✅ Done when GitHub shows your code.

---

## STEP 3 — Create Supabase project (3 min)

1. Supabase dashboard → **New project**
2. Name: `aeronex-prod`
3. DB password: **generate a strong one, save it in 1Password / Bitwarden**
4. Region: pick closest to your users (US East / Singapore / Frankfurt)
5. Plan: Free
6. Create project, wait ~2 min for provisioning

Once green, go to **Settings → Database → Connection string → URI** and copy the `postgres://...` string. It looks like:

```
postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true
```

Save this as `DATABASE_URL`. You'll paste it into Vercel later.

**Also grab the "direct connection" string** (port 5432, no pgbouncer) — Prisma migrate needs the direct one. Save as `DIRECT_URL`.

---

## STEP 4 — Run Prisma migrate + seed against Supabase (5 min)

From your local machine:

```bash
cd aeronex-api
# Temporarily point at Supabase
export DATABASE_URL="<paste pooler URL>"
export DIRECT_URL="<paste direct URL>"

# Push schema
npx prisma migrate deploy

# Seed admin user
npm run db:seed
```

⚠️ **Critical:** After seed completes, note the **INFRAOS PROVIDER_ADMIN** email + password printed in the seed output. You'll log in with that on first prod boot.

If seed doesn't print credentials, check `aeronex-api/prisma/seed.ts` — there's usually a default like `admin@aeronex.io / change-me-now`.

---

## STEP 5 — Generate production secrets (1 min)

Run locally and copy outputs into a scratch file:

```bash
echo "AUTH_SECRET=$(openssl rand -hex 32)"
echo "FEED_CRED_ENC_KEY=$(openssl rand -hex 32)"
echo "LP_CRED_ENC_KEY=$(openssl rand -hex 32)"
```

Three 64-char hex strings. **Save them — losing the ENC keys means losing all stored credential secrets.**

---

## STEP 6 — Create 4 Vercel projects (10 min)

For **each app** (api, infraos, broker, client), do this once:

1. Vercel dashboard → **Add New → Project**
2. **Import** your `ath-trader` GitHub repo
3. **Configure project**:
   - **Project name** — match the table at top (e.g. `aeronex-api`)
   - **Root directory** — click Edit, pick the right folder (e.g. `aeronex-api`)
   - **Framework preset** — Next.js (auto-detected)
   - **Build & output** — leave defaults
4. **Environment variables** — paste per the section below (don't deploy yet)
5. Click **Deploy**

You'll do this 4 times. Each project is wired to the **same repo** but a **different root directory**.

---

## STEP 7 — Env vars per Vercel project

Set these in **Project Settings → Environment Variables** (apply to Production + Preview):

### `aeronex-api`

```
DATABASE_URL=<Supabase pooler URL>
DIRECT_URL=<Supabase direct URL>
AUTH_SECRET=<from Step 5>
NEXTAUTH_URL=https://api.aeronexsoftsolutions.com
AERONEX_ENV=prod
NODE_ENV=production
FEED_CRED_ENC_KEY=<from Step 5>
LP_CRED_ENC_KEY=<from Step 5>
TWELVE_DATA_API_KEY=<your existing key>
TWELVE_ONLY_PROVIDER_KEY=twelve-data
```

### `aeronex-infraos`

```
AUTH_SECRET=<same as api>
NEXTAUTH_URL=https://infraos.aeronexsoftsolutions.com
NEXT_PUBLIC_API_BASE=https://api.aeronexsoftsolutions.com
AERONEX_ENV=prod
```

### `aeronex-broker`

```
AUTH_SECRET=<same as api>
NEXTAUTH_URL=https://broker.aeronexsoftsolutions.com
NEXT_PUBLIC_API_BASE=https://api.aeronexsoftsolutions.com
AERONEX_ENV=prod
```

### `aeronex-client`

```
AUTH_SECRET=<same as api>
NEXTAUTH_URL=https://app.aeronexsoftsolutions.com
NEXT_PUBLIC_API_BASE=https://api.aeronexsoftsolutions.com
AERONEX_ENV=prod
```

> **Reuse:** AUTH_SECRET must be identical across all 4 apps — they share JWTs.
> If your codebase uses different names (check `.env.example` in each app folder), keep yours and only swap values.

---

## STEP 8 — Configure DNS (10 min, then wait)

In your domain registrar's DNS panel (Namecheap / GoDaddy / Cloudflare):

| Type | Host | Value |
|------|------|-------|
| CNAME | `api` | `cname.vercel-dns.com` |
| CNAME | `infraos` | `cname.vercel-dns.com` |
| CNAME | `broker` | `cname.vercel-dns.com` |
| CNAME | `app` | `cname.vercel-dns.com` |

Then in each Vercel project → **Settings → Domains → Add**:
- `aeronex-api` → add `api.aeronexsoftsolutions.com`
- `aeronex-infraos` → add `infraos.aeronexsoftsolutions.com`
- `aeronex-broker` → add `broker.aeronexsoftsolutions.com`
- `aeronex-client` → add `app.aeronexsoftsolutions.com`

Vercel auto-provisions SSL once DNS propagates (5–30 min usually).

---

## STEP 9 — Cross-app rewrites (CRITICAL — do before first user login)

The 3 portals proxy `/api/*` to the API app via `next.config.js` rewrites. After deploy, each portal's `next.config.js` must point at the **production API host** in production.

Check `aeronex-infraos/next.config.js` for a block like:

```js
async rewrites() {
  return [{ source: '/api/:path*', destination: 'http://localhost:4103/api/:path*' }];
}
```

If the destination is hard-coded to localhost, it needs to read from an env var. Two options:

**Option A — gated on NODE_ENV (zero code change):**
Most likely already there. Look for `process.env.NEXT_PUBLIC_API_BASE` or `NODE_ENV === 'production'`. If yes, you're fine — `NEXT_PUBLIC_API_BASE` from Step 7 handles it.

**Option B — hardcoded:**
You'll need to update `next.config.js` in each portal to read from env. Send me the file and I'll point at the exact lines (without editing — I can't modify code per session policy, but I can dictate the change).

---

## STEP 10 — Smoke test (5 min)

Once all 4 domains show green in Vercel:

```bash
# 1. API health
curl -sI https://api.aeronexsoftsolutions.com/api/health
# Expect: HTTP/2 200

# 2. InfraOS login page renders
curl -sI https://infraos.aeronexsoftsolutions.com/
# Expect: HTTP/2 200

# 3. Auth roundtrip via browser
#    Open https://infraos.aeronexsoftsolutions.com/login
#    Log in with the seeded INFRAOS admin from Step 4
#    Confirm you reach the dashboard
```

If login fails:
- Check Vercel → `aeronex-api` → **Logs** tab. The Patch 2 try/catch in `auth.ts` will print the exact error.
- 95% of first-launch login failures = wrong `DATABASE_URL` or `AUTH_SECRET` mismatch between portals and API.

---

## STEP 11 — Bind Twelve Data in production

1. Logged into InfraOS as PROVIDER_ADMIN
2. **Providers → Twelve Data → Edit** → paste API key → Save
3. **Tenants → Halcyon Markets → Bind Feed** → select Twelve Data → environment **PROD** → Save
4. Open client portal `https://app.aeronexsoftsolutions.com/` → log in as a trader → confirm chart loads

⚠️ Twelve Data is rate-limited until midnight UTC. If you see 503 "degraded" on charts today, that's expected — chart will start rendering once quota resets.

---

## Rollback plan

If anything goes sideways:

```bash
# Vercel: roll back to previous deployment
# Project → Deployments → click previous green → "Promote to Production"

# DB: Supabase has automatic daily backups on Free tier
# Settings → Database → Backups → Restore
```

Keep your **DATABASE_URL** and **ENC keys** somewhere offline (1Password) — if Vercel project is deleted, you can rebuild from those alone.

---

## Post-launch checklist (Monday)

- [ ] Upgrade Twelve Data to Grow ($29/mo) — eliminates rate-limit risk
- [ ] Address pre-launch hardening findings (sanitize `/api/clients`, `/api/users`, `/api/clients/[id]/kyc`)
- [ ] Set up Vercel monitoring / Sentry
- [ ] Enable Supabase point-in-time recovery (Pro tier, $25/mo)
- [ ] Document INFRAOS admin recovery procedure
- [ ] Rotate the seeded default password

---

## Where you are now

You're at **Step 1**. Tell me when you've registered Vercel + Supabase and I'll walk you through Step 3 with screenshots-of-words (where to click). Or if you're already past Step 1, jump ahead and tell me what you see.
