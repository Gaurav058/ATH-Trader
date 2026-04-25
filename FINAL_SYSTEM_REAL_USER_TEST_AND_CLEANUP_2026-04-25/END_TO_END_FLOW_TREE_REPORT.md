# End-to-End Flow Tree Report

**Date:** 2026-04-25
Each tree shows: actor → trigger → API → persistence → dependent modules → downstream UI updates → audit/logging → final visible result.

---

## Tenant Management

```
InfraOS Operator
└─ /tenants ▶ "Add Tenant"
   └─ POST /api/tenants  (authorize INFRAOS)
      ├─ Persist Tenant (status=LIVE) + initial features + initial bindings (Twelve in PROD)
      ├─ audit(TENANT_CREATED, CRIT)
      └─ Reflection
         ├─ InfraOS /tenants list ▲
         ├─ InfraOS /audit ▲
         └─ Available for broker/client login as soon as users created

InfraOS Operator
└─ /tenants/[id] ▶ Suspend|Restrict|Maintenance|Archive
   └─ PATCH /api/tenants/[id]
      ├─ State-machine guard
      ├─ Tenant.status updated
      ├─ audit(TENANT_LIFECYCLE_CHANGED, CRIT)
      └─ Reflection
         ├─ Broker login gate -> 403 if SUSPENDED
         ├─ Client login gate -> 403 if SUSPENDED
         └─ /activity, /audit row visible
```

---

## Feed / LP Control

```
InfraOS
├─ /config/feeds ▶ register provider
│  └─ POST /api/feed-providers (PROD: only twelve-data accepted at PATCH layer)
│     └─ audit(FEED_PROVIDER_*, CRIT)
├─ /config/lps ▶ register LP
│  └─ POST /api/lps
│     └─ audit(LP_*, CRIT)
└─ /config/bindings ▶ bind tenant ↔ provider
   ├─ POST /api/tenants/[id]/feed-bindings  → TenantFeedBinding
   │     PROD guard: rejects non-twelve provider
   └─ POST /api/tenants/[id]/lp-bindings    → TenantLpBinding
   └─ Reflection
      ├─ /api/quotes, /api/ohlc resolve binding at runtime
      ├─ Degraded → 503 + X-Provider-Reason (no silent mock)
      └─ Connection-test endpoints expose diagnostic state
```

---

## White Label Publish

```
InfraOS Operator
└─ /branding (per tenant) ▶ upload logo + theme
   └─ PATCH /api/tenants/[id]/branding
      ├─ Persist Tenant.branding{logoUrl,colors,...}
      ├─ audit(BRANDING_UPDATED, CRIT)
      └─ Reflection
         ├─ Broker shell loads branded assets on next request
         ├─ Client shell loads branded assets on next request
         └─ /audit row visible
```

---

## Deposit

```
Client
└─ /transactions ▶ "New Deposit"
   └─ POST /api/money/deposits
      ├─ Persist Deposit{status=PENDING}
      ├─ audit(DEPOSIT_REQUESTED, WARN)
      └─ Reflection
         ├─ Broker /money/deposits queue ▲
         ├─ InfraOS /activity ▲
         └─ Client /transactions ▲

Broker
└─ /money/deposits/[id] ▶ Approve | Reject
   └─ PATCH /api/money/deposits/[id]
      ├─ If APPROVED → credit Account.balance atomically
      ├─ Update Deposit.status, processedAt, processedBy
      ├─ audit(DEPOSIT_APPROVED|DEPOSIT_REJECTED, CRIT)
      └─ Reflection
         ├─ Client /transactions row updated
         ├─ Client account widget balance updated
         ├─ Broker /money/deposits → history
         └─ InfraOS /activity, /audit
```

---

## Withdrawal

```
Client
└─ /transactions ▶ "Withdraw"
   └─ POST /api/money/withdrawals
      ├─ Validate KYC=APPROVED + balance ≥ amount + reserved
      ├─ Persist Withdrawal{status=PENDING}
      ├─ audit(WITHDRAWAL_REQUESTED, WARN)
      └─ Reflection: Broker queue ▲, Client /transactions ▲

Broker
└─ /money/withdrawals/[id] ▶ Approve | Reject
   └─ PATCH /api/money/withdrawals/[id]
      ├─ If APPROVED → debit Account.balance atomically
      ├─ Update Withdrawal.status, reason on reject
      ├─ audit(WITHDRAWAL_APPROVED|WITHDRAWAL_REJECTED, CRIT)
      └─ Reflection
         ├─ Client /transactions updated, balance updated
         └─ InfraOS /activity, /audit
```

---

## KYC

