# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.0.x (gtm) | ✅ |
| < 1.0   | ❌ |

## Reporting

Email `security@aeronex.example` with reproduction steps. We aim for an initial
response within two business days.

Do **not** open public GitHub issues for security reports.

## Hardening Inventory (v1.0.0-gtm)

- TOTP enforced by default; bypass requires triple-gate (see [SECURITY_2FA_BYPASS.md](./SECURITY_2FA_BYPASS.md)).
- Boot-time env guard refuses unsafe configurations in `production` / `AERONEX_ENV=prod`.
- All money mutations go through `recordTransaction()` (transactional, audited).
- All admin actions write `AuditEntry` rows with actor, role, target, severity.
- CSRF cookie distribution via per-portal middleware; API validates `X-CSRF-Token`.
- Pre-trade risk engine (pure, deterministic) + 46 unit tests.

## Known Deferred Items

These are **not** claimed as completed for v1.0.0-gtm — they are scheduled for
v1.1 and tracked in [release/v1.1-roadmap.md](./release/v1.1-roadmap.md):

- OWASP ZAP baseline scan (execution-pending)
- k6 load test (execution-pending)
- Lighthouse / PWA audit (execution-pending)
- Backup-restore drill (procedure documented; not yet exercised end-to-end)
- Cosign image signing (CI placeholder only)
