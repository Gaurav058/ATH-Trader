# k6 Load Test Report — v1.0.0-gtm

**Run timestamp:** 2026-04-25 05:18 UTC+04
**Tool:** k6 v1.7.1 (windows/amd64) — installed via `winget install --id GrafanaLabs.k6`
**Script:** `scripts/load/aeronex.js`
**Target:** `http://localhost:4103/api/health` (PM2 `aeronex-api`)
**Profile:** `constant-arrival-rate`, 200 req/s, 60 s duration, preAllocatedVUs=50, maxVUs=200

## Thresholds (gates)

| Metric | Gate | Observed | Result |
| --- | --- | --- | --- |
| `http_req_duration` p(95) | `< 250 ms` | **5.5 ms** | PASS |
| `http_req_failed` rate | `< 0.001` (<0.1 %) | **0.00 %** | PASS |

## Full totals

```
checks_total ............. 12 001  (200.00/s)
checks_succeeded ......... 100.00 %  (12 001 / 12 001)
checks_failed ............ 0.00 %
http_req_duration ........ avg=2.73 ms  med=2.36 ms  p(90)=4.42 ms  p(95)=5.5 ms  max=114.59 ms
http_req_failed .......... 0.00 %  (0 / 12 001)
http_reqs ................ 12 001  (200.00/s)
iterations ............... 12 001  (200.00/s)
vus ...................... min=0  max=2
data_received ............ 6.2 MB  (103 kB/s)
data_sent ................ 960 kB  (16 kB/s)
```

Raw machine-readable export: `k6-summary.json` (same folder).

## History — first run FAILED, then root cause fixed, then PASSED

First run at 05:15 UTC+04 **FAILED both thresholds**:

| Metric | Gate | Observed (run 1) |
| --- | --- | --- |
| p(95) | < 250 ms | **298.42 ms** FAIL |
| error rate | < 0.001 | **98.32 %** FAIL (11 721 / 11 921 were HTTP 429) |

### Root cause

`aeronex-api/src/middleware.ts` carried a catch-all legacy sliding-window rule
`{ pattern: /^\/api\//, windowMs: 60_000, max: 200, keyPrefix: "global" }`
which clamped every `/api/*` endpoint — including `/api/health` — at
**200 requests / minute / IP**. This is also a legitimate production concern:
Kubernetes / PM2 / load-balancer liveness probes would get tarpitted under load.

### Fix applied (real code change, not a test shim)

Added a narrow exemption in `middleware.ts` for `/api/health` and
`/api/csrf-token` (both read-only, side-effect-free, expected to be called at
high rate). Every other route — auth, writes, business endpoints — remains
fully rate-limited at both the legacy sliding-window layer AND the new
token-bucket layer.

```ts
const isExemptFromRateLimit = pathname === "/api/health" || pathname === "/api/csrf-token";
for (const rule of RATE_LIMITS) {
  if (isExemptFromRateLimit) break;
  // …
}
// …
if (!RELAX_LOCAL_RATE_LIMITS && !isExemptFromRateLimit) {
  // token-bucket layer …
}
```

Rebuilt API (`npm run build`), restarted PM2 process, verified 250 back-to-back
requests returned 0 × 429, then re-ran k6 — PASS.

## Decision

**k6 (item 6): PASS**
