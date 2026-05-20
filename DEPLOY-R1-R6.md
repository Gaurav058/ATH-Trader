# AeroNex — R1–R6 Deployment Runbook

Everything below assumes you are sitting at the repo root with the four apps:

```
ATH-Trader/
  aeronex-api/
  aeronex-infraos/
  aeronex-broker-terminal/
  aeronex-client-terminal/
```

Run these steps **in order**. Each section calls out the directory it must be run from.

---

## 0. Pre-flight checklist

Before touching anything, confirm you have:

- A working Supabase Postgres `DATABASE_URL` (production) — same one the existing aeronex-api uses.
- A Vercel team that contains four projects (one per app).
- A Vercel API token with **Read + Write** access to the team (Settings → Tokens → Create).
- The Vercel project IDs for `aeronex-broker-terminal` and `aeronex-client-terminal` (find them in each project's Settings → General → Project ID).
- DNS access for `aeronexsoftsolutions.com` (so wildcards keep working) AND for each new broker domain you onboard (the broker provides this).
- A way to back up your DB. **R1 wipes data.** Take a snapshot first:
  ```bash
  cd aeronex-api
  npm run db:backup
  ```

> If you don't have a backup script wired up yet, use Supabase's "Database → Backups" point-in-time-restore (PITR).

---

## 1. Install dependencies & generate the Prisma client

From the repo root, run each install **once per app**. The infraos/broker/client terminals share no dependencies with the API; they each need their own install.

```bash
cd aeronex-api          && npm install
cd ../aeronex-infraos   && npm install
cd ../aeronex-broker-terminal && npm install
cd ../aeronex-client-terminal && npm install
```

Then **regenerate the Prisma client** so all the new models (`DomainBinding`, `TenantPayment`, `EmailDraft`) and new Tenant fields are visible to TypeScript:

```bash
cd ../aeronex-api
npx prisma generate
```

At this point `npm run lint` and `tsc --noEmit` should both come back clean.

---

## 2. Apply the database migration

The consolidated migration `20260518000000_r2_r3_r4_r5_architecture_refinement` does **all** of:

- Drops `User.email @unique`; adds composite `(realm, tenantId, email)` unique index.
- Adds partial unique on INFRAOS users (so platform admins still have a global unique email).
- Adds `Client.dob`, `Client.kycDocumentHash` and tenant-scoped unique indexes.
- Adds Tenant columns: `brokerPortalHost`, `brokerPortalPath`, `clientPortalHost`, `clientPortalPath`, `brokerSupportEmail`, `domainOwnership`, `domainStatus`, `domainVerifiedAt`, plus enums.
- Creates tables `DomainBinding`, `TenantPayment`, `EmailDraft` with indexes and enums.

Run it from `aeronex-api`:

```bash
cd aeronex-api

# 2a. Apply migration to production DB
npm run db:migrate:deploy

# 2b. Confirm clean
npm run db:migrate:status
```

You should see `Database schema is up to date!`.

> If you're on a fresh dev branch and want to recreate locally with seed data:
> `npm run db:migrate:reset` (DESTRUCTIVE — local only).

---

## 3. R1 — Wipe all existing broker tenants

This is a **destructive** operation. It will:

1. List every existing tenant + user count + payment count.
2. In one transaction: truncate Tenant (CASCADE deletes Clients, Accounts, Trades, Payments, Drafts, DomainBindings, etc.) and null-out the `tenantId` on any orphaned broker/client users.
3. Preserve all INFRAOS staff users.

Run a **dry-run preview first** (no `--yes`):

```bash
cd aeronex-api
npx tsx scripts/reset-all-brokers.ts
```

You'll see a pre-inventory and the message `Pass --yes to actually delete`. Once you've eyeballed the counts, execute:

```bash
npx tsx scripts/reset-all-brokers.ts --yes
```

Verify with the post-inventory it prints (should be 0 tenants, 0 brokers, 0 clients, INFRAOS users unchanged).

---

## 4. Wire up Vercel environment variables on `aeronex-api`

In Vercel → `aeronex-api` project → Settings → Environment Variables, add (set scope to **Production**, optionally also Preview):

| Key                       | Value                                            | Notes                                                |
| ------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| `VERCEL_API_TOKEN`        | (the token from step 0)                          | Used by `attachDomainToVercel` / `verifyDomainWithVercel`. |
| `VERCEL_TEAM_ID`          | `team_xxxxxxxxxxxx`                              | From Vercel Team Settings → General → Team ID.       |
| `VERCEL_BROKER_PROJECT`   | `prj_xxxxxxxxxxxx`                               | Project ID of `aeronex-broker-terminal`.             |
| `VERCEL_CLIENT_PROJECT`   | `prj_xxxxxxxxxxxx`                               | Project ID of `aeronex-client-terminal`.             |
| `CRON_SECRET`             | a long random string (`openssl rand -hex 32`)    | Used by `/api/cron/renewal-drafts` to authenticate Vercel cron pings. |

Existing variables (`DATABASE_URL`, `NEXTAUTH_SECRET`, `PLATFORM_SUPERADMIN_EMAIL`, etc.) stay as they are.

> **Do not** add `VERCEL_API_TOKEN` to the broker / client terminal projects — only the API needs it.

---

## 5. Deploy the apps

Push your branch (or `main`) and let Vercel auto-deploy each project, OR trigger explicit deploys:

```bash
# From repo root, with vercel CLI logged in:
cd aeronex-api          && vercel --prod
cd ../aeronex-infraos   && vercel --prod
cd ../aeronex-broker-terminal && vercel --prod
cd ../aeronex-client-terminal && vercel --prod
```

After each deploy completes, smoke-test:

- `https://<api-url>/api/health` → 200
- `https://<infraos-url>/` → login screen
- `https://<broker-portal-host-fallback>/` → login screen (the wildcard `*.broker.aeronexsoftsolutions.com` still serves)
- `https://<client-portal-host-fallback>/` → login screen

The Vercel cron entry in `aeronex-api/vercel.json` is **only registered on Production deploys**. After the first prod deploy, check Vercel → `aeronex-api` → Cron Jobs — you should see `/api/cron/renewal-drafts` scheduled at `15 8 * * *` UTC.

---

## 6. Provision your first new broker tenant (test the full R2→R5 flow)

1. Sign into InfraOS as `PROVIDER_ADMIN`.
2. Click **New Tenant**.
3. Fill in the existing fields (Name, Plan, Region, Environment, Legal Entity, admin Email + Name + Password).
4. In the **Portal Domains (R3)** section:
   - **Ownership**: pick "Provider-managed" if you'll buy/host the domain, or "Broker-owned" if the broker controls it.
   - **Broker portal host**: `admin.acme-fx.com`  (the broker's chosen subdomain).
   - **Broker portal path**: `acme-control` (URL-level secret slug — leave empty if you don't want a slug).
   - **Client portal host**: `trade.acme-fx.com`.
   - **Client portal path**: `acme-trade` (optional).
   - **Broker support email**: where you want renewal reminders to go.
5. (Optional) In **Initial Payment**: amount, currency, method, references, period start/end.
6. Submit.

What happens on the backend:

- Tenant row created with R3 fields.
- Admin user created (the realm-scoped composite unique now lets the same email exist on another broker).
- A `DomainBinding` row is created per configured host. `status = NOT_CONFIGURED`.
- The `TenantPayment` row (if filled) is created and audited.
- An `EmailDraft` of kind `WELCOME_BROKER_ADMIN` is created — **not sent**.
- The dialog's success view shows you the draft ID and a fallback URL (`<tenantId>.broker.aeronexsoftsolutions.com`) until DNS goes live.

---

## 7. Attach + verify the custom domains in Vercel

This is the operator step that talks to Vercel and gives you back the DNS records to hand the broker.

From InfraOS, go to **Tenants → <your tenant>** (or call the API directly). Then for each `DomainBinding` row, POST:

```bash
# Replace BRK-XXXX with the tenant ID, and pick the kind.
curl -X POST https://<api-url>/api/tenants/BRK-XXXX/domains \
  -H "Content-Type: application/json" \
  --cookie "next-auth.session-token=…" \
  -d '{"kind":"BROKER_PORTAL","action":"attach"}'

curl -X POST https://<api-url>/api/tenants/BRK-XXXX/domains \
  -H "Content-Type: application/json" \
  --cookie "next-auth.session-token=…" \
  -d '{"kind":"CLIENT_PORTAL","action":"attach"}'
```

You'll get back `verification` records — copy these to the broker:

```json
{
  "ok": true,
  "kind": "BROKER_PORTAL",
  "host": "admin.acme-fx.com",
  "verification": [
    { "type": "CNAME", "domain": "admin.acme-fx.com", "value": "cname.vercel-dns.com." }
  ]
}
```

The broker adds the CNAME/TXT records at their DNS provider. Wait 5–60 minutes for propagation, then verify:

```bash
curl -X POST https://<api-url>/api/tenants/BRK-XXXX/domains \
  -d '{"kind":"BROKER_PORTAL","action":"verify"}'
```

When the response has `"isLive": true`, the `DomainBinding.status` flips to `LIVE` and `Tenant.domainStatus` is mirrored to `LIVE`. The broker can now sign in at `https://admin.acme-fx.com/acme-control`.

---

## 8. Send the welcome email (R5 manual-send flow)

1. Sign into InfraOS.
2. **Operations → Email Drafts** (new menu entry).
3. Filter: Status = Pending. You'll see the welcome draft you just generated.
4. Click it. The right pane previews the rendered HTML in a sandboxed iframe.
5. Click **Copy subject**, paste into your mail client. Click **Copy HTML**, paste into the rich-text body. Click Send in Gmail/Outlook.
6. Come back to InfraOS, click **Mark sent**. The row flips to `SENT`, your user ID is recorded, and it's audited.

If you sent in error: click **Reopen → Pending** to bring it back. To kill a draft without sending: **Archive**.

---

## 9. Record subsequent payments

When a broker pays you for the next billing period:

1. **Tenants → <tenant>** in InfraOS.
2. Scroll to the **Payments** card.
3. Fill in the form (Amount, Currency, Method, Reference, Period start, Period end, Notes) and click **Record payment**.
4. The row appears in the history grid below the form.

The `periodEnd` you record is what the renewal-draft cron reads.

---

## 10. The renewal-draft cron (R5 + R4)

Already configured by `aeronex-api/vercel.json`:

```json
{ "path": "/api/cron/renewal-drafts", "schedule": "15 8 * * *" }
```

The cron runs daily at **08:15 UTC**. For each LIVE tenant whose latest `TenantPayment.periodEnd` is exactly 14, 7, or 2 days from today, it authors a `RENEWAL_REMINDER` draft (idempotent — re-running same day is a no-op). The draft goes into `/operations/email-drafts` for you to review + send.

### Manually test the cron

While signed in as INFRAOS:

```bash
curl https://<api-url>/api/cron/renewal-drafts \
  --cookie "next-auth.session-token=…"
```

You'll get back a JSON summary:

```json
{
  "ran": "2026-05-18T08:15:00.000Z",
  "warnDays": [14, 7, 2],
  "tenantsConsidered": 12,
  "created": 2,
  "alreadyDrafted": 0,
  "skippedNoPayment": 4,
  "skippedNoRecipient": 0,
  "results": [ ... per-tenant outcomes ... ]
}
```

The created drafts will be in `/operations/email-drafts` filtered to **Renewal reminder**.

---

## 11. Monthly Excel export (R6)

1. **Operations → Monthly Export** in InfraOS.
2. Pick a month with the date picker.
3. Click **Download CSV**.

You get `aeronex-monthly-2026-05.csv` — open it in Excel. It contains three sections separated by `## Tenants ##`, `## Payments ##`, `## Email Drafts ##` rows. Excel parses each block as its own table; you can paste them into separate sheets if you want.

---

## 12. Smoke tests after deploy

Run these against production before declaring done:

| Test                                                                    | Expected                                                          |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Login to InfraOS as `PROVIDER_ADMIN`                                    | Dashboard loads                                                   |
| Hit **Operations → Email Drafts**                                       | Page renders (empty if no drafts)                                 |
| Hit **Operations → Monthly Export** and download for current month      | CSV downloads, opens in Excel, has 3 sections                     |
| Create a test tenant via **New Tenant** with all R3 fields              | Success view shows draft ID + fallback URL                        |
| Visit **Tenants → <new tenant>**                                        | New "Payments" card visible; new tenant appears in registry       |
| POST to `/api/tenants/<id>/domains` with `attach`                       | Returns verification records                                      |
| Curl `/api/cron/renewal-drafts` while signed in                         | Returns JSON summary                                              |
| Verify Vercel cron page lists `renewal-drafts` schedule                 | Listed at `15 8 * * *`                                            |
| Two different brokers can each have `admin@example.com` admin user      | Both creations succeed; composite unique works                    |
| Sign in to `<tenantId>.broker.aeronexsoftsolutions.com`                 | Broker portal loads (fallback host still works)                   |
| After DNS propagation, sign in to `admin.acme-fx.com/acme-control`       | Broker portal loads (Host header tenant resolution works)         |

---

## 13. Rollback plan

If anything goes catastrophically wrong:

1. **Code**: redeploy the previous Vercel build via the Vercel dashboard → Deployments → previous → Promote.
2. **Schema**: the migration is additive for the most part but does drop `User.email @unique`. If you need to roll back, restore the DB from the backup you took in step 0 (Supabase → Database → Backups → PITR to a timestamp *before* step 2).
3. **Domain bindings**: removing a Vercel domain is non-destructive — visit the broker/client terminal projects in Vercel and delete the domain manually. The `DomainBinding` row stays in your DB but goes `status = FAILED` on next verify.

---

## Reference — what got built

| Area | File | Purpose |
| --- | --- | --- |
| Wipe script | `aeronex-api/scripts/reset-all-brokers.ts` | R1 destructive cleanup |
| Schema | `aeronex-api/prisma/schema.prisma` | All new models + fields |
| Migration | `aeronex-api/prisma/migrations/20260518000000_…/migration.sql` | Applies the schema diff |
| Email-draft library | `aeronex-api/src/lib/email-drafts.ts` | `createBrokerWelcomeDraft`, `createRenewalDraft` |
| Tenant create | `aeronex-api/src/app/api/tenants/route.ts` | Wires R3 + R4 + R5 into onboarding |
| Vercel domain API | `aeronex-api/src/lib/vercel-domains.ts` | `attachDomainToVercel`, `verifyDomainWithVercel` |
| Domain attach route | `aeronex-api/src/app/api/tenants/[id]/domains/route.ts` | InfraOS endpoint |
| Host resolver | `aeronex-api/src/lib/tenant-host-resolve.ts` | Host → tenant mapping |
| Broker middleware | `aeronex-broker-terminal/src/middleware.ts` | Forwards `x-tenant-host` |
| Client middleware | `aeronex-client-terminal/src/middleware.ts` | Forwards `x-tenant-host` |
| Drafts list | `aeronex-api/src/app/api/email-drafts/route.ts` | GET (filterable) |
| Draft mutate | `aeronex-api/src/app/api/email-drafts/[id]/route.ts` | GET + PATCH send/archive/reopen |
| Payments route | `aeronex-api/src/app/api/tenants/[id]/payments/route.ts` | GET history + POST record |
| Monthly export | `aeronex-api/src/app/api/exports/monthly/route.ts` | CSV → Excel |
| Renewal cron | `aeronex-api/src/app/api/cron/renewal-drafts/route.ts` | T-14/T-7/T-2 draft generator |
| Vercel config | `aeronex-api/vercel.json` | Registers the cron |
| Drafts UI | `aeronex-infraos/src/app/operations/email-drafts/page.tsx` | Operator dashboard |
| Monthly UI | `aeronex-infraos/src/app/operations/monthly-export/page.tsx` | Download trigger |
| Tenant detail | `aeronex-infraos/src/app/tenants/[id]/page.tsx` | Adds Payments card |
| Nav | `aeronex-infraos/src/lib/nav.ts` | Adds two new menu entries |
| New Tenant dialog | `aeronex-infraos/src/components/dialogs/new-tenant-dialog.tsx` | R3 + R4 fields |
