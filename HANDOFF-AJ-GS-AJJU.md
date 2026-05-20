# AeroNex / ATH-Trader — Surgical Fix Handoff

**Author:** Claude (coordinating with Gaurav)
**Date:** 2026-05-20
**Audience:** AJ, GS, AJJU
**Stakes:** Production go-live blocker. Four portals must work end-to-end on Rahmah Box tenant before fresh testing begins.

---

## Ground rules

1. **No infrastructure changes.** Schema, RBAC, auth, audit, prisma, tenant model — all stays exactly as is.
2. **Surgical only.** Each spec below names one file and the smallest set of lines that need to change.
3. **No ESLint bypass, no `// @ts-expect-error`, no `--no-verify`.** If a lint rule fires, fix the underlying code.
4. **Preserve every existing behavior** unless this doc explicitly says to remove it. CSRF cookie set, `x-tenant-host` forwarding, `isLocal` bypass, `shouldBypass` allowlist, host resolution via `/api/host-info` — all stay.
5. **Confirm with Gaurav before pushing to `main`.** The four Vercel projects auto-deploy on merge.

---

## Priority order

| # | Spec | Status | Blocking? |
|---|------|--------|-----------|
| A | Broker middleware — add `NextResponse.rewrite()` after slug match | TODO | **YES — production blocker** |
| B | Client middleware — confirm no slug enforcement, host resolution stays | TODO | YES |
| E | Confirm SMTP env vars in Vercel for `aeronex-api` | VERIFY | YES (delete-confirm + welcome email) |
| C | Vercel domain auto-registration in POST `/api/tenants` | DEFER | No — v2 |
| D | Cron for domain verification polling | DEFER | No — v2 |

---

## Spec A — Broker middleware rewrite (BLOCKING)

**File:** `aeronex-broker-terminal/src/middleware.ts`
**Symptom:** `GET https://brokermy.rahmahbox.com/toyota/login` returns 404. Next.js cannot match `/toyota/login` because the broker app uses flat routes (`src/app/login/page.tsx`, `src/app/dashboard/page.tsx`). There is no `[slug]` segment folder, and we are not adding one.

**Root cause:** Current middleware enforces that the URL path *starts with* the tenant's `pathSlug`, but when `isMatch === true` it returns `NextResponse.next()` — handing the raw `/toyota/login` URL down to the Next router, which 404s.

**The fix:** After verifying the slug match, **strip the slug prefix and `NextResponse.rewrite()` to the internal route.** The user's browser keeps `/toyota/login` in the address bar; Next receives `/login` and renders correctly.

### Required behavior

| Incoming URL | Internal route after rewrite |
|---|---|
| `/toyota` | `/login` (default landing) |
| `/toyota/` | `/login` |
| `/toyota/login` | `/login` |
| `/toyota/dashboard` | `/dashboard` |
| `/toyota/dashboard?tab=trades` | `/dashboard?tab=trades` |
| `/toyota/clients/123/edit` | `/clients/123/edit` |
| `/api/health` (or any `/api/...`) | unchanged — already in `shouldBypass` |
| `/_next/...`, `/favicon.ico` | unchanged — already bypassed |

### Implementation notes

- Use `req.nextUrl.clone()`, modify `pathname` and `search`, then `NextResponse.rewrite(clonedUrl)`.
- Carry forward every header / cookie the current middleware already sets. Specifically: `x-tenant-host`, the CSRF cookie, and any tenant identification headers. Do not drop them.
- **Add** a new request header for downstream server components: `x-tenant-path-slug: <slug>`. Server components that build outbound links (logout redirect, post-login redirect) need the slug to construct correct external URLs.
- If `pathSlug` is `null` in the host-info response (tenant has not configured a slug yet), keep current behavior: return a 404 / "not configured" response. Do not silently bypass.
- Preserve the `isLocal` bypass and the `shouldBypass` allowlist exactly as written.

### Acceptance probes (run from Gaurav's terminal after deploy)

