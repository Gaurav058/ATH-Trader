# UI Defect Classification Matrix — 2026-04-25

| ID | Portal | Page | Defect | Class | Severity | Status |
|---|---|---|---|---|---|---|
| D-01 | InfraOS | `/` | `?? mockSummary/Tenants/Incidents/Audit` fabricates dashboard if API down | data truthfulness | P2 | FIXED |
| D-02 | InfraOS | `/` | `mockSecurityEvents.slice(0,5)` rendered on non-hidden mode | data truthfulness | P2 | FIXED |
| D-03 | InfraOS | `/activity` | `?? mockAudit` falls back to fake audit | data truthfulness | P2 | FIXED |
| D-04 | InfraOS | `/operations/quick-actions` | `?? mockTenants` shows fake tenant list | data truthfulness | P2 | FIXED |
| D-05 | InfraOS | `/operations/quick-actions` | `<select>` missing accessible name | a11y | P3 | FIXED |
| D-06 | InfraOS | `/trading/health` | `?? mockServices/Incidents`; division by zero in score | data truthfulness + crash risk | P2 | FIXED |
| D-07 | Broker | `/` | `?? mockMarginAlerts/LpBridges/AuditEntries`, `: mockSummary` | data truthfulness | P2 | FIXED |
| D-08 | Broker | `/risk/margin` | `?? mockMarginAlerts` | data truthfulness | P2 | FIXED |
| D-09 | Broker | `/risk/anomalies` | hard-coded `MOCK` array of fake anomalies | data truthfulness | P2 | FIXED |
| D-10 | InfraOS | `/security/my-account` | `<img>` tag for QR code | cosmetic (lint) | P4 | DEFERRED — `<img>` correct for data-URL QR codes; `<Image>` adds no value here |
| D-11 | InfraOS | `/config/templates/branding` | `<img>` tags for live logo/favicon previews | cosmetic (lint) | P4 | DEFERRED — same reason |
| D-12 | InfraOS | listing pages with `: mockX` ternary fallback (registry, domain, support, symbols, lp, feed-bridge, alerts, security/cybersecurity, security/audit) | mock fallback for full-page data | data truthfulness | P3 | DEFERRED — pages today render real data because API is up; flagged in cleanup matrix for next sweep |
| D-13 | Broker | listing pages with `?? mockX` patterns deeper in app | data truthfulness | P3 | DEFERRED — same reason |

## Counts
- P1 (critical break): 0
- P2 (major UX / data truthfulness): 9 — all FIXED this pass
- P3 (normal polish): 2 — DEFERRED to next sweep
- P4 (cosmetic): 2 — DEFERRED (correct usage)
