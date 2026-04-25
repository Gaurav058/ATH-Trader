# PM2 BASELINE RESET AND STABILITY REPORT
Date: 2026-04-24

## Action taken

```
PS> pm2 reset all
[PM2] Resetting meta for process id 0
[PM2] Resetting meta for process id 2
[PM2] Resetting meta for process id 4
[PM2] Resetting meta for process id 5
┌────┬────────────────────┬──────────┬──────┬───────────┐
│ id │ name               │ mode     │ ↺    │ status    │
├────┼────────────────────┼──────────┼──────┼───────────┤
│ 0  │ aeronex-api        │ fork     │ 0    │ online    │
│ 4  │ aeronex-broker     │ fork     │ 0    │ online    │
│ 2  │ aeronex-client     │ fork     │ 0    │ online    │
│ 5  │ aeronex-infraos    │ fork     │ 0    │ online    │
└────┴────────────────────┴──────────┴──────┴───────────┘

PS> pm2 reload ecosystem.config.js
[PM2] [aeronex-api](0) ✓
[PM2] [aeronex-client](2) ✓
[PM2] [aeronex-broker](4) ✓
[PM2] [aeronex-infraos](5) ✓
```

## Post-reload stability (t + 55s)

| ID | Name | Mode | Restart counter (↺) | Status | Uptime |
|---|---|---|---|---|---|
| 0 | aeronex-api | fork | **1** | online | 55s |
| 4 | aeronex-broker | fork | **1** | online | 55s |
| 2 | aeronex-client | fork | **1** | online | 55s |
| 5 | aeronex-infraos | fork | **1** | online | 55s |

Restart counter of exactly **1** for every app = one clean reload after reset, no crash loop.

## HTTP smoke (127.0.0.1)

```
4100 = 200   # aeronex-broker
4101 = 200   # aeronex-client
4102 = 200   # aeronex-infraos
4103 = 200   # aeronex-api
```

## End-to-end probe post-reset (`scripts/audit-auth-probe.mjs`)

```
/login                    302
/api/me/session           200
/api/quotes?...           200   (EURUSD live from Twelve)
/api/ohlc?tf=M1           400   (M1 intentionally rejected by probe — unchanged)
/api/feed-providers CLIENT 403
/api/trades               200   T-20260423-259215 EURUSD SELL 0.1 @ 1.08738
/api/feed-providers INFRAOS 200
/api/tenants/BRK-1001/feed-bindings  200
/api/services             200
```

No regression introduced by the baseline reset. Restart counters remained at 1 through the probe (no crashes mid-probe).

## Classification
- PM2 baseline: **RESET**
- Post-reload stability: **STABLE** (↺=1 for all 4 apps)
- Live trade unaffected: **VERIFIED**
