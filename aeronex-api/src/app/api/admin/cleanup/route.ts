import { authorize, json, json400, BROKER_ADMIN, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hasRetainedRecords, retentionBlockMessage } from "@/lib/retention-policy";

/**
 * POST /api/admin/cleanup
 * Clears test data (accounts, tickets, trades, deposits, withdrawals) for a tenant.
 * INFRAOS PROVIDER_ADMIN only — brokers CANNOT access this endpoint.
 * Requires confirmation token: "CONFIRM_CLEANUP" to prevent accidental invocation.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: [...INFRAOS_WRITE],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  const {
    clearAccounts = false,
    clearTickets = false,
    clearTrades = false,
    clearDeposits = false,
    clearWithdrawals = false,
    clearTransfers = false,
    clearAll = false,
    confirmToken,
  } = body as Record<string, boolean | string>;

  // Require explicit confirmation token to prevent accidental data destruction
  if (confirmToken !== "CONFIRM_CLEANUP") {
    return json400(
      'This endpoint permanently destroys data. Pass { "confirmToken": "CONFIRM_CLEANUP" } to confirm.'
    );
  }

  const tenantId = ctx.tenantId!;
  const results: Record<string, number> = {};
  const retentionBlocks: string[] = [];

  // ── Retention policy checks ───────────────────────────────────
  // Financial records within the retention period CANNOT be deleted.
  // This is a regulatory requirement — not overridable.
  if (clearAll || clearTrades) {
    const check = await hasRetainedRecords(prisma, tenantId, "TRADE");
    if (check.hasRetained) {
      retentionBlocks.push(retentionBlockMessage("TRADE", check.retentionYears));
    }
  }
  if (clearAll || clearDeposits) {
    const check = await hasRetainedRecords(prisma, tenantId, "DEPOSIT");
    if (check.hasRetained) {
      retentionBlocks.push(retentionBlockMessage("DEPOSIT", check.retentionYears));
    }
  }
  if (clearAll || clearWithdrawals) {
    const check = await hasRetainedRecords(prisma, tenantId, "WITHDRAWAL");
    if (check.hasRetained) {
      retentionBlocks.push(retentionBlockMessage("WITHDRAWAL", check.retentionYears));
    }
  }
  if (clearAll || clearAccounts) {
    // If accounts have linked transactions, check those too
    const txCheck = await hasRetainedRecords(prisma, tenantId, "TRANSACTION");
    if (txCheck.hasRetained) {
      retentionBlocks.push(retentionBlockMessage("TRANSACTION", txCheck.retentionYears));
    }
  }

  if (retentionBlocks.length > 0) {
    return json400(
      `Cleanup blocked by data retention policy:\n\n${retentionBlocks.join("\n\n")}\n\n` +
      `If you need to clear test data, use a fresh database or wait for the retention period to expire.`
    );
  }

  // Order matters due to foreign key constraints: trades → accounts, etc.

  if (clearAll || clearTrades) {
    const { count } = await prisma.trade.deleteMany({ where: { tenantId } });
    results.tradesDeleted = count;
  }

  if (clearAll || clearDeposits) {
    const { count } = await prisma.deposit.deleteMany({ where: { tenantId } });
    results.depositsDeleted = count;
  }

  if (clearAll || clearWithdrawals) {
    const { count } = await prisma.withdrawal.deleteMany({ where: { tenantId } });
    results.withdrawalsDeleted = count;
  }

  if (clearAll || clearTransfers) {
    const { count } = await prisma.internalTransfer.deleteMany({ where: { tenantId } });
    results.transfersDeleted = count;
  }

  if (clearAll || clearAccounts) {
    // Must clear trades/deposits/withdrawals first (done above if clearAll)
    if (!clearAll && !clearTrades) {
      await prisma.trade.deleteMany({ where: { tenantId } });
    }
    if (!clearAll && !clearDeposits) {
      await prisma.deposit.deleteMany({ where: { tenantId } });
    }
    if (!clearAll && !clearWithdrawals) {
      await prisma.withdrawal.deleteMany({ where: { tenantId } });
    }
    const { count } = await prisma.account.deleteMany({ where: { tenantId } });
    results.accountsDeleted = count;
  }

  if (clearAll || clearTickets) {
    const { count } = await prisma.supportTicket.deleteMany({ where: { tenantId } });
    results.ticketsDeleted = count;
  }

  const flags = { clearAll, clearAccounts, clearTickets, clearTrades, clearDeposits, clearWithdrawals, clearTransfers };
  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email,
    role: ctx.role,
    action: "ADMIN_CLEANUP",
    targetType: "TENANT",
    targetId: tenantId,
    tenantId,
    severity: "CRIT",
    payload: { flags, results },
  });

  return json({ message: "Cleanup complete", tenantId, ...results });
}
