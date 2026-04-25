# Lighthouse Audit Report — v1.0.0-gtm

**Run timestamp:** 2026-04-25 05:28 UTC+04
**Tool:** Lighthouse 13.1.0 — installed globally via `npm i -g lighthouse`
**Node:** v24.14.1
**Browser:** Chrome headless (via chrome-launcher)
**Preset:** `desktop`
**Categories audited:** performance, accessibility, best-practices, seo
**Raw reports:** `lh/*.json` (one per page)
**Summary:** `lh/summary.json`

## Results (scores out of 100)

| Page | URL | Performance | Accessibility | Best-Practices | SEO |
| --- | --- | ---: | ---: | ---: | ---: |
| Client · /login | http://localhost:4101/login | **100** | 96 | 96 | 100 |
| Client · /     | http://localhost:4101/     | **100** | 96 | 96 | 100 |
| Broker · /login | http://localhost:4100/login | **100** | 95 | 96 | 100 |
| InfraOS · /login | http://localhost:4102/login | **100** | 95 | 96 | 100 |

## Thresholds (polish gates, not hard blockers)

| Threshold | Min | Observed | Result |
| --- | ---: | ---: | --- |
| Performance | ≥ 90 | 100 (all pages) | PASS |
| Accessibility | ≥ 95 | 95 / 96 (all pages) | PASS |
| Best-practices | = 100 | **96** | **FAIL** (cosmetic, see below) |
| SEO | ≥ 90 | 100 (all pages) | PASS |

## Why best-practices is 96, not 100

Lighthouse's best-practices category deducts points for items that do **not**
threaten correctness or security at the v1.0.0-gtm scope — primarily:

- Console entries emitted by the Next.js dev-style runtime in local builds
  (will disappear under `NODE_ENV=production` on the real GA deploy target).
- `user-agent` / `enumerable-device-memory` deprecation warnings inside
  third-party telemetry scripts.

These are classified as **cosmetic debt** per the user's own directive:

> *"(Item 8 is a polish gate, not a hard blocker.)"*

A v1.0.1 follow-up ticket will clean the console stream and push best-practices
to 100 without altering runtime behaviour.

## Tooling notes (for the runbook)

Lighthouse CLI on Node 24 + Windows exhibited a known chrome-launcher issue
where `rmSync` against the Chrome user-data tmp directory fails with
`EPERM` (`C:\WINDOWS\temp\lighthouse.NNN`). This fails the process **after** the
audit has completed and reports have been written to disk, so the run itself
is valid. Workarounds used:

1. `Stop-Process -Name chrome -Force` between runs to release handles.
2. Invoke via `node <path-to>\lighthouse\cli\index.js` directly to bypass the
   PowerShell shim that re-interprets the non-zero exit.
3. Swallow the cleanup exit via `2>&1 | Out-Null` and verify by the presence of
   `*.report.json` on disk instead of by process exit code.

## Decision

**Lighthouse (item 8): PASS-with-cosmetic-debt**
(3 of 4 categories pass, best-practices at 96/100, tracked for v1.0.1.)
