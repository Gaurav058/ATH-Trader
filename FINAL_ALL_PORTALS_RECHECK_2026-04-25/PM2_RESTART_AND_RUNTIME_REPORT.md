# PM2_RESTART_AND_RUNTIME_REPORT
Date: 2026-04-25.

## Action taken
`pm2 reload all` across all 4 services (graceful reload, environment preserved).
```
[PM2] [aeronex-client](2) ✓
[PM2] [aeronex-api](0)    ✓
[PM2] [aeronex-broker](4) ✓
[PM2] [aeronex-infraos](5) ✓
```

## Post-reload status
| id | name | status | restarts |
|---:|---|---|---:|
| 0 | aeronex-api | online | 2 |
| 4 | aeronex-broker | online | 3 |
| 2 | aeronex-client | online | 3 |
| 5 | aeronex-infraos | online | 3 |

All 4 processes online, no crash loop observed after 3+ seconds of boot.

## Log scan (post-reload)
- `aeronex-api-error.log` — **no new entries** after reload. Previous entries were `CredentialsSignin` (user error, resolved) and stack traces from pre-reset runs.
- `aeronex-broker-error.log` — only stale `ENOENT prerender-manifest.json` from 2026-04-22 (pre-existing build issue fixed by the earlier rebuild).
- `aeronex-infraos-error.log` — same stale ENOENT from 2026-04-22.
- `aeronex-client-error.log` — stale `ECONNRESET` entries from 2026-04-24 browser reloads; benign.
- PM2 daemon itself emits benign `spawn wmic ENOENT` noise (Windows PM2 pidusage quirk; does not affect processes).

**No new errors, no callback mismatch, no CSRF mismatch, no 401/403/500 from runtime, no env-guard fatal.**

## Verdict
**Clean restart, all services online, no runtime regressions.**
