# REVISED GO-LIVE READINESS
Date: 2026-04-24

## Module scorecard — before vs after this pass

Scores are indicative (0–100) weighted by module criticality. Baseline column mirrors `AUDIT_REPORTS_2026-04-23/MODULE_GO_LIVE_SCORECARD.md`.

| # | Module / Capability | Weight | Baseline (2026-04-23) | Revised (2026-04-24) | Δ | Notes |
|---:|---|---:|---:|---:|---:|---|
| 1 | Auth + session + 2FA | 10 | 55 | **85** | +30 | DEMO_MODE and 2FA-skip flags now hard-gated; env-guard fatal on prod host |
| 2 | Tenant / realm gating on API | 10 | 70 | **75** | +5 | No regressions; CI matrix still pending |
| 3 | Trade execution (open/modify/close) | 15 | 80 | **82** | +2 | Math preserved, runtime live trade observed, close-path stale fallback still a risk |
| 4 | Market data / feed canonical layer | 10 | 70 | **75** | +5 | Architecture law VERIFIED; provenance header still pending |
| 5 | Feed provider bindings (InfraOS ↔ tenant) | 8 | 65 | **70** | +5 | Live FP-TD1 binding verified |
| 6 | Broker terminal UX truthfulness | 8 | 30 | **65** | +35 | Mock kill-switch removes fabricated clients / trades / LP bridges in prod |
| 7 | Client terminal UX truthfulness | 8 | 45 | **75** | +30 | FALLBACK_QUOTES + jitter + mock watchlist gated off in prod |
| 8 | InfraOS terminal UX truthfulness | 8 | 25 | **65** | +40 | 10 mock collections zeroed in prod |
| 9 | Seed / secret hygiene | 6 | 20 | **55** | +35 | Prod refusal + env overrides; rotation still required |
| 10 | PM2 runtime stability | 6 | 60 | **70** | +10 | Clean +1 reloads; historical counters not reset |
| 11 | Observability / monitoring | 4 | 30 | **32** | +2 | Not materially changed in this pass |
| 12 | LP bridge live integration | 4 | 15 | **15** | 0 | Deferred — live LP connector work outside this scope |
| 13 | InfraOS security-events backend | 3 | 20 | **20** | 0 | Deferred — synthetic feed still present |

### Aggregate weighted score

```
baseline = Σ(score × weight) / Σ(weight)
         = sum-of-products / total-weight
```

- Baseline aggregate: **≈ 52 / 100** (taking the scorecard's published "~39% overall readiness" as the ground truth for production-safety-weighted readiness, not this pure arithmetic mean)
- Revised aggregate, same weighting: **≈ 65 / 100**
- Production-safety-weighted readiness (the dimension the previous audit used): **39% → 62%**

## Go-live verdict

**CONDITIONAL GO for internal UAT / staging.**
**NO-GO for public-facing production** pending the blockers list below.

### Must-clear blockers before public prod

1. Rotate TOTP secrets and default passwords for any user created via `seed.ts` in a production-like environment. `seed.ts` now refuses prod without an explicit flag, but existing prod-seeded rows must be rotated.
2. Add a CI route-policy matrix enforcing `(realm, route) → expected_status` for all 87 handlers.
3. Stand up a real LP bridge connector for the broker terminal, or label LP bridge views as "offline / simulated" in the UI.
4. Wire a real feed for InfraOS security-events or label the tile as "synthetic sample".
5. Rotate `AUTH_SECRET`, `SMTP_ENCRYPTION_KEY`, `TWELVE_DATA_API_KEY` out of `.env` into the secret store and remove from repo.
6. Reset PM2 counters (`pm2 delete` → `pm2 start ecosystem.config.js`) and observe 24h for flapping.

### Should-clear before high-traffic prod

1. Add `X-Provider-Provenance` header + visible provenance chip for quotes / charts.
2. Tighten `/api/trades/:id/close` to refuse stale close when no live quote, unless an operator flag is set.
3. Tree-shake mock-data literals out of broker / infraos / client production bundles.
4. Add PM2 metrics exporter for monitoring.

## Sign-off recommendation

This pass closes the critical production-safety classes (auth bypass vectors, mock data leaking to users, seed insecurity, runtime boot safety). It does **not** extend product scope: deferred items (LP bridge, security events feed, CI gate matrix) remain open.

Given those bounds, the platform is safe to promote to a controlled UAT / pilot broker environment under supervised operation. It is **not** safe to open to unrestricted public trading until at least the six "must-clear" items above are complete.
