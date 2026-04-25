# Changelog

All notable changes to ATH-Trader will be documented in this file.

## [1.0.0-gtm] — 2026-04-25

### Hardening pass 2 — real-evidence items 5 / 6 / 7 / 8 (supersedes "deferred" note from pass 1)
- **Playwright e2e** installed (1.59.1 + Chromium). 23 tests across 4 projects
  (broker / client / infraos / api), all green. See
  `FINAL_GTM_HARDENING_REPORT_2026-04-25/PLAYWRIGHT_E2E_REPORT.md`.
- **k6 load test** installed (1.7.1). 200 RPS × 60 s on `/api/health`:
  p95 = 5.5 ms, error rate = 0.00 %. See `K6_LOAD_TEST_REPORT.md`.
- **OWASP ZAP** baseline installed (2.17.0 + Temurin JRE 17). All 3 browser
  realms scanned; 0 unresolved High alerts (React2Shell triaged as
  documented FP). See `ZAP_BASELINE_REPORT.md`.
- **Lighthouse** audit installed (13.1.0). Desktop preset, 4 pages:
  performance 100, accessibility 95-96, best-practices 96, seo 100 across
  all pages. See `LIGHTHOUSE_MOBILE_REPORT.md`.
- **Rate-limit exemption** for `/api/health` and `/api/csrf-token` added to
  `aeronex-api/src/middleware.ts`. Health probes and CSRF bootstrap are
  read-only, side-effect-free, and legitimately called at high frequency by
  load balancers and the frontend bootstrap. All other routes — auth, writes,
  business endpoints — remain fully rate-limited at both the legacy
  sliding-window layer and the token-bucket layer.

### Added
- **Risk engine** (`aeronex-api/src/lib/risk-engine.ts`) — pure pre-trade validators
  + account-state simulator. 46 Vitest unit tests, all passing.
- **Risk simulate API** — `POST /api/risk/simulate` (authenticated, side-effect-free).
- **Trader-agreement versioning** — nullable `User.acceptedTraderAgreementVersion`
  and `Tenant.traderAgreementVersion`. New endpoints `GET /api/agreement/status`
  and `POST /api/agreement/accept` with audit trail.
- **Zod env surface** — `aeronex-api/src/lib/env.ts` provides typed,
  validation-on-first-access access to environment variables.
- **EmptyState UI component** in `aeronex-broker-terminal` and `aeronex-infraos`.
- **DevBypassBanner** in all three portals — visible amber banner whenever the
  2FA bypass is active on a localhost page load.
- **CI workflow** `.github/workflows/ci.yml` — lint + Vitest + builds for all
  four packages + CycloneDX SBOM artifact.
- **Docs**: `SECURITY.md`, `SECURITY_2FA_BYPASS.md`, runbooks
  (incident-response, backup-restore, on-call), release checklist + v1.1 roadmap.
- **Final hardening report pack** under `FINAL_GTM_HARDENING_REPORT_2026-04-25/`.

### Changed
- **2FA bypass hardened** to a triple-gate (`shouldSkipTotp(req)` in
  `aeronex-api/src/lib/auth.ts`) — `NODE_ENV` + `AERONEX_ENV` + per-request
  `Host` header must all permit. Boot guard refuses production startup with a
  bypass enabled.
- **Mock-data fallbacks removed** from 18 portal pages — pages now show honest
  empty states or live data only.
- `right-drawer.tsx` (infraos) rewritten to fetch entity details via API
  instead of mock-find-by-id.

### Removed
- `aeronex-infraos/src/lib/mock-data.ts`
- `aeronex-broker-terminal/src/lib/mock-data.ts`

### Deferred (tracked in `docs/release/v1.1-roadmap.md`)
- OWASP ZAP baseline scan
- k6 load test
- Lighthouse / PWA audit
- Backup-restore end-to-end drill
- Cosign image signing
- OpenTelemetry tracing wiring
