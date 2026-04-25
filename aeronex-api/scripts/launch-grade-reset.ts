// Launch-Grade Controlled Reset — localhost/UAT only
// Safety: idempotent; prints a before/after matrix.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const PRIMARY_TENANT_ID = "BRK-1001";

type Mutation = { action: string; model: string; count: number; note?: string };
const mutations: Mutation[] = [];

async function count<T extends { count: () => Promise<number> }>(m: T, label: string) {
  return { label, n: await m.count() };
}

async function main() {
  console.log("== BEFORE ==");
  const before = await snapshot();
  console.table(before);

  // 1) Drop non-primary tenants (cascade cleans their clients/accounts/trades/bindings/invoices/etc.)
  const killTenants = await prisma.tenant.findMany({ where: { id: { not: PRIMARY_TENANT_ID } }, select: { id: true, name: true } });
  if (killTenants.length) {
    const r = await prisma.tenant.deleteMany({ where: { id: { not: PRIMARY_TENANT_ID } } });
    mutations.push({ action: "DELETE", model: "Tenant", count: r.count, note: `kept ${PRIMARY_TENANT_ID}; removed: ${killTenants.map(t => t.id).join(",")}` });
  }

  // 2) Remaining Trades under primary tenant -> clear demo trades (all)
  const rTrades = await prisma.trade.deleteMany({});
  mutations.push({ action: "DELETE", model: "Trade", count: rTrades.count });

  // 3) Finance ledger under primary -> clear demo deposits/withdrawals/transfers/transactions
  for (const [name, fn] of [
    ["Deposit", () => prisma.deposit.deleteMany({})],
    ["Withdrawal", () => prisma.withdrawal.deleteMany({})],
    ["InternalTransfer", () => prisma.internalTransfer.deleteMany({})],
    ["Transaction", () => prisma.transaction.deleteMany({})],
    ["Invoice", () => prisma.invoice.deleteMany({})],
  ] as const) {
    const r = await fn();
    mutations.push({ action: "DELETE", model: name, count: r.count });
  }

  // 4) Alerts / Incidents / SecurityEvents
  const rInc = await prisma.incident.deleteMany({});
  mutations.push({ action: "DELETE", model: "Incident", count: rInc.count });
  const rSec = await prisma.securityEvent.deleteMany({});
  mutations.push({ action: "DELETE", model: "SecurityEvent", count: rSec.count });

  // 5) Support tickets / notices
  const rT = await prisma.supportTicket.deleteMany({});
  mutations.push({ action: "DELETE", model: "SupportTicket", count: rT.count });
  const rN = await prisma.notice.deleteMany({});
  mutations.push({ action: "DELETE", model: "Notice", count: rN.count });

  // 6) Audit log noise — keep last 30 days? For launch-grade, clear all.
  const rA = await prisma.auditEntry.deleteMany({});
  mutations.push({ action: "DELETE", model: "AuditEntry", count: rA.count });

  // 7) LoginEvent history noise
  const rL = await prisma.loginEvent.deleteMany({});
  mutations.push({ action: "DELETE", model: "LoginEvent", count: rL.count });

  // 8) KYC (demo)
  const rK = await prisma.kycSubmission.deleteMany({});
  mutations.push({ action: "DELETE", model: "KycSubmission", count: rK.count });

  // 9) Dashboard counters / cached quote snapshots — remove to force fresh real-time pull
  const rQ = await prisma.quote.deleteMany({});
  mutations.push({ action: "DELETE", model: "Quote", count: rQ.count });

  // 10) Watchlists (demo)
  const rWs = await prisma.watchlistSymbol.deleteMany({});
  mutations.push({ action: "DELETE", model: "WatchlistSymbol", count: rWs.count });
  const rW = await prisma.watchlist.deleteMany({});
  mutations.push({ action: "DELETE", model: "Watchlist", count: rW.count });

  // 11) Orphan/dead LPs (TestLP, Audit LPs) — keep real ones
  const killLPs = ["LP-TEST-01", "LP-AUDIT-1776557040848", "LP-AUDIT-1776557137454"];
  const rLP = await prisma.liquidityProvider.deleteMany({ where: { id: { in: killLPs } } });
  mutations.push({ action: "DELETE", model: "LiquidityProvider", count: rLP.count, note: `orphan test LPs` });

  // 12) Orphan client rows (no user, no tenant) — left from deleted tenants already gone via cascade
  // Clients not linked to a surviving tenant won't exist after cascade; nothing to do.

  // 13) AccountGroups orphaned by cascades are also gone.

  console.log("\n== MUTATIONS ==");
  console.table(mutations);

  console.log("\n== AFTER ==");
  const after = await snapshot();
  console.table(after);

  console.log("\nRESET_JSON=" + JSON.stringify({ before, mutations, after, at: new Date().toISOString() }));
}

async function snapshot() {
  return {
    users: await prisma.user.count(),
    tenants: await prisma.tenant.count(),
    clients: await prisma.client.count(),
    accounts: await prisma.account.count(),
    accountGroups: await prisma.accountGroup.count(),
    trades: await prisma.trade.count(),
    invoices: await prisma.invoice.count(),
    deposits: await prisma.deposit.count(),
    withdrawals: await prisma.withdrawal.count(),
    internalTransfers: await prisma.internalTransfer.count(),
    transactions: await prisma.transaction.count(),
    supportTickets: await prisma.supportTicket.count(),
    notices: await prisma.notice.count(),
    feedProviders: await prisma.feedProvider.count(),
    tenantFeedBindings: await prisma.tenantFeedBinding.count(),
    liquidityProviders: await prisma.liquidityProvider.count(),
    tenantLPBindings: await prisma.tenantLPBinding.count(),
    symbols: await prisma.symbolMaster.count(),
    auditEntries: await prisma.auditEntry.count(),
    securityEvents: await prisma.securityEvent.count(),
    incidents: await prisma.incident.count(),
    quotes: await prisma.quote.count(),
    watchlists: await prisma.watchlist.count(),
    kycSubmissions: await prisma.kycSubmission.count(),
    loginEvents: await prisma.loginEvent.count(),
    sessions: await prisma.session.count(),
    features: await prisma.feature.count(),
    tenantFeatures: await prisma.tenantFeature.count(),
  };
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
