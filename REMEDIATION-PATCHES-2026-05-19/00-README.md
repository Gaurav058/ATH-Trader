# AeroNex Remediation Patch Bundle — 19 May 2026

This bundle contains drop-in replacements for the issues identified in the
**ATH-TRADER-FINAL-FINTECH-AUDIT-2026-05-19.docx** audit report. Apply in the
order listed; each file is a complete replacement (paste-and-save).

## Re-audit corrections (read first)

After re-verifying the codebase during patch authoring, three findings in the
docx audit are wrong and **do not need fixing**:

| Audit ID | Status | Why |
|---|---|---|
| **TRAD-P0-02** "Close-trade endpoint missing" | ✅ Already implemented | `aeronex-api/src/app/api/trades/[id]/close/route.ts` exists, supports partial close, books realised P&L atomically via `recordTransaction`, audits with severity escalation. **Bulk-close also exists** at `bulk-close/route.ts`. |
| **Audit claim** "Pending orders missing" (Section 14) | ✅ Already implemented | `POST /api/trades` accepts `type: MARKET \| LIMIT \| STOP`; LIMIT/STOP store as `status=PENDING`. PATCH route supports cancel via `status: CANCELED`. |
| **Audit claim** "TraderAgreement DB model missing" (CLI-P0-01) | ⚠️ Partially wrong | `User.acceptedTraderAgreementVersion: Int?` AND `Tenant.traderAgreementVersion: Int?` both exist on schema. The gap is only that `POST /api/trades` doesn't check them. **Covered by patch 04.** |

What the audit got right and what this bundle addresses:

| Patch | Audit ID | Severity | What it fixes |
|---|---|---|---|
| 01 | INFRA-P1-01 | P1 | `/security/audit` page crashes — null-safe filter |
| 02 | INFRA-P2-02 | P2 | Email Drafts filter doesn't follow row after Mark Sent (instructions only — `act()` function patch) |
| 03a + 03b | INFRA-P2-01 | P2 | New `/api/ssl-calendar` endpoint + SSL page wired to it (replaces hardcoded mock tenants) |
| 04 | TRAD-P0-01 + FEED-P0-01 + BRKR-P0-01..03 + CLI-P0-01 | **P0** | `POST /api/trades` precondition block (KYC + agreement + symbol + leverage + group + quote freshness) |
| 05a + 05b | BRKR-P0-04 | **P0** | New `/api/host-info` endpoint + broker middleware enforces tenant path slug |
| 06 | SEC-P1-01 (scaled) | P2 | Add `audit()` to deposit/withdrawal **cancel** branches (instructions only — only gap; approve/reject/settle/fail already audited) |
| 99 | — | — | Smoke test script (grep, prisma generate, tsc, optional HTTP probes) |

## How to apply

```bash
cd /path/to/ATH-Trader

# 1. Copy each replacement file over the original (paths below)
# 2. Run prisma generate (no migration needed — schema already has the fields)
cd aeronex-api && npx prisma generate

# 3. Type-check the api
npx tsc --noEmit

# 4. Run the smoke test
bash ../REMEDIATION-PATCHES-2026-05-19/99-smoke-test.sh
```

## File destinations

| Patch file | Replaces / Adds | Action |
|---|---|---|
| `01-security-audit-page.tsx` | `aeronex-infraos/src/app/security/audit/page.tsx` | Full replacement |
| `02-email-drafts-act-fn-patch.md` | `aeronex-infraos/src/app/email/drafts/page.tsx` | Apply the `act()`-function diff shown |
| `03a-api-ssl-calendar-route.ts` | `aeronex-api/src/app/api/ssl-calendar/route.ts` | **New file** |
| `03b-security-ssl-page.tsx` | `aeronex-infraos/src/app/security/ssl/page.tsx` | Full replacement |
| `04-api-trades-route.ts` | `aeronex-api/src/app/api/trades/route.ts` | Full replacement (the big P0) |
| `05a-api-host-info-route.ts` | `aeronex-api/src/app/api/host-info/route.ts` | **New file** |
| `05b-broker-middleware.ts` | `aeronex-broker-terminal/src/middleware.ts` | Full replacement |
| `06-money-cancel-audit-instructions.md` | (`aeronex-api/src/app/api/money/{deposits,withdrawals}/[id]/route.ts`) | Apply the two `cancel`-branch diffs shown |
| `99-smoke-test.sh` | — | Run from repo root |

Each patch file has a header comment explaining the changes; nothing in this
bundle creates new Prisma migrations, so existing data is untouched.

## What's NOT in this bundle

These are still open and require separate work (out of scope for a single
remediation pass — they need design + product input):

- **Mobile responsive pass + PWA manifest** (MOB-P0-01) — 4-6 engineering days; needs design review.
- **Withdrawal confirmation modal** (CLI-P1-01) — design pattern decision needed (full-screen modal vs. inline confirm).
- **Branding rollback / version history** (INFRA-P1-02) — new `BrandingVersion` table + revert UI.
- **2-sign approval DB-level enforcement** (INFRA-P1-03) — unique constraint migration.
- **Rate limiting on /api/trades** (SEC-P1-02) — pick a rate-limit library + Redis decision.
- **Nightly swap job** (FIN-P1-02) — new cron worker.
- **Push notifications** (MT5 parity gap) — Web Push API + service worker.

These should be planned as a follow-up sprint after this P0 bundle lands.
