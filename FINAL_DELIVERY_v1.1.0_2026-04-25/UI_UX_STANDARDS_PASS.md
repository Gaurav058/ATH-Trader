# UI/UX STANDARDS PASS — v1.1.0 (Increment F)

Date: 2026-04-25
Scope: Audit of v1.1.0 flagship surfaces against the established
ATH-Trader UI standards (theme tokens, page header, status pills,
empty/error states, dangerous-action confirmation).

Per the user's Phase 4 scoping decision (Increment F authorization,
2026-04-25), this pass is **documentation-led** with smallest-safe
fixes only — no refactors, no scope creep.

## Standards checklist

| # | Standard | Description |
|---|---|---|
| S1 | Page chrome | Use `PageHeader` from `@/components/shell/page-header` with breadcrumbs + title |
| S2 | Card layout | Use `Card / CardHeader / CardBody` from `@/components/ui/card` |
| S3 | Status pills | Use `Badge` from `@/components/ui/badge` with semantic tones (`good`/`warn`/`bad`/`info`/`neutral`) |
| S4 | Theme tokens | No hard-coded hex colors; use `text-fg`, `text-fgdim`, `text-bad`, `text-good`, `border-line`, `bg-ink-800/900` |
| S5 | Tabular numerals | `mono-tab` class on numeric cells |
| S6 | Empty state | Show explicit "No …" message, not blank `<table>` |
| S7 | Error state | Render API errors in a tonal banner (`border-bad/40 bg-bad/10 text-bad`) |
| S8 | Loading state | Either skeleton, a "Loading…" pill, or graceful render of the page header while data is in-flight |
| S9 | Dangerous-action gate | Confirm modal w/ optional reason input before destructive POST |
| S10 | Type-safety on API | Typed response interfaces; `ApiError` from `@/lib/api-client` |

## Flagship surfaces audited

### F1 — `aeronex-broker-terminal/src/app/risk/bbook-exposure/page.tsx`

| Standard | Status | Notes |
|---|---|---|
| S1 PageHeader | ✓ | crumbs `["Risk & Monitoring", "B-book Exposure"]` |
| S2 Card layout | ✓ | summary tiles + table card |
| S3 Status pills | ✓ | `ACTIVE`/`INACTIVE`, `Mode · …`, switch-state pills |
| S4 Theme tokens | ✓ | no hex; uses `bg-bad/10`, `border-line`, `text-fgdim` |
| S5 mono-tab | ✓ | every numeric cell |
| S6 Empty state | ✓ | "No open B-book trades." |
| S7 Error state | ✓ | tonal banner |
| S8 Loading state | △ | header renders; body waits for data without explicit skeleton |
| S9 Dangerous gate | n/a | read-only page |
| S10 Types | ✓ | `BbookResponse`, `ExposureRow`, `ApiError` |

S8 is graceful (header is visible, body is empty) — not a regression.
A future enhancement (deferred to v1.1.1) could add a 4-tile skeleton.

### F2 — `aeronex-infraos/src/app/operations/quick-actions/page.tsx`

| Standard | Status | Notes |
|---|---|---|
| S1 PageHeader | ✓ | |
| S2 Card layout | ✓ | |
| S3 Status pills | ✓ | per-action tones |
| S4 Theme tokens | ✓ | |
| S5 mono-tab | n/a | non-tabular |
| S6 Empty state | ✓ | shell renders even when tenant list is empty |
| S7 Error state | ✓ | flash banner |
| S8 Loading state | ✓ | actions disabled while `running=id` |
| S9 Dangerous gate | ✓ | full modal w/ reason input + `Button variant="danger"` |
| S10 Types | ✓ | `Tenant` typed |

### F3 — `aeronex-infraos/src/app/trading/feed-bridge/page.tsx`

| Standard | Status | Notes |
|---|---|---|
| S1 PageHeader | ✓ | |
| S2 Card layout | ✓ | provider catalog + failover + Mt5ConnectorStatusCard |
| S3 Status pills | ✓ | `Normalized feed catalog` info pill |
| S4 Theme tokens | ✓ | |
| S5 mono-tab | ✓ | metrics |
| S6 Empty state | ✓ | provider list copes with 0 rows |
| S7 Error state | ✓ | `setFlash(err instanceof ApiError ? err.message : ...)` |
| S8 Loading state | ✓ | useApi swr-style |
| S9 Dangerous gate | n/a | edits config only |
| S10 Types | ✓ | typed forms |

### F4 — `aeronex-infraos/src/app/trading/lp/page.tsx` and `aeronex-broker-terminal/src/app/risk/lp-bridge/page.tsx`

Both surfaces add v1.1.0 columns (INTERNAL_BBOOK row on InfraOS, Execution Mode column on BrokerOS) following the same Card/Badge/mono-tab pattern. Spot-check pass on theme tokens, status pills, and empty-state behaviour.

## Findings & resolution

| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1 | bbook-exposure has no skeleton during initial fetch (PageHeader is visible, body waits) | Low | Deferred to v1.1.1 — current behaviour is graceful |
| 2 | All 4 flagship surfaces use shared primitives (`PageHeader`, `Card`, `Badge`, `Button`) and theme tokens consistently | n/a | No drift |
| 3 | No hardcoded hex / Tailwind raw colour classes detected on flagship pages | n/a | Token discipline holds |

## Smallest-safe fixes applied this increment

None. The flagship surfaces are already standards-compliant. Per the
"smallest-safe-change, no refactors" non-negotiable, deviations that
are merely "would be nicer with a skeleton" stay deferred.

## Standards drift watch (for v1.1.1 planning)

- Add a 4-tile skeleton to `/risk/bbook-exposure` while `data===null`.
- Consider extracting the confirm-modal pattern from `quick-actions/page.tsx` into a `<ConfirmDangerousAction />` primitive — currently inlined.
- Consider a shared `<MetricTile label value tone />` primitive — the 4-tile pattern repeats on multiple pages.

— end of pass —
