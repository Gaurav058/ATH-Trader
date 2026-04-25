# RUNTIME AND PM2 VALIDATION REPORT
Series: FINAL_ZERO_ERROR_VALIDATION_2026-04-24

## 1. PM2 process list

| id | name            | mode | ↺ | status | uptime |
|----|-----------------|------|---|--------|--------|
| 0  | aeronex-api     | fork | 1 | online | 58m    |
| 2  | aeronex-client  | fork | 1 | online | 58m    |
| 4  | aeronex-broker  | fork | 1 | online | 58m    |
| 5  | aeronex-infraos | fork | 1 | online | 58m    |

Restart counter unchanged from prior Final-Full-Audit-Cleanup pass baseline.

## 2. HTTP smoke

```
http://127.0.0.1:4100 (broker)  → 200
http://127.0.0.1:4101 (client)  → 200
http://127.0.0.1:4102 (infraos) → 200
http://127.0.0.1:4103 (api)     → 200
```

## 3. PM2 log review (last 30 err lines)

Findings in recent logs — all **expected, non-critical**:

| Signature | Category | Action |
|---|---|---|
| `env-guard WARN: DISABLE_2FA_FOR_LOCAL_TESTING=1 (Non-production: continuing with warnings.)` | Dev-profile env-guard output; correct behaviour in non-prod | None — prod deploy must unset this flag; FATAL-exits if set in strict prod |
| `DeprecationWarning: util._extend API is deprecated (DEP0060)` | Node internal (emitted inside Next.js dev-proxy) | None — not our code |
| `Failed to proxy /api/quotes/stream ECONNRESET` | SSE stream: client disconnected mid-stream | None — normal for long-lived SSE when browser navigates away |
| `[AggregateError: ECONNREFUSED]` (single historical occurrence) | Transient during a prior restart | None — no recurrence |

**No FATAL exits. No unhandled promise rejections. No crash loops. No abnormal restart churn.**

## 4. Stable-boot check
Uptime = 58m continuous across all four apps with the baseline restart counter (=1). This exceeds the stability threshold required for a release gate.

## 5. Post-fix revalidation
After the surgical fixes in [SURGICAL_FIXES_APPLIED.md](SURGICAL_FIXES_APPLIED.md), the HTTP smoke was re-run:

```
4100 200
4101 200
4102 200
4103 200
```

PM2 counters did not change (fixes are in non-runtime scripts; no restart required).

## 6. Status
**RUNTIME VALIDATION — PASS.**