```
curl -sI https://brokermy.rahmahbox.com/toyota/login
   → 200, x-matched-path: /login
curl -sI https://brokermy.rahmahbox.com/toyota
   → 200 or 307 to /toyota/login (your call) — must NOT 404
curl -sI https://brokermy.rahmahbox.com/login
   → 404 (no slug = not authorized)
curl -sI https://brokermy.rahmahbox.com/wrongslug/login
   → 404 (wrong slug)
curl -sI https://brokermy.rahmahbox.com/toyota/dashboard
   → 200 or 307 to /toyota/login (unauth) — must NOT Next-404
curl -sI https://brokermy.rahmahbox.com/api/health
   → 200
```

---

## Spec B — Client middleware

**File:** `aeronex-client-terminal/src/middleware.ts`
**Decision (confirmed with Gaurav):** The client portal does **not** use a path slug. URL is plain `https://app.rahmahbox.com/login`. Asymmetric by design — broker has a secret slug, client doesn't.

### Required behavior

1. **Keep host resolution** via `/api/host-info?host=...`. If host doesn't resolve to a tenant with `portalKind = "CLIENT"`, return 404. This is our defense against random hosts pointing at the Vercel project.
2. **Keep the CSRF cookie** set on every response.
3. **Do not enforce a path slug.** If the codebase currently has any slug-check branch on this middleware, remove it. (Earlier curl showed `/clientportal/login` returning 404 with `x-matched-path: /404` — that route should not even be reachable through middleware logic. Confirm.)
4. **Preserve** the `isLocal` bypass and any `/api/...`, `/_next/...`, `/favicon.ico` allowlist.

### Acceptance probes

```
curl -sI https://app.rahmahbox.com/login
   → 200
curl -sI https://app.rahmahbox.com/dashboard
   → 200 or 307 to /login (unauth) — must NOT Next-404
curl -sI https://app.rahmahbox.com/clientportal/login
   → 404 (no such route, slug is gone)
curl -sI https://app.rahmahbox.com/api/health
   → 200
```

---

## Spec E — SMTP env vars (verify before testing)

**Project:** `aeronex-api` on Vercel
**Why this matters:** Two flows depend on SMTP:
- **Delete-confirm flow:** `POST /api/tenants/[id]/delete-request` emails a signed token link to the super-admin. Without SMTP, the operator cannot complete a tenant deletion.
- **Broker welcome flow:** `POST /api/tenants` creates an `EmailDraft` for the broker welcome email. The operator sends manually from the InfraOS draft view. If SMTP is unconfigured, the draft can be composed but cannot be sent.

### Verify these env vars exist on `aeronex-api` (Vercel → Settings → Environment Variables → Production)

```
SMTP_HOST           e.g. smtp.sendgrid.net or smtp.gmail.com
SMTP_PORT           465 (TLS) or 587 (STARTTLS)
SMTP_SECURE         true / false matching the port above
SMTP_USER           smtp username / api key user
SMTP_PASSWORD       smtp password / api key
SMTP_FROM           "AeroNex <noreply@aeronexsoftsolutions.com>"
SMTP_FROM_NAME      AeroNex (optional)
```

The names above are the ones referenced in code. If your `.env.example` uses different keys, match `.env.example` — do not rename in code.

**Smoke test:** After setting the vars and redeploying `aeronex-api`, hit `POST /api/tenants/BRK-1001/delete-request` (with INFRAOS_WRITE auth) — super-admin's inbox should receive the signed link. **Do not** click the link unless you actually want to delete BRK-1001.

---

## Spec C — Vercel domain auto-registration (DEFER to v2)

**Background:** `DomainBinding` has `vercelProjectId` and `verificationRecord Json?` columns. The original plan was to have `POST /api/tenants` call the Vercel API to register the broker and client hostnames against the relevant Vercel projects, store the verification record returned, and then a cron job would poll for verification status.

**Current state:** Columns exist, no Vercel API call wired up. Domains are added manually to Vercel today (Gaurav has been doing this through the dashboard).

