import { prisma } from "@/lib/prisma";
import type { Prisma, TransactionKind } from "@prisma/client";

/**
 * Atomically applies a ledger entry + updates the account's cash balance.
 * Positive amount = credit (balance goes up); negative = debit.
 * Returns the freshly updated balance.
 */
export async function recordTransaction(
  tx: Prisma.TransactionClient,
  args: {
    tenantId: string;
    accountId: string;
    kind: TransactionKind;
    amount: number;                      // signed
    currency?: string;
    refType?: string;
    refId?: string;
    description?: string;
  }
): Promise<number> {
  const account = await tx.account.findUnique({
    where: { id: args.accountId },
    select: { balance: true, equity: true, currency: true, tenantId: true },
  });
  if (!account) throw new Error("Account not found");
  if (account.tenantId !== args.tenantId) throw new Error("Account/tenant mismatch");

  const prev = Number(account.balance);
  const next = prev + args.amount;
  if (args.amount < 0 && next < 0) throw new Error("Insufficient balance");

  await tx.account.update({
    where: { id: args.accountId },
    data: {
      balance: next,
      // Keep a simple equity baseline in sync with balance. Real floating P/L
      // still comes from the Trade engine; this only adjusts the cash leg.
      equity: Number(account.equity) + args.amount,
    },
  });

  await tx.transaction.create({
    data: {
      tenantId:    args.tenantId,
      accountId:   args.accountId,
      kind:        args.kind,
      amount:      args.amount,
      currency:    args.currency ?? account.currency,
      balanceAfter: next,
      refType:     args.refType,
      refId:       args.refId,
      description: args.description,
    },
  });

  return next;
}
