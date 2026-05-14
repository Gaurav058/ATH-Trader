# Runbook 02 — Deposit stuck in PENDING / SETTLING

**Severity:** SEV2 (client money in flight, not credited to account).
**Owner:** Founder + finance / ops.

## Symptom
- Client reports their deposit is showing PENDING > 30 min for CARD,
  > 2 h for WIRE, > 1 h for CRYPTO.
- `Deposit.status` row stays at `PENDING` or `SETTLING` while the PSP /
  bank shows the funds received.
- Approval queue not advancing for a specific tenant.

## Detect

1. Find the deposit:
   ```sql
   SELECT id, "tenantId", "accountId", amount, currency, method,
          reference, status, "submittedBy", "createdAt", "updatedAt"
   FROM "Deposit"
   WHERE id = $1;
   ```
2. Trace audit entries:
   ```sql
   SELECT at, action, severity, payload
   FROM "AuditEntry"
   WHERE "targetType" = 'DEPOSIT' AND "targetId" = $1
   ORDER BY at DESC LIMIT 50;
   ```
3. Check PSP webhook delivery (Stripe / Coinbase / WIRE provider dashboard):
   was the event sent? Was it received by `/api/money/webhooks/...`?
4. If WIRE — check bank statement reference matches `Deposit.reference`.

## Mitigate

### Case A — webhook never arrived
1. Replay from PSP dashboard.
2. If unavailable, manually advance via InfraOS UI:
   - Money → Deposits → search by id → Approve.
   - **DO NOT** patch the DB directly — bypassing the workflow skips
     AML monitor + audit.
3. The Approve action invokes `lib/aml-monitor.ts` automatically; if
   the deposit is flagged, route to compliance review.

### Case B — webhook arrived but handler crashed
1. Inspect Sentry for the matching request id.
2. If the crash was a transient deadlock / DB blip, replay:
   ```bash
   # From InfraOS staff terminal
   curl -X POST https://api.aeronex.com/api/money/deposits/$DEP_ID/retry \
     -H "Authorization: Bearer $INFRAOS_TOKEN" \
     -H "X-CSRF-Token: $CSRF"
   ```
3. If the crash repeats, file an engineering bug — DO NOT auto-retry in a loop.

### Case C — AML flag holding it
1. AML hold appears as `Deposit.status = 'SETTLING'` with an `AuditEntry`
   of severity WARN.
2. Compliance reviews the flag; if cleared, they approve via UI.

## Rollback

- A deposit that has been APPROVED but never SETTLED can be voided by an
  InfraOS user; a Withdrawal of equal amount is NOT created automatically
  — finance must reverse via the bank rail.
- Never edit `Deposit.amount`. If wrong, void and re-enter.

## Postmortem

- If > 5 deposits stuck in any 24h window, treat as systemic and trigger
  Runbook 03 / 05 depending on root cause.
- Action items must include: webhook retry policy review, alert wiring
  for `Deposit.status='PENDING' AND age > threshold`.
