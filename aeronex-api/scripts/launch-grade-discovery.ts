// Launch-Grade Reset — Phase 1 Discovery
// Counts every operational model and emits a JSON snapshot.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const counts: Record<string, number | string> = {};
  const safe = async (name: string, fn: () => Promise<number>) => {
    try { counts[name] = await fn(); } catch (e: any) { counts[name] = `ERR: ${e.message?.slice(0, 80)}`; }
  };

  await safe("users", () => prisma.user.count());
  await safe("sessions", () => prisma.session.count());
  await safe("loginEvents", () => prisma.loginEvent.count());
  await safe("tenants", () => prisma.tenant.count());
  await safe("clients", () => prisma.client.count());
  await safe("kycSubmissions", () => prisma.kycSubmission.count());
  await safe("accounts", () => prisma.account.count());
  await safe("accountGroups", () => prisma.accountGroup.count());
  await safe("trades", () => prisma.trade.count());
  await safe("openTrades", () => prisma.trade.count({ where: { closedAt: null } as any }).catch(() => 0));
  await safe("invoices", () => prisma.invoice.count());
  await safe("supportTickets", () => prisma.supportTicket.count());
  await safe("notices", () => prisma.notice.count());
  await safe("feedProviders", () => prisma.feedProvider.count());
  await safe("tenantFeedBindings", () => prisma.tenantFeedBinding.count());
  await safe("liquidityProviders", () => prisma.liquidityProvider.count());
  await safe("tenantLPBindings", () => prisma.tenantLPBinding.count());
  await safe("symbolMaster", () => prisma.symbolMaster.count());
  await safe("auditEntries", () => prisma.auditEntry.count());
  await safe("securityEvents", () => prisma.securityEvent.count());
  await safe("incidents", () => prisma.incident.count());
  await safe("deposits", () => prisma.deposit.count());
  await safe("withdrawals", () => prisma.withdrawal.count());
  await safe("internalTransfers", () => prisma.internalTransfer.count());
  await safe("transactions", () => prisma.transaction.count());
  await safe("quotes", () => prisma.quote.count());
  await safe("watchlists", () => prisma.watchlist.count());
  await safe("watchlistSymbols", () => prisma.watchlistSymbol.count());
  await safe("features", () => prisma.feature.count());
  await safe("tenantFeatures", () => prisma.tenantFeature.count());

  // Detail snapshots
  const users = await prisma.user.findMany({
    select: { id: true, email: true, realm: true, role: true, tenantId: true, twoFactorEnabled: true, lastLoginAt: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const tenants = await prisma.tenant.findMany({
    select: { id: true, name: true, slug: true, environment: true, lifecycle: true, status: true, createdAt: true } as any,
  }).catch(() => []);
  const providers = await prisma.feedProvider.findMany({
    select: { id: true, code: true, name: true, status: true, createdAt: true } as any,
  }).catch(() => []);
  const bindings = await prisma.tenantFeedBinding.findMany({
    select: { id: true, tenantId: true, providerId: true, status: true, createdAt: true } as any,
  }).catch(() => []);
  const symbols = await prisma.symbolMaster.findMany({
    select: { id: true, symbol: true, category: true, status: true } as any,
    take: 50,
  }).catch(() => []);

  const openIncidents = await prisma.incident.findMany({
    where: { status: { not: "RESOLVED" as any } } as any,
    select: { id: true, title: true, severity: true, status: true, createdAt: true } as any,
  }).catch(() => []);

  const snapshot = { counts, users, tenants, providers, bindings, symbols, openIncidents, generatedAt: new Date().toISOString() };
  console.log(JSON.stringify(snapshot, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