**Recommendation:** Ship A + B + E first. Add this in v2 — it is a real quality-of-life improvement for self-serve onboarding but is **not** blocking go-live for Rahmah Box.

When you do build this, the surface area is:
- Vercel API token in a new env var `VERCEL_API_TOKEN` (project-scoped, not personal)
- `VERCEL_TEAM_ID`, plus per-project IDs for broker-terminal and client-terminal
- Helper `addDomainToVercel(projectId, hostname)` returning `{verification, status}`
- Called inside the existing `prisma.$transaction` in `POST /api/tenants` (best-effort — failures should not roll back the tenant; record the error in `DomainBinding.status = FAILED` and surface in InfraOS)

---

## Spec D — Domain verification polling cron (DEFER to v2)

**Couples with Spec C.** Once we're auto-registering domains, we need something to flip `DomainStatus` from `VERIFYING` to `LIVE` as the DNS propagates.

Recommended: Vercel cron route at `/api/cron/poll-domain-verification` running every 5 minutes, iterating `DomainBinding` rows in `PENDING_DNS` or `VERIFYING`, calling the Vercel verify endpoint, updating `status` and writing an `AuditEntry`.

---

## What I (Claude) will do

1. **Will not** edit any source files. I am operating under the constraint that any code I read must be analyzed, not augmented.
2. **Will** run the acceptance probes against production from this sandbox? — **No, I can't.** The sandbox has no public internet. Gaurav runs the probes from his terminal and pastes results back; I diagnose.
3. **Will** map the next operation: walk Gaurav through the InfraOS New Tenant form once A + B + E are green, then test all 4 portals end-to-end against the freshly created Rahmah Box tenant.

---

## Manual testing matrix (run after A + B + E ship)

For each portal, log in and exercise:

| Operation | InfraOS | Broker | Client | API |
|---|---|---|---|---|
| Health check | `/` loads | `/{slug}` redirects to login | `/login` loads | `/api/health` 200 |
| Login | super-admin | BROKER_ADMIN | CLIENT | n/a |
| Logout | clears session | clears session | clears session | n/a |
| List tenants | `/tenants` shows BRK-1001 | n/a | n/a | `GET /api/tenants` |
| Create tenant | New Tenant dialog | n/a | n/a | `POST /api/tenants` |
| List users | yes | broker staff only | n/a | scoped |
| Create user | yes | broker staff | n/a | scoped |
| Create account | n/a | yes | n/a | scoped |
| Place trade | n/a | broker on behalf | client self-serve | scoped |
| View invoice | n/a | yes | yes (own) | scoped |
| Raise ticket | n/a | n/a | yes | scoped |
| Resolve ticket | n/a | yes | n/a | scoped |
| Notices | broadcast | tenant-wide | view | scoped |
| Delete tenant | request → email → confirm | n/a | n/a | two-step |

Each row must pass before we sign off on Rahmah Box.

---

## Open questions for Gaurav (none blocking — answer when you can)

1. **Path slug for Rahmah Box** — currently `toyota`. Keep as-is, or switch to something tied to the brand (e.g. `rahmah-broker`) before public launch? Either way the fix lands first; we can change the slug anytime via InfraOS.
2. **Logout redirect destination on broker** — back to `/{slug}/login`, or to a generic AeroNex marketing page? Spec A preserves the slug header so either is implementable.
3. **Client portal post-login landing** — `/dashboard` or `/portfolio`? Affects only the redirect target after auth, not middleware.

---

## Sign-off

Before merging to `main`:
- [ ] AJ / GS / AJJU implements Spec A
- [ ] AJ / GS / AJJU implements Spec B
- [ ] SMTP env vars verified on Vercel (Spec E)
- [ ] Local probes from Spec A & B all pass
- [ ] Gaurav reviews the diff (no infra changes, no schema changes, no lint bypasses)
- [ ] Push to `main` — all four Vercel projects auto-deploy
- [ ] Re-run acceptance probes against production
- [ ] Run manual testing matrix on Rahmah Box
- [ ] Only then proceed with any further tenant data changes
