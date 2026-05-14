# Runbook 04 — Margin call / stop-out misfire

**Severity:** SEV1 (client positions liquidated wrongly is money loss
and a regulatory issue).
**Owner:** Founder + risk lead.

## Symptom
- Multiple Stop-Out events on accounts that visibly had > stop-out level
  equity/margin ratio.
- Client raises ticket: "you closed my positions but my margin level was 200%".
- `Account.marginLevel` snapshot disagrees with computed value at time
  of liquidation.

## Detect

1. Pull the offending account snapshot at the time of liquidation:
   ```sql
   SELECT id, "tenantId", balance, equity, "freeMargin", "marginLevel",
          "updatedAt"
   FROM "Account"
   WHERE id = $1;
   ```
2. Find the audit trail of the liquidation:
   ```sql
   SELECT at, action, severity, payload
   FROM "AuditEntry"
   WHERE "targetType" IN ('ACCOUNT','TRADE')
     AND "targetId"::text LIKE $1 || '%'
   ORDER BY at DESC LIMIT 50;
   ```
3. Inspect tenant thresholds:
   ```sql
   SELECT id, name, "marginCallLevel", "stopOutLevel",
          "autoLiquidate", "autoFreezeOnBreach"
   FROM "Tenant" WHERE id = $tenantId;
   ```
4. Re-compute manually via `lib/margin.ts` — verify the same inputs produce
   the same outputs (deterministic). If outputs differ, the inputs at the
   time were stale.

## Mitigate

### Case A — stale quote drove the call
- The risk engine consumed a Twelve Data tick that was several seconds old.
  Confirm by joining the liquidation timestamp against `Quote.updatedAt` on
  the relevant symbol; if the quote was stale (> 5 s), file a feed-quality
  ticket and credit the client.
- **Do not silently reopen positions.** Issue a manual rebate via Money →
  Manual Adjustment, with an audit note referencing the incident.

### Case B — tenant threshold was misconfigured
- The threshold lives on `Tenant`. If a broker accidentally set
  `stopOutLevel=80`, every account hit instantly.
- Roll back via InfraOS UI: Tenant → Risk → restore prior values.
  All changes are in `AuditEntry` with `targetType='TENANT'` —
  the prior numeric values are in the payload.
- Communicate to the broker explicitly. The action is logged but they
  must understand they triggered it.

### Case C — autoLiquidate fired with `autoFreezeOnBreach=false`
- This combination should never exist in production. Disable
  `autoLiquidate` for the affected tenant immediately:
  ```sql
  UPDATE "Tenant" SET "autoLiquidate" = false WHERE id = $tenantId;
  ```
  (Allowed direct write — but follow with an `AuditEntry` row.)

## Rollback

- You cannot un-close a position. Closed trades are immutable in the
  audit ledger.
- Rebate path: Money → Manual Adjustment → CREDIT, amount =
  `closing P&L delta vs theoretical hold`. Risk lead signs off.

## Postmortem

- This runbook is also the trigger for a global review of the risk
  engine. If misfire is confirmed, pause `autoLiquidate` platform-wide
  pending fix.
- Action items must include: a synthetic test that replays the last
  hour of ticks through `lib/margin.ts` and asserts no spurious
  liquidations against a known-good fixture.
