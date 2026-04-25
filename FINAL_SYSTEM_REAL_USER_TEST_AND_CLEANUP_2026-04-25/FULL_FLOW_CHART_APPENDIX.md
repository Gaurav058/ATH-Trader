# Full Flow Chart Appendix (Optional)

**Date:** 2026-04-25
Companion to [END_TO_END_FLOW_TREE_REPORT.md](END_TO_END_FLOW_TREE_REPORT.md). Adds compact swim-lane charts for the 8 flagships.

---

## Deposit (swim lane)

```
CLIENT                BROKER                API                  DB
  │                     │                    │                   │
  │ submit deposit ───────────────────────▶ POST /money/deposits │
  │                     │                    │ persist Deposit ─▶│
  │                     │                    │ audit WARN        │
  │                     │ ◀── new row ───────│                   │
  │                     │ approve ──────────▶│ PATCH ../[id]     │
  │                     │                    │ credit balance ──▶│
  │ ◀── status: APPROVED, balance ▲          │ audit CRIT        │
```

## Withdrawal (swim lane)

```
CLIENT                BROKER                API                  DB
  │ submit withdraw ───────────────────────▶ POST /money/withdrawals
  │                     │                    │ persist Withdrawal ▶
  │                     │ ◀── queue row ─────│ audit WARN
  │                     │ approve ──────────▶│ PATCH ../[id]
  │                     │                    │ debit balance ──▶
  │ ◀── status, balance ▼                    │ audit CRIT
```

## Trade Execution (swim lane)

```
CLIENT                BROKER                API                  DB
  │ open trade ───────────────────────────▶ POST /trades
  │                     │                    │ resolve quote (Twelve in PROD)
  │                     │                    │ persist Trade
  │                     │                    │ audit CRIT
  │ ◀── /positions ▲    │ ◀── /trades ▲      │
  │                     │ bulk close ───────▶ POST /trades/bulk-close
  │                     │                    │ settle, P&L, balance
  │ ◀── /positions ▼ history ▲               │ audit CRIT
```

## KYC (swim lane)

```
CLIENT                BROKER                API                  DB
  │ submit kyc ────────────────────────────▶ POST /me/kyc
  │                     │                    │ persist Submission
  │                     │ ◀── queue ─────────│ audit CRIT
  │                     │ approve/reject ───▶ POST /clients/[id]/kyc
  │                     │                    │ Client.kycStatus updated
  │ ◀── badge updated   │                    │ audit CRIT
```

## Trader Agreement (linear)

```
CLIENT
  /register → POST /api/auth/register → User.agreedToTermsAt = now()
  → /api/me echoes timestamp; broker /clients/[id] sees it.
  ── Re-acceptance on version change = DEFERRED GOVERNANCE
```

## Tenant Management (linear)

```
INFRAOS
  POST /api/tenants     → Tenant + bindings + features                 → audit CRIT
  PATCH /api/tenants/[id] → status: LIVE/SUSPENDED/RESTRICTED/MAINT/ARCHIVED → audit CRIT
  PATCH /api/tenants/[id]/features → flag toggles                     → audit CRIT
  → Reflection: broker/client login gates honor status.
```

## Feed / LP Control (linear)

```
INFRAOS
  POST /api/feed-providers (PROD twelve-only at PATCH layer)
  POST /api/lps
  POST /api/tenants/[id]/feed-bindings (PROD: rejects non-twelve)
  POST /api/tenants/[id]/lp-bindings
  → /api/quotes, /api/ohlc resolve binding at runtime
  → Degraded: 503 + X-Provider-Reason
  → audit CRIT on every binding mutation
```

## Emergency Freeze (linear)

```
INFRAOS
  POST /api/actions {action:'emergency-freeze', tenantId, reason}
   ├─ Tenant.status = SUSPENDED
   ├─ Client.status = FROZEN (bulk)
   ├─ Account.status = FROZEN (bulk)
   ├─ Incident.create(severity=SEV1)
   └─ audit CRIT (reason + counts)
  → broker login → 403; client login → 403
```

---

## MFA Reset / Session Revoke (compact)

```
BROKER /clients/[id] ▶ Reset MFA            POST /clients/[id]/reset-mfa     → User.twoFactor* cleared    → audit CRIT
BROKER /clients/[id] ▶ Revoke Sessions      POST /clients/[id]/revoke-sessions → Session[] deleted          → audit CRIT
Probed unauth this pass: both → 403
```
