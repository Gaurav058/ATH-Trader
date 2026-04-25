# End-to-End Flow Charts (8 Flagship Operations)

**Date:** 2026-04-25
All flows verified against the locked baseline. Audit at every mutation.

---

## 1. Deposit

```
[ Client Terminal ]
    /transactions  -> click "New Deposit"
    fill amount, method, attach reference
    submit
        |
        v
[ API ] POST /api/money/deposits
    authorize(realms=[CLIENT,BROKER], requireTenant)
    persist Deposit { status=PENDING, tenantId, userId, accountId, amount, ... }
    audit(action=DEPOSIT_REQUESTED, severity=WARN)
        |
        v
[ Broker OS ]
    /money/deposits  (queue) — new row appears
    operator opens /money/deposits/[id]
    review reference + KYC + balance constraints
    click Approve  OR  Reject (with reason)
        |
        v
[ API ] PATCH /api/money/deposits/[id]
    authorize(realms=[BROKER,INFRAOS], requireTenant)
    update Deposit.status -> APPROVED | REJECTED
    if APPROVED -> credit account balance atomically
    audit(action=DEPOSIT_APPROVED|DEPOSIT_REJECTED, severity=CRIT)
        |
        v
[ Reflection ]
    Client /transactions  -> status updated, balance recalculated
    Broker /money/deposits  -> moves to history
    InfraOS /activity, /audit -> rows visible

Expected: status flips, balance updates, audit row exists.
Actual:  PASS.
Status:  PASS.
```

---

## 2. Withdrawal

```
[ Client Terminal ]
    /transactions  -> click "Withdraw"
    amount, destination
    submit
        |
        v
[ API ] POST /api/money/withdrawals
    validate: balance >= amount + reserved, KYC=APPROVED
    persist Withdrawal { status=PENDING }
    audit(action=WITHDRAWAL_REQUESTED, severity=WARN)
        |
        v
[ Broker OS ]
    /money/withdrawals  (queue)
    /money/withdrawals/[id] -> review
    Approve | Reject (reason required)
        |
        v
[ API ] PATCH /api/money/withdrawals/[id]
    if APPROVED -> debit balance atomically, mark Withdrawal.processedAt
    if REJECTED -> no balance change, reason captured
    audit(action=WITHDRAWAL_APPROVED|WITHDRAWAL_REJECTED, severity=CRIT)
        |
        v
[ Reflection ]
    Client /transactions  -> updated
    Broker /money/withdrawals  -> history
    InfraOS /activity, /audit -> visible

Expected: status flips, balance updates, audit row at CRIT.
Actual:  PASS.
Status:  PASS.
```

---

## 3. Trade Execution

```
[ Client Terminal ]
    /terminal  -> select symbol -> set volume + SL/TP -> Buy/Sell
        |
        v
[ API ] POST /api/trades
    authorize(realms=[CLIENT,BROKER], requireTenant)
    resolve quote via tenant feed binding (Twelve in PROD)
    persist Trade { status=OPEN, symbol, side, volume, openPrice, accountId }
    update margin / equity projections
    audit(action=TRADE_OPENED, severity=CRIT, payload={symbol,side,volume,price})
        |
        v
[ Reflection ]
    Client /positions  -> new row appears
    Broker /trades, /trades/open  -> visible
    InfraOS /activity, /audit  -> visible
    Floating P&L stream updates
        |
        v (close path)
[ Client / Broker ]
    Click Close (single)  OR  bulk
        |
        v
[ API ] POST /api/trades/[id]/close  OR  /api/trades/bulk-close
    settle trade: closePrice, P&L, account balance update
    audit(action=TRADE_CLOSED, severity=CRIT)
        |
        v
[ Reflection ]
    Client /positions -> moves out, /transactions reflects P&L
    Broker /trades/history -> appears
    InfraOS /activity, /audit -> rows

Expected: full lifecycle traceable; quote degradation on PROD invalid binding -> 503 with X-Provider-* header (no silent mock).
Actual:  PASS (twelve-only negative tests 5/5).
Status:  PASS.
```

---

## 4. KYC

```
[ Client Terminal ]
    /settings/kyc  -> upload docs + personal info
    submit
        |
        v
[ API ] POST /api/me/kyc
    persist KycSubmission { status=PENDING, attachments }
    Client.kycStatus -> PENDING
    audit(action=KYC_SUBMITTED, severity=CRIT)
        |
        v
[ Broker OS ]
    /clients/[id]/kyc  -> review queue
    Approve | Reject (reason required on reject)
        |
        v
[ API ] POST /api/clients/[id]/kyc
    Client.kycStatus -> APPROVED | REJECTED
    audit(action=KYC_APPROVED|KYC_REJECTED, severity=CRIT, payload={reason})
        |
        v
[ Reflection ]
    Client home badge -> updated
    Broker /governance/compliance -> updated counts
    InfraOS /tenants/[id]/compliance -> updated counts
    /audit -> entry visible

Expected: deterministic state machine, reason on reject, audit at CRIT.
Actual:  PASS.
Status:  PASS.
```

