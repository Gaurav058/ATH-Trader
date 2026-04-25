# DATA / SEED / MOCK RESET REPORT
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

## 1. Remaining test / demo / QA accounts
As of the Final-Go-Live-Lock pass (2026-04-24), DB state:

- 8 users remain, all with `twoFactorEnabled=false`, `twoFactorSecret=null`, `mustChangePassword=true`.
- 5 QA / seeded test rows hard-deleted (`testuser_*`, `qa.*`, `qa-test-*`).
- 2 ambiguous accounts force-reset (`jhon@example.com`, `raj@gmail.com`).
- 1 demo account still present (`trader@example.com`) — retained pending settlement of open position `T-20260423-259215`. Flagged in [FINAL_OPERATIONS_READINESS_2026-04-24/FINAL_PRE_GO_LIVE_OPERATIONS_DECISION.md §10](../FINAL_OPERATIONS_READINESS_2026-04-24/FINAL_PRE_GO_LIVE_OPERATIONS_DECISION.md) as a pre-public-traffic operator task.

**This pass**: no further DB mutations. The account in question has an open financial position that must be settled before deletion. **CORRECT STATE.**

## 2. Mock data modules
| Module | Status | Reason to keep |
|---|---|---|
| `aeronex-infraos/src/lib/mock-data.ts` | **PRESERVE** | Emptied at module init when `NEXT_PUBLIC_ALLOW_MOCK≠1`. Prod-safe. |
| `aeronex-broker-terminal/src/lib/mock-data.ts` | **PRESERVE** | Same. |

Both modules contain the guard:

```ts
if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_MOCK !== "1") {
  // clear all exported arrays
}
```

21 UI pages currently import from these modules. They are the cosmetic fallback when a `/api/*` call returns empty (e.g., first-boot). In strict prod the arrays are empty and UI renders the real empty-state. **No change required.**

Removing the modules would require rewriting 21 pages to remove fallback imports; that is a product refactor, not cleanup. Defer.

## 3. Synthetic / demo assets
- LP bridge metrics page, security events, alerts security card, dashboard security panel — all already gated by `SYNTHETIC_PANELS_HIDDEN` (prior pass). When `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` in public prod, these render a banner + empty dataset instead of synthetic data. **CORRECT STATE.**
- No additional synthetic assets found in runtime trees.

## 4. Obsolete seed helpers
- `aeronex-api/prisma/seed.ts` — **PRESERVE**. Still useful for fresh dev/UAT host provisioning. FATAL-refuses in prod.
- No additional seed helpers found.

## 5. Stale provider placeholders
- DB provider registry rows for non-Twelve providers (FP-001..FP-005) — retained as disabled in production. Their PROD bindings were cleared in the prior pass (only FP-TD1 retains a PROD binding on BRK-1001). **CORRECT STATE.**
- `isProviderAllowedInProd()` rejects any non-Twelve provider at runtime regardless of enablement.

## 6. Leftover cleanup scripts
| Script | Status | Note |
|---|---|---|
| `scripts/remove-legacy-prod-bindings.ts` | 🟡 CONDITIONAL | One-shot; kept as re-runnable audit tool. Operator may delete. |
| `scripts/seeded-user-cleanup.ts` | 🟡 CONDITIONAL | Same. |
| `scripts/prod-provider-normalise.ts` | 🟡 CONDITIONAL | Same. |

No deletion this pass. Flagged for operator review.

## 7. Dead fixtures / fake quotes
None found in runtime trees. All fake-quote generation flows route through the `internal-simulated` adapter which is hard-blocked in strict prod.

## 8. Production DB posture (re-asserted)

```
Feed providers:       FP-TD1 (twelve-data) active in PROD — only Twelve
Tenant PROD bindings: 1 row (BRK-1001 → FP-TD1)
Users:                8 rows, all with forced password reset + wiped TOTP
Seed runs in prod:    FATAL-refused
Dangerous flags:      absent (env-guard would FATAL-exit if set)
```

## 9. Conclusion

No data / seed / mock destructive changes are required this pass. The destructive cleanup was fully executed in the prior Final-Go-Live-Lock pass; state is preserved and verified. **DATA STATE CLEAN.**
