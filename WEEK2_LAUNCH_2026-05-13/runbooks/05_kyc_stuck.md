# Runbook 05 — KYC provider webhook stuck / failed

**Severity:** SEV3 (single-user blocking, not platform-wide).
**Owner:** Compliance + on-call.

## Symptom
- Client cannot deposit / withdraw / open LIVE account.
- `Client.kyc` stuck at `STARTED` or `PENDING_REVIEW` for > 24 h.
- Compliance dashboard shows backlog growing.

## Detect

1. Inspect the client record:
   ```sql
   SELECT id, "tenantId", code, kyc, risk, status, "updatedAt"
   FROM "Client" WHERE id = $clientId;
   ```
2. Inspect KYC provider logs (the adapter is `lib/kyc-provider.ts`). Check
   Sentry for `kyc:` tagged errors in the last 48 h.
3. Hit the provider dashboard (Sumsub / Jumio / Onfido) — find the
   applicant by `externalRef`. Does THEIR system show APPROVED while our
   DB still shows STARTED?

## Mitigate

### Case A — provider approved, our webhook missed it
1. Manually trigger reconciliation:
   ```bash
   curl -X POST https://api.aeronex.com/api/admin/kyc/reconcile/$CLIENT_ID \
     -H "Authorization: Bearer $INFRAOS_TOKEN" \
     -H "X-CSRF-Token: $CSRF"
   ```
   This calls the provider's GET-applicant endpoint and re-applies the result.
2. Confirm `Client.kyc` now reads `FULL` (or appropriate terminal state).
3. Audit entry is written automatically with `actorLabel='reconcile-job'`.

### Case B — provider rejected and client should resubmit
- DO NOT mark them FAILED in DB without showing them the rejection reason.
- Compliance team sends rejection email via internal template.
- Client retries via the same KYC flow; new applicant id supersedes old.

### Case C — provider is down
1. Provider status page check.
2. If the provider is hard-down for > 1 h, post status banner:
   "Identity verification is temporarily delayed — your trades and
   withdrawals are unaffected if your account is already verified".
3. Existing LIVE accounts are NOT impacted — only new onboarding.

## Rollback

- KYC state transitions are forward-only in production. You cannot
  downgrade `FULL → STARTED` in the DB. If a fraud signal emerges
  AFTER approval, suspend the client status (`Client.status='SUSPENDED'`)
  and let compliance investigate.

## Postmortem

- Track webhook delivery rate per provider weekly. If < 99.5%, switch
  to a polling reconciliation job.
- Action items must include: an automated `kyc reconcile` cron that
  runs hourly and catches missed webhooks.