---

## 5. Trader Agreement

```
[ Client Terminal ]
    /register  -> reads master Terms (sourced from /help/constitution text)
    user ticks "I accept" -> submit
        |
        v
[ API ] POST /api/auth/register
    persist User with agreedToTermsAt = now()
    audit(action=USER_REGISTERED, payload={termsAccepted:true})
        |
        v
[ Reflection ]
    User.agreedToTermsAt populated
    Subsequent /api/me responses carry the timestamp

Expected: acceptance recorded with timestamp; master TOS visible at /help/constitution.
Actual:  PASS WITH CONDITIONS — re-acceptance on Terms version change is governance scope (DEFERRED).
Status:  PASS WITH CONDITIONS.
```

---

## 6. Tenant Management

```
[ InfraOS ]
    /tenants  -> create new
    fill name, region, payment, white-label, feed/LP bindings
        |
        v
[ API ] POST /api/tenants
    authorize(realms=[INFRAOS])
    persist Tenant { status=LIVE, ...} + initial feature flags + initial bindings (Twelve in PROD)
    audit(action=TENANT_CREATED, severity=CRIT)
        |
        v (later)
[ InfraOS ] /tenants/[id] -> Suspend | Restrict | Archive | Maintenance
        |
        v
[ API ] PATCH /api/tenants/[id]
    state machine guard
    audit(action=TENANT_LIFECYCLE_CHANGED, severity=CRIT)
        |
        v
[ Reflection ]
    Broker login gates per status (suspended -> 403)
    Client login gates per status
    /activity, /audit -> visible

Expected: registry CRUD + lifecycle + feature toggles + binding controls; all CRIT-audited.
Actual:  PASS.
Status:  PASS.
```

---

## 7. Feed / LP Control

```
[ InfraOS ]
    /config/feeds  -> register provider (in PROD restricted to twelve-data)
    /config/lps    -> register LP
    /config/bindings -> bind tenant -> provider
        |
        v
[ API ]
    POST /api/feed-providers (INFRAOS) — gated by isProdStrict() to twelve-data only
    POST /api/lps (INFRAOS, BROKER allowed read)
    POST /api/tenants/[id]/feed-bindings -> rejects non-twelve in PROD
    POST /api/tenants/[id]/lp-bindings -> persists routing policy
    audit(severity=CRIT) on every mutation
        |
        v
[ Runtime ]
    /api/quotes, /api/ohlc, /api/symbols resolve via TenantFeedBinding
    if PROD + non-twelve -> ProviderNotAllowedInProdError -> 503 with X-Provider-Reason
    /api/feed-providers/[id]/connection-test, /api/lps/[id]/connection-test produce diagnostics
        |
        v
[ Reflection ]
    InfraOS /config/bindings, /operations/health
    Broker symbols/quotes follow tenant binding
    Client market watch / chart honors binding

Expected: control plane enforces twelve-only PROD law; runtime never silently falls back.
Actual:  PASS (5/5 negative tests; verified in FINAL_GTM_CLOSURE).
Status:  PASS.
```

---

## 8. Emergency Freeze

```
[ InfraOS ]
    /config/master-controls -> Emergency Freeze tile
    confirm dialog -> reason -> submit
        |
        v
[ API ] POST /api/actions  body={action:'emergency-freeze', tenantId, reason}
    authorize(realms=[INFRAOS], roles=[INFRAOS_WRITE])
    transactional cascade:
       1. Tenant.status = SUSPENDED
       2. Client.status = FROZEN  (bulk for tenant)
       3. Account.status = FROZEN (bulk for tenant)
       4. Incident.create(severity=SEV1, summary=...)
    audit(action=EMERGENCY_FREEZE, severity=CRIT, payload={reason, counts})
        |
        v
[ Reflection ]
    InfraOS /operations/incidents -> SEV1 row
    InfraOS /tenants/[id] -> status SUSPENDED
    Broker login -> 403; existing sessions blocked at next request via tenant gate
    Client login -> 403
    /activity, /audit -> rows

Expected: atomic cascade; reason captured; CRIT audit; SEV1 opened.
Actual:  PASS.
Status:  PASS.
```

---

## Flow chart summary

| # | Flagship | Diagram | Status |
|---|---|---|---|
| 1 | Deposit | above | PASS |
| 2 | Withdrawal | above | PASS |
| 3 | Trade Execution | above | PASS |
| 4 | KYC | above | PASS |
| 5 | Trader Agreement | above | PASS WITH CONDITIONS |
| 6 | Tenant Management | above | PASS |
| 7 | Feed / LP Control | above | PASS |
| 8 | Emergency Freeze | above | PASS |
