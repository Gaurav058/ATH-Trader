# Patch 06 — SEC-P1-01 (scaled down)

## Re-audit correction

The audit listed SEC-P1-01 as "money movement endpoints don't emit audit
events." Verification against the current source shows that all state
transitions on `aeronex-api/src/app/api/money/deposits/[id]/route.ts` and
`aeronex-api/src/app/api/money/withdrawals/[id]/route.ts` (approve / reject /
settle / fail) already call `audit()` with appropriate severity — `WARN` on
approval/rejection, `CRIT` on failed settlements that reverse balance, `CRIT`
on withdrawal approval (because that's the cash-out trigger).

The **only** un-audited transition is the `cancel` action on both files. This
is a P2-class gap (cancels are user-initiated on PENDING rows, no money has
moved yet) but for compliance completeness we record it.

## Surgical edit — deposits [id]

File: `aeronex-api/src/app/api/money/deposits/[id]/route.ts`

Replace the `cancel` branch:

```ts
  if (action === "cancel") {
    if (dep.status !== "PENDING") return json400("Only pending deposits can be cancelled");
    const updated = await prisma.deposit.update({ where: { id: dep.id }, data: { status: "CANCELED" } });
    return json(updated);
  }
```

with:

```ts
  if (action === "cancel") {
    if (dep.status !== "PENDING") return json400("Only pending deposits can be cancelled");
    const updated = await prisma.deposit.update({ where: { id: dep.id }, data: { status: "CANCELED" } });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Deposit cancelled · ${Number(dep.amount)} ${dep.currency}${reason ? ` · ${reason}` : ""}`,
      targetType: "DEPOSIT", targetId: dep.id, tenantId: dep.tenantId,
      severity: "INFO",
    });
    return json(updated);
  }
```

## Surgical edit — withdrawals [id]

File: `aeronex-api/src/app/api/money/withdrawals/[id]/route.ts`

Replace the `cancel` branch:

```ts
  if (action === "cancel") {
    if (w.status !== "PENDING") return json400("Only pending withdrawals can be cancelled");
    return json(await prisma.withdrawal.update({ where: { id: w.id }, data: { status: "CANCELED" } }));
  }
```

with:

```ts
  if (action === "cancel") {
    if (w.status !== "PENDING") return json400("Only pending withdrawals can be cancelled");
    const updated = await prisma.withdrawal.update({ where: { id: w.id }, data: { status: "CANCELED" } });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Withdrawal cancelled · ${Number(w.amount)} ${w.currency}${reason ? ` · ${reason}` : ""}`,
      targetType: "WITHDRAWAL", targetId: w.id, tenantId: w.tenantId,
      severity: "INFO",
    });
    return json(updated);
  }
```

## Why severity = INFO

Cancellation of a PENDING row releases no funds (deposits weren't credited
yet; withdrawals didn't debit). The audit row is for traceability, not for
SOC-2 reportable events. `WARN/CRIT` are reserved for transitions that move
money or that an investigator would care about.

## Verification

After applying, every action enum value (`approve | reject | settle | fail |
cancel`) on both routes writes exactly one audit row. Grep:

```bash
grep -nE 'action === "(approve|reject|settle|fail|cancel)"' \
  aeronex-api/src/app/api/money/{deposits,withdrawals}/\[id\]/route.ts
# Each branch should be followed within ~10 lines by an `await audit({`.
```