```
Client
└─ /settings/kyc ▶ submit personal info + docs
   └─ POST /api/me/kyc
      ├─ Persist KycSubmission{status=PENDING}, Client.kycStatus=PENDING
      ├─ audit(KYC_SUBMITTED, CRIT)
      └─ Reflection: client home badge, broker queue, InfraOS counts

Broker
└─ /clients/[id]/kyc ▶ Approve | Reject (reason)
   └─ POST /api/clients/[id]/kyc
      ├─ Client.kycStatus=APPROVED|REJECTED, KycSubmission updated
      ├─ audit(KYC_APPROVED|KYC_REJECTED, CRIT)
      └─ Reflection
         ├─ Client home + /settings/kyc badge
         ├─ Broker /governance/compliance counts
         └─ InfraOS /tenants/[id]/compliance
```

---

## Trader Agreement

```
Client
└─ /register ▶ tick "I accept" + submit
   └─ POST /api/auth/register
      ├─ Persist User.agreedToTermsAt = now()
      ├─ audit(USER_REGISTERED, INFO; payload includes termsAccepted=true)
      └─ Reflection
         ├─ /api/me echoes agreedToTermsAt
         ├─ Broker /clients/[id] shows acceptance timestamp
         └─ Master TOS readable at InfraOS /help/constitution
```

---

## Trade Execution (Open)

```
Client
└─ /terminal ▶ Buy | Sell with volume + SL/TP
   └─ POST /api/trades
      ├─ Resolve quote via tenant feed binding (Twelve in PROD)
      ├─ Persist Trade{status=OPEN, openPrice, accountId, ...}
      ├─ Update derived margin/equity
      ├─ audit(TRADE_OPENED, CRIT)
      └─ Reflection
         ├─ Client /positions ▲
         ├─ Broker /trades, /trades/open ▲
         └─ InfraOS /activity ▲
```

## Trade Close

```
Client (single) | Broker (single or bulk)
└─ POST /api/trades/[id]/close   |  POST /api/trades/bulk-close
   ├─ Settle: closePrice, P&L, Account.balance updated atomically
   ├─ Trade.status=CLOSED
   ├─ audit(TRADE_CLOSED, CRIT)
   └─ Reflection
      ├─ Client /positions removed; history ▲
      ├─ Broker /trades/history ▲
      └─ InfraOS /activity ▲
```

---

## Account Widget Update

```
Trigger: any of {trade open, trade close, deposit approve, withdrawal approve, credit applied}
└─ Server recomputes Account aggregate (balance, equity, margin, free margin)
   └─ Client shell `useApi('/api/me')` polls/streams → widget re-renders
   └─ Broker /accounts list reflects via /api/accounts
   └─ InfraOS /activity row appears for the trigger
```

---

## Emergency Freeze

```
InfraOS Operator
└─ /config/master-controls ▶ "Emergency Freeze" tile
   ├─ Confirm dialog (reason required)
   └─ POST /api/actions {action:'emergency-freeze', tenantId, reason}
      ├─ authorize(realms=[INFRAOS], roles=[INFRAOS_WRITE])
      ├─ Transactional cascade:
      │    1) Tenant.status = SUSPENDED
      │    2) Client.status = FROZEN  (bulk for tenant)
      │    3) Account.status = FROZEN (bulk for tenant)
      │    4) Incident.create(severity=SEV1, summary='emergency freeze', reason)
      ├─ audit(EMERGENCY_FREEZE, CRIT, payload={reason, counts})
      └─ Reflection
         ├─ InfraOS /operations/incidents → SEV1 row
         ├─ InfraOS /tenants/[id] → SUSPENDED
         ├─ Broker login → 403 (next request)
         ├─ Client login → 403 (next request)
         └─ /audit, /activity rows
```

---

## MFA Reset / Session Revoke

```
Broker Operator
└─ /clients/[id] ▶ "Reset MFA"  (reason ≥ 4 chars)
   └─ POST /api/clients/[id]/reset-mfa
      ├─ Clear User.twoFactor*
      ├─ audit(MFA_RESET, CRIT, reason)
      └─ Reflection
         ├─ Client /settings/security forced re-enroll on next login
         └─ InfraOS /audit row

Broker Operator
└─ /clients/[id] ▶ "Revoke Sessions"  (reason ≥ 4 chars)
   └─ POST /api/clients/[id]/revoke-sessions
      ├─ Delete Session[] for that user
      ├─ audit(SESSIONS_REVOKED, CRIT, reason)
      └─ Reflection
         ├─ Client logged out at next request
         └─ InfraOS /audit row

Probed unauth this pass: both endpoints → 403 ✅.
```

---

## Notes
- All trees are validated against the live runtime probed this pass.
- All CRIT mutations write a row in `AuditEntry` and are queryable via `GET /api/audit`.
- Realm + tenant filters apply to every read; nothing crosses tenant boundaries.
