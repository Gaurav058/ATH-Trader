# FINAL DELIVERY REPORT — v1.1.0

Date: 2026-04-25
Operator: Increment G (final validation + tag)

## Pre-tag validation

| Gate | Result |
|---|---|
| `git tag --list "v1.0.0-gtm"` exists | ✓ baseline present |
| Vitest (aeronex-api) `npm test -- --run` | ✓ 98/98 across 7 files |
| Playwright e2e `npx playwright test` | ✓ 23/23 across 4 projects |
| pm2 services online (api/broker/client/infraos) | ✓ 4/4 (ports 4103/4100/4101/4102) |
| HTTP /api/risk/bbook-exposure responds 401 unauth | ✓ (auth-gated, route mounted) |
| DB invariant: tenants = 1 (`ZRT-2001`) | ✓ |
| DB invariant: users = 7 (3 INFRAOS + 3 BROKER + 1 CLIENT) | ✓ |
| DB invariant: 1 feed binding (twelve-data, isDefault=true) | ✓ |
| DB invariant: 1 LP binding (INTERNAL_BBOOK, executionMode=B-book) | ✓ |
| SystemConfig `mt5_connector_prod_eligible` = "false" (Twelve-only PROD law) | ✓ |
| SystemConfig `mt5_connector_enabled` = "false" | ✓ default-OFF preserved |
| SystemConfig `bbook_execution_enabled` = "false" | ✓ default-OFF preserved |
| SystemConfig `data_reset_enabled` = "false" | ✓ default-OFF preserved |
| All 4 Zerith users have `mustChangePassword=true` | ✓ |
| Credentials file gitignored (`git check-ignore` returns path) | ✓ |
| Backup file gitignored (`pre-reset-backup.sql`) | ✓ added to `.gitignore` |
| Pre-reset backup sha256 captured in `DATA_RESET_REPORT.md` | ✓ |
| No regression vs v1.0.0-gtm baseline (70 → 98 tests) | ✓ +28 cases, none lost |

## Decision

**READY**

All gates pass. Twelve-only PROD law remains intact. No plaintext password
echoed to chat or git-tracked files. v1.1.0 may be tagged and pushed.

## Increment summary

| Increment | Scope | Result |
|---|---|---|
| A | MT5 connector adapter + 12 tests | committed `d62ae11` |
| B | Schema migration + async prod-lock + 8 tests | committed `d62ae11` |
| C | UI rows (switches, MT5 card, exec-mode column) | committed `87c5c2b` |
| D | /risk/bbook-exposure + API + 8 tests | committed `e48ae6e` |
| E | Destructive reset + Zerith provisioning | committed `3b98df7` |
| F | UI/UX standards pass (4 flagship surfaces) | committed `155bd0c` |
| G | Final validation + release notes + tag v1.1.0 | this report |

## Artefacts on disk (this folder)

- `pre-reset-backup.sql` (gitignored — local restore artefact)
- `CREDENTIALS_HANDOVER.local.md` (gitignored — plaintext passwords, deliver out-of-band)
- `DATA_RESET_REPORT.md` (committed)
- `UI_UX_STANDARDS_PASS.md` (committed)
- `RELEASE_NOTES_v1.1.0.md` (committed)
- `FINAL_DELIVERY_REPORT.md` (this file, committed)

## Tag command

```
git tag -a v1.1.0 -m "ATH-Trader v1.1.0 — Zerith Markets B-book Edition"
```

Push (with --follow-tags) is authorized per pre-flight Q6 contingent on this report's READY decision.
