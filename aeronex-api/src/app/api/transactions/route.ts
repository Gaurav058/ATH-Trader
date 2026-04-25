import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/transactions
 * Unified ledger query. Filters:
 *   ?accountId=...      restrict to one account
 *   ?kind=DEPOSIT|...   restrict to one transaction kind
 *   ?from=ISO&to=ISO    inclusive date range on createdAt
 *   ?limit=n            default 200, max 1000
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const accountId = url.searchParams.get("accountId");
  const kind = url.searchParams.get("kind");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const limitRaw = Number(url.searchParams.get("limit") ?? "200");
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 200, 1), 1000);

  // CLIENT realm: restrict to accounts owned by this client
  let clientAccountIds: string[] | undefined;
  if (ctx.realm === "CLIENT") {
    const client = await prisma.client.findFirst({
      where: { email: ctx.email, tenantId: ctx.tenantId! },
      include: { accounts: { select: { id: true } } },
    });
    clientAccountIds = client?.accounts.map((a) => a.id) ?? [];
    if (accountId && !clientAccountIds.includes(accountId)) {
      return json400("Account not found");
    }
  }

  const createdAt: { gte?: Date; lte?: Date } = {};
  if (from) { const d = new Date(from); if (!Number.isNaN(d.getTime())) createdAt.gte = d; }
  if (to)   { const d = new Date(to);   if (!Number.isNaN(d.getTime())) createdAt.lte = d; }

  const rows = await prisma.transaction.findMany({
    where: {
      tenantId: ctx.tenantId!,
      ...(accountId
        ? { accountId }
        : clientAccountIds
          ? { accountId: { in: clientAccountIds } }
          : {}),
      ...(kind ? { kind: kind as "DEPOSIT" | "WITHDRAWAL" | "TRANSFER_IN" | "TRANSFER_OUT" | "CREDIT_ADJUSTMENT" | "FEE" | "TRADE_PNL" } : {}),
      ...(Object.keys(createdAt).length ? { createdAt } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      account: { select: { id: true, currency: true, client: { select: { id: true, name: true } } } },
    },
  });
  return json(rows);
}
