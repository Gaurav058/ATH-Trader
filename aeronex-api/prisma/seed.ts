/**
 * AeroNex seed — mirrors the mock data already used in the three frontends so
 * the portals hit live tenant / feed / LP / symbol / account data once wired up.
 *
 * PRODUCTION SAFETY:
 *   This seed embeds insecure defaults (shared TOTP secret + known test123
 *   password) suitable only for local dev / staging rehearsal. It refuses to
 *   run against a production database unless the caller explicitly opts in
 *   with SEED_ALLOW_INSECURE_DEFAULTS=1. Never set that flag in production.
 */
import { PrismaClient, Realm, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

if (
  process.env.NODE_ENV === "production" &&
  process.env.SEED_ALLOW_INSECURE_DEFAULTS !== "1"
) {
  console.error(
    "[SEED FATAL] Refusing to run against a production database with insecure defaults.\n" +
    "  This seed installs a shared TOTP secret and a known default password.\n" +
    "  Set SEED_ALLOW_INSECURE_DEFAULTS=1 only if you fully understand the risk.\n"
  );
  process.exit(1);
}

// Fixed TOTP secret for all seed accounts — DEV/STAGE ONLY.
// Rotate or replace with per-user enrollment before any production use.
const SEED_TOTP_SECRET = process.env.SEED_TOTP_SECRET || "JBSWY3DPEHPK3PXP";
const SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || "test123";

async function main() {
  const pw = await bcrypt.hash(SEED_PASSWORD, 10);

  // ── Feed providers ──────────────────────────────────────────
  await prisma.feedProvider.createMany({
    data: [
      { id: "FP-001", name: "OneZero Feed Core",     mode: "PRIMARY",    latencyMs: 3,  uptimePct: 99.98, tickDelayMs: 8,  symbols: 842, state: "RUNNING",          qualityScore: 98 },
      { id: "FP-002", name: "PrimeXM Stream",        mode: "AGGREGATED", latencyMs: 4,  uptimePct: 99.91, tickDelayMs: 12, symbols: 910, state: "RUNNING",          qualityScore: 96 },
      { id: "FP-003", name: "Integral OCX Backup",   mode: "STANDBY",    latencyMs: 6,  uptimePct: 99.82, tickDelayMs: 18, symbols: 720, state: "RUNNING",          qualityScore: 92 },
      { id: "FP-004", name: "Cboe FX Cold",          mode: "BACKUP",     latencyMs: 8,  uptimePct: 99.60, tickDelayMs: 28, symbols: 640, state: "DEGRADED",         qualityScore: 78 },
      { id: "FP-005", name: "Barchart Reference",    mode: "AGGREGATED", latencyMs: 9,  uptimePct: 98.90, tickDelayMs: 40, symbols: 1250,state: "FAILOVER_ACTIVE",  qualityScore: 71 },
    ],
    skipDuplicates: true,
  });

  // ── MT5 Client Terminal connector (FP-MT5-01) ─────────────────
  // Same-server bridge into a Windows MT5 terminal. Provides quotes,
  // OHLC bars, and symbol metadata ONLY — no order routing, no positions,
  // no balances. Default posture: enabled=false, mode=STANDBY. Operators
  // flip these via InfraOS once the bridge host + env vars are configured.
  //
  // Runtime resolution (see lib/market-data/providers/mt5-connector.ts):
  //   baseUrl: runtimeConfig.baseUrl ?? process.env.MT5_CONNECTOR_BASE_URL
  //   token:   credentialSecret (decrypted) → credentialRef → process.env.MT5_CONNECTOR_TOKEN
  //
  // Prod gate: getSystemConfigBool("mt5_connector_prod_eligible", false).
  // The row's mere existence does NOT enable production consumption.
  //
  // Upsert semantics: on re-seed we only refresh providerKey + capabilityFlags
  // (the contract the adapter relies on). We leave runtimeConfig, credentialRef,
  // enabled, mode, and state alone so that operator-applied changes survive
  // a re-run of `prisma db seed`.
  await prisma.feedProvider.upsert({
    where: { id: "FP-MT5-01" },
    update: {
      providerKey: "mt5-connector",
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: false,
      },
    },
    create: {
      id: "FP-MT5-01",
      name: "MT5 Client Terminal (same-server bridge)",
      providerKey: "mt5-connector",
      credentialRef: process.env.MT5_CONNECTOR_TOKEN_REF ?? "env:MT5_CONNECTOR_TOKEN",
      runtimeConfig: {
        baseUrl: process.env.MT5_CONNECTOR_BASE_URL ?? null,
        requestTimeoutMs: 4000,
        staleAfterMs: 5000,
        probeSymbol: "EURUSD",
      },
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: false,
      },
      enabled: false,
      mode: "STANDBY",
      state: "UNKNOWN",
      latencyMs: 0,
      uptimePct: 0,
      tickDelayMs: 0,
      symbols: 0,
      qualityScore: 0,
    },
  });

  // ── IQFeed (DTN) bridge — FX-only trial (FP-IQF-01) ───────────
  // Windows-host bridge wrapping IQConnect.exe's localhost TCP sockets and
  // exposing the REST contract documented in docs/IQFEED_BRIDGE_CONTRACT.md.
  // Scope is restricted to FX symbols (incl. spot metals XAU/XAG) at BOTH
  // layers: the bridge returns HTTP 422 for non-FX symbols, and the adapter
  // enforces a hard-coded FX allow-list. Default posture: enabled=false,
  // mode=STANDBY. Operators flip these via InfraOS → Feed Bridge once the
  // bridge host + env vars are configured.
  //
  // Runtime resolution (see lib/market-data/providers/iqfeed.ts):
  //   baseUrl: runtimeConfig.baseUrl ?? process.env.IQFEED_BRIDGE_BASE_URL
  //   token:   credentialSecret (decrypted) → credentialRef → process.env.IQFEED_BRIDGE_TOKEN
  //
  // Prod gate: getSystemConfigBool("iqfeed_prod_eligible", false).
  // The row's mere existence does NOT enable production consumption — the
  // runtime registry's HARD LOCK (lib/market-data/runtime.ts) blocks the
  // provider until the SystemConfig flag is "true".
  //
  // runtimeConfig.scope = "FX_ONLY" is a tripwire marker: the bridge MUST
  // return scope === "FX_ONLY" in /health and /symbols; any mismatch surfaces
  // as DEGRADED via evaluateProviderHealth so operators can spot a trial
  // expansion or misconfiguration without redeploying.
  //
  // Upsert semantics: on re-seed we refresh providerKey + capabilityFlags only,
  // leaving runtimeConfig, credentialRef, enabled, mode, and state alone so
  // operator-applied changes survive a re-run of `prisma db seed`.
  await prisma.feedProvider.upsert({
    where: { id: "FP-IQF-01" },
    update: {
      providerKey: "iqfeed",
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: false,
      },
    },
    create: {
      id: "FP-IQF-01",
      name: "IQFeed (DTN) — FX trial bridge",
      providerKey: "iqfeed",
      credentialRef: process.env.IQFEED_BRIDGE_TOKEN_REF ?? "env:IQFEED_BRIDGE_TOKEN",
      runtimeConfig: {
        baseUrl: process.env.IQFEED_BRIDGE_BASE_URL ?? null,
        requestTimeoutMs: 4000,
        staleAfterMs: 5000,
        probeSymbol: "EURUSD",
        scope: "FX_ONLY",
      },
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: false,
      },
      enabled: false,
      mode: "STANDBY",
      state: "UNKNOWN",
      latencyMs: 0,
      uptimePct: 0,
      tickDelayMs: 0,
      symbols: 0,
      qualityScore: 0,
    },
  });

  // ── LPs ─────────────────────────────────────────────────────
  await prisma.liquidityProvider.createMany({
    data: [
      { id: "LP-01", name: "FXMarketNet Prime",    region: "Global", environment: "PROD",  bridge: "FIX_4_4",      state: "RUNNING",         avgSpread: 0.32, rejectRate: 0.8, slippageBps: 2.1, routePolicies: 4 },
      { id: "LP-02", name: "PrimeFX Liquidity",    region: "EU",     environment: "PROD",  bridge: "FIX_5_0",      state: "RUNNING",         avgSpread: 0.28, rejectRate: 0.6, slippageBps: 1.8, routePolicies: 3 },
      { id: "LP-03", name: "CoreDepth Aggregator", region: "APAC",   environment: "PROD",  bridge: "PROPRIETARY",  state: "DEGRADED",        avgSpread: 0.41, rejectRate: 1.4, slippageBps: 3.2, routePolicies: 2 },
      { id: "LP-04", name: "TrueEight Execution",  region: "MEA",    environment: "STAGE", bridge: "FIX_4_4",      state: "RUNNING",         avgSpread: 0.36, rejectRate: 0.9, slippageBps: 2.4, routePolicies: 2 },
      { id: "LP-05", name: "Harbor REST Gateway",  region: "LATAM",  environment: "PROD",  bridge: "REST",         state: "FAILOVER_ACTIVE", avgSpread: 0.52, rejectRate: 1.9, slippageBps: 4.0, routePolicies: 1 },
    ],
    skipDuplicates: true,
  });

  // ── Symbols ─────────────────────────────────────────────────
  await prisma.symbolMaster.createMany({
    data: [
      { code: "EURUSD", description: "Euro vs US Dollar",  group: "FX",          pipSize: 0.0001, contractSize: 100000, digits: 5, tenantsMapped: 7, health: "HEALTHY" },
      { code: "GBPUSD", description: "Pound vs US Dollar", group: "FX",          pipSize: 0.0001, contractSize: 100000, digits: 5, tenantsMapped: 7, health: "HEALTHY" },
      { code: "USDJPY", description: "US Dollar vs Yen",   group: "FX",          pipSize: 0.01,   contractSize: 100000, digits: 3, tenantsMapped: 7, health: "DELAYED" },
      { code: "XAUUSD", description: "Gold Spot",          group: "METALS",      pipSize: 0.01,   contractSize: 100,    digits: 2, tenantsMapped: 7, health: "HEALTHY" },
      { code: "US30",   description: "Dow Jones 30",       group: "INDICES",     pipSize: 0.1,    contractSize: 1,      digits: 1, tenantsMapped: 6, health: "HEALTHY" },
      { code: "NAS100", description: "Nasdaq 100",         group: "INDICES",     pipSize: 0.1,    contractSize: 1,      digits: 1, tenantsMapped: 6, health: "HEALTHY" },
      { code: "BTCUSD", description: "Bitcoin vs USD",     group: "CRYPTO",      pipSize: 0.01,   contractSize: 1,      digits: 2, tenantsMapped: 4, health: "DELAYED" },
      { code: "ETHUSD", description: "Ether vs USD",       group: "CRYPTO",      pipSize: 0.01,   contractSize: 1,      digits: 2, tenantsMapped: 4, health: "HEALTHY" },
      { code: "XAGUSD", description: "Silver Spot",         group: "METALS",      pipSize: 0.001,  contractSize: 5000,   digits: 3, tenantsMapped: 5, health: "MAPPING_CONFLICT" },
      { code: "WTI",    description: "WTI Crude Oil",      group: "COMMODITIES", pipSize: 0.01,   contractSize: 1000,   digits: 2, tenantsMapped: 3, health: "FEED_MISSING" },
    ],
    skipDuplicates: true,
  });

  // ── Tenants ─────────────────────────────────────────────────
  const tenantSeed = [
    { id: "BRK-1001", name: "Halcyon Markets",  legalEntity: "Halcyon Markets Ltd (SC)", region: "MEA",   primaryDomain: "trade.halcyonfx.com",      environment: "PROD"  as const, lifecycle: "LIVE" as const,        plan: "ENTERPRISE" as const, payment: "PAID"    as const, billingCycle: "ANNUAL"    as const, compliance: "CONFIGURED" as const, security: "SAFE"      as const, whiteLabel: "LIVE" as const },
    { id: "BRK-1002", name: "NovaTrust FX",     legalEntity: "NovaTrust Holdings BVI",    region: "APAC",  primaryDomain: "portal.novatrustfx.com",  environment: "PROD"  as const, lifecycle: "LIVE" as const,        plan: "PRO"        as const, payment: "DUE_SOON" as const, billingCycle: "QUARTERLY" as const, compliance: "CONFIGURED" as const, security: "GUARDED"   as const, whiteLabel: "LIVE" as const },
    { id: "BRK-1003", name: "Meridian Capital", legalEntity: "Meridian Capital PLC",      region: "EU",    primaryDomain: "trade.meridiancap.eu",    environment: "PROD"  as const, lifecycle: "RESTRICTED" as const,  plan: "PRO"        as const, payment: "OVERDUE" as const,  billingCycle: "MONTHLY"   as const, compliance: "AT_RISK"    as const, security: "ELEVATED"  as const, whiteLabel: "LIVE" as const },
    { id: "BRK-1004", name: "Coastline Prime",  legalEntity: "Coastline Prime Ltd",       region: "LATAM", primaryDomain: "platform.coastlineprime.io", environment: "PROD" as const, lifecycle: "LIVE" as const,   plan: "STANDARD"   as const, payment: "PAID"    as const, billingCycle: "MONTHLY"   as const, compliance: "CONFIGURED" as const, security: "SAFE"      as const, whiteLabel: "LIVE" as const },
    { id: "BRK-1005", name: "Aegis Global",     legalEntity: "Aegis Global Holdings",     region: "MEA",   primaryDomain: "terminal.aegisglobal.io", environment: "STAGE" as const, lifecycle: "ONBOARDING" as const,  plan: "ENTERPRISE" as const, payment: "PAID"    as const, billingCycle: "ANNUAL"    as const, compliance: "PARTIAL"    as const, security: "GUARDED"   as const, whiteLabel: "PARTIAL" as const },
    { id: "BRK-1006", name: "Orbital FX",       legalEntity: "Orbital FX OU",             region: "EU",    primaryDomain: "trade.orbitalfx.eu",      environment: "STAGE" as const, lifecycle: "QA_REVIEW" as const,   plan: "PRO"        as const, payment: "PAID"    as const, billingCycle: "QUARTERLY" as const, compliance: "PARTIAL"    as const, security: "SAFE"      as const, whiteLabel: "READY"   as const },
    { id: "BRK-1007", name: "Sentinel Trade",   legalEntity: "Sentinel Trade Co.",        region: "APAC",  primaryDomain: null,                      environment: "PROD"  as const, lifecycle: "SUSPENDED" as const,   plan: "STANDARD"   as const, payment: "SUSPENDED_BILLING" as const, billingCycle: "MONTHLY" as const, compliance: "ESCALATED" as const, security: "HIGH_RISK" as const, whiteLabel: "LIVE" as const },
  ];
  for (const t of tenantSeed) {
    await prisma.tenant.upsert({
      where: { id: t.id },
      update: t,
      create: t,
    });
  }

  // ── Bind feeds + LPs to first 4 tenants ────────────────────
  const bindings = [
    { tenantId: "BRK-1001", providerId: "FP-001" },
    { tenantId: "BRK-1002", providerId: "FP-001" },
    { tenantId: "BRK-1003", providerId: "FP-002" },
    { tenantId: "BRK-1004", providerId: "FP-001" },
  ];
  for (const b of bindings) {
    await prisma.tenantFeedBinding.upsert({
      where: {
        tenantId_providerId_environment: {
          tenantId: b.tenantId,
          providerId: b.providerId,
          environment: "PROD",
        },
      },
      update: {}, create: b,
    });
  }

  const lpBindings = [
    { tenantId: "BRK-1001", lpId: "LP-01", routePolicy: "A-Book Pass-through" },
    { tenantId: "BRK-1002", lpId: "LP-02", routePolicy: "Hybrid by Symbol" },
    { tenantId: "BRK-1003", lpId: "LP-03", routePolicy: "B-Book Internal" },
    { tenantId: "BRK-1004", lpId: "LP-04", routePolicy: "Aggregated Best-of-4" },
  ];
  for (const b of lpBindings) {
    await prisma.tenantLPBinding.upsert({
      where: { tenantId_lpId: { tenantId: b.tenantId, lpId: b.lpId } },
      update: { routePolicy: b.routePolicy },
      create: b,
    });
  }

  // ── Users (one per realm) ──────────────────────────────────
  // R2 — User uniqueness is now @@unique([realm, tenantId, email]). Postgres
  // treats NULL tenantId as distinct, so the compound key won't match for
  // INFRAOS users (where tenantId is null). Use findFirst + manual update/create.
  const mkUser = async (email: string, name: string, realm: Realm, role: Role, tenantId: string | null) => {
    const existing = await prisma.user.findFirst({ where: { realm, tenantId, email } });
    const update = {
      passwordHash: pw,
      twoFactorEnabled: true,
      twoFactorSecret: SEED_TOTP_SECRET,
      twoFactorEnrolledAt: new Date(),
    };
    if (existing) {
      return prisma.user.update({ where: { id: existing.id }, data: update });
    }
    return prisma.user.create({
      data: { email, name, realm, role, tenantId, ...update },
    });
  };

  await mkUser("admin@aeronex.io",       "N. Osei",   "INFRAOS", "PROVIDER_ADMIN", null);
  await mkUser("support@aeronex.io",     "R. Kaur",   "INFRAOS", "SUPPORT",         null);
  await mkUser("security@aeronex.io",    "V. Okafor", "INFRAOS", "SECURITY",        null);
  await mkUser("admin@halcyonfx.com",    "H. Admin",  "BROKER",  "BROKER_ADMIN",    "BRK-1001");
  await mkUser("manager@halcyonfx.com",  "H. Manager","BROKER",  "BROKER_MANAGER",  "BRK-1001");
  await mkUser("trader@example.com",     "A. Trader", "CLIENT",  "TRADER",          "BRK-1001");

  // ── Clients & accounts for BRK-1001 ────────────────────────
  const client = await prisma.client.upsert({
    where: { tenantId_code: { tenantId: "BRK-1001", code: "CL-0001" } },
    update: {},
    create: {
      tenantId: "BRK-1001", code: "CL-0001",
      name: "A. Trader", email: "trader@example.com",
      country: "AE", kyc: "FULL", risk: "SAFE", status: "ACTIVE",
    },
  });
  await prisma.account.upsert({
    where: { id: "ACC-100045" },
    update: {},
    create: {
      id: "ACC-100045", tenantId: "BRK-1001", clientId: client.id,
      type: "LIVE", server: "PROD-01", currency: "USD", leverage: "1:200",
      balance: 25000, equity: 24820, freeMargin: 21100, marginLevel: 1120,
    },
  });

  // ── Invoices ───────────────────────────────────────────────
  await prisma.invoice.createMany({
    data: [
      { id: "INV-20260401-001", tenantId: "BRK-1001", period: "2026-03", amount: 38500, payment: "PAID",              dueAt: new Date("2026-04-10"), paidAt: new Date("2026-04-02") },
      { id: "INV-20260401-002", tenantId: "BRK-1002", period: "2026-Q1", amount: 24200, payment: "DUE_SOON",          dueAt: new Date("2026-04-28") },
      { id: "INV-20260401-003", tenantId: "BRK-1003", period: "2026-03", amount:  9750, payment: "OVERDUE",           dueAt: new Date("2026-04-10") },
      { id: "INV-20260401-004", tenantId: "BRK-1004", period: "2026-03", amount:  5200, payment: "PAID",              dueAt: new Date("2026-04-10"), paidAt: new Date("2026-04-06") },
      { id: "INV-20260401-005", tenantId: "BRK-1007", period: "2026-02", amount: 14200, payment: "SUSPENDED_BILLING", dueAt: new Date("2026-03-10") },
    ],
    skipDuplicates: true,
  });

  // ── Quotes (market watch feed) ─────────────────────────────
  await prisma.quote.createMany({
    data: [
      { symbol: "EURUSD", bid: 1.0874, ask: 1.0875, last: 1.0875, dailyHigh: 1.0912, dailyLow: 1.0840, changePct:  0.15, volume24h: 1_250_000 },
      { symbol: "GBPUSD", bid: 1.2512, ask: 1.2513, last: 1.2513, dailyHigh: 1.2560, dailyLow: 1.2480, changePct: -0.12, volume24h:   980_000 },
      { symbol: "USDJPY", bid: 152.34, ask: 152.36, last: 152.35, dailyHigh: 152.80, dailyLow: 151.90, changePct:  0.22, volume24h: 1_410_000 },
      { symbol: "XAUUSD", bid: 2344.2, ask: 2344.7, last: 2344.5, dailyHigh: 2360.1, dailyLow: 2330.8, changePct:  0.42, volume24h:    42_000 },
      { symbol: "XAGUSD", bid: 27.82,  ask: 27.85,  last: 27.84,  dailyHigh: 28.10,  dailyLow: 27.60,  changePct: -0.08, volume24h:    68_000 },
      { symbol: "US500",  bid: 5234.1, ask: 5234.6, last: 5234.3, dailyHigh: 5252.4, dailyLow: 5210.9, changePct:  0.35, volume24h:   120_000 },
      { symbol: "NAS100", bid: 18234,  ask: 18237,  last: 18236,  dailyHigh: 18320,  dailyLow: 18100,  changePct:  0.52, volume24h:    95_000 },
      { symbol: "BTCUSD", bid: 64210,  ask: 64245,  last: 64228,  dailyHigh: 65100,  dailyLow: 63400,  changePct:  1.12, volume24h:    14_500 },
      { symbol: "ETHUSD", bid: 3184.2, ask: 3185.6, last: 3184.9, dailyHigh: 3220.8, dailyLow: 3152.4, changePct:  0.88, volume24h:    32_400 },
      { symbol: "WTI",    bid: 82.14,  ask: 82.18,  last: 82.16,  dailyHigh: 82.80,  dailyLow: 81.50,  changePct: -0.22, volume24h:    18_200 },
    ],
    skipDuplicates: true,
  });

  // ── Sample money operations for BRK-1001 (demo approval queue) ─
  const trader = await prisma.user.findFirst({
    where: { realm: "CLIENT", tenantId: "BRK-1001", email: "trader@example.com" },
  });
  const traderId = trader?.id ?? "system";

  const haveDeposits = await prisma.deposit.count({ where: { tenantId: "BRK-1001" } });
  if (haveDeposits === 0) {
    await prisma.deposit.createMany({
      data: [
        { tenantId: "BRK-1001", accountId: "ACC-100045", amount: 5000, currency: "USD", method: "WIRE",   reference: "WR-774411", submittedBy: traderId, status: "PENDING" },
        { tenantId: "BRK-1001", accountId: "ACC-100045", amount: 1500, currency: "USD", method: "CARD",   reference: "**** 4242", submittedBy: traderId, status: "APPROVED" },
        { tenantId: "BRK-1001", accountId: "ACC-100045", amount:  800, currency: "USD", method: "CRYPTO", reference: "TX-0xabc…", submittedBy: traderId, status: "SETTLED" },
      ],
    });
  }

  const haveWithdrawals = await prisma.withdrawal.count({ where: { tenantId: "BRK-1001" } });
  if (haveWithdrawals === 0) {
    await prisma.withdrawal.createMany({
      data: [
        { tenantId: "BRK-1001", accountId: "ACC-100045", amount: 2000, currency: "USD", method: "WIRE",   destination: "IBAN AE07 0331 2345 6789 0123", submittedBy: traderId, status: "PENDING" },
        { tenantId: "BRK-1001", accountId: "ACC-100045", amount:  500, currency: "USD", method: "CRYPTO", destination: "0xdeadbeef12345678",              submittedBy: traderId, status: "APPROVED" },
      ],
    });
  }

  // Default watchlist for trader
  const existingWl = await prisma.watchlist.findFirst({ where: { tenantId: "BRK-1001", ownerUserId: traderId } });
  if (!existingWl && trader) {
    const wl = await prisma.watchlist.create({
      data: { tenantId: "BRK-1001", ownerUserId: traderId, name: "Default" },
    });
    await prisma.watchlistSymbol.createMany({
      data: ["EURUSD", "XAUUSD", "BTCUSD", "US500"].map((symbol) => ({ watchlistId: wl.id, symbol })),
      skipDuplicates: true,
    });
  }

  // ── Incidents ──────────────────────────────────────────────
  const haveIncidents = await prisma.incident.count();
  if (haveIncidents === 0) {
    await prisma.incident.createMany({
      data: [
        {
          id: "INC-4411",
          title: "Feed Aggregator tick delay spike",
          service: "Feed Aggregator",
          severity: "SEV2",
          status: "MITIGATED",
          startedAt: new Date("2026-04-15T06:30:00Z"),
          tenantsImpacted: 3,
        },
        {
          id: "INC-4410",
          title: "Payment Webhook Bus lag",
          service: "Payment Webhook",
          severity: "SEV3",
          status: "INVESTIGATING",
          startedAt: new Date("2026-04-15T04:02:00Z"),
          tenantsImpacted: 2,
        },
        {
          id: "INC-4409",
          title: "Chart Service latency on XAUUSD",
          service: "Chart Service",
          severity: "SEV3",
          status: "IDENTIFIED",
          startedAt: new Date("2026-04-14T22:40:00Z"),
          tenantsImpacted: 5,
        },
      ],
    });
  }

  // ── Audit Entries ─────────────────────────────────────────
  const haveAudit = await prisma.auditEntry.count();
  if (haveAudit === 0) {
    const adminUser   = await prisma.user.findFirst({ where: { realm: "INFRAOS", tenantId: null, email: "admin@aeronex.io" } });
    const supportUser = await prisma.user.findFirst({ where: { realm: "INFRAOS", tenantId: null, email: "support@aeronex.io" } });

    await prisma.auditEntry.createMany({
      data: [
        {
          at: new Date("2026-04-15T08:40:00Z"),
          actorUserId: adminUser?.id ?? null,
          actorLabel: "N. Osei",
          role: "Provider Admin",
          action: "Tenant lifecycle: LIVE",
          targetType: "TENANT",
          targetId: "BRK-1001",
          tenantId: "BRK-1001",
          severity: "INFO",
        },
        {
          at: new Date("2026-04-15T08:10:00Z"),
          actorLabel: "billing-job",
          role: "System",
          action: "Grace period applied",
          targetType: "TENANT",
          targetId: "BRK-1002",
          tenantId: "BRK-1002",
          severity: "WARN",
        },
        {
          at: new Date("2026-04-15T07:22:00Z"),
          actorLabel: "compliance-bot",
          role: "System",
          action: "Compliance state: AT_RISK",
          targetType: "TENANT",
          targetId: "BRK-1003",
          tenantId: "BRK-1003",
          severity: "WARN",
        },
        {
          at: new Date("2026-04-15T06:45:00Z"),
          actorUserId: supportUser?.id ?? null,
          actorLabel: "R. Kaur",
          role: "Support",
          action: "Feed failover FP-001 → FP-002",
          targetType: "FEED",
          targetId: "FP-001",
          tenantId: "BRK-1003",
          severity: "CRIT",
        },
        {
          at: new Date("2026-04-14T22:10:00Z"),
          actorLabel: "suspend-job",
          role: "System",
          action: "Lifecycle: SUSPENDED (billing)",
          targetType: "TENANT",
          targetId: "BRK-1007",
          tenantId: "BRK-1007",
          severity: "CRIT",
        },
        {
          at: new Date("2026-04-14T20:30:00Z"),
          actorLabel: "L. Tan",
          role: "Provider Admin",
          action: "White label LIVE",
          targetType: "TENANT",
          targetId: "BRK-1002",
          tenantId: "BRK-1002",
          severity: "INFO",
        },
      ],
    });
  }

  // ── Support Tickets ───────────────────────────────────────
  const haveTickets = await prisma.supportTicket.count();
  if (haveTickets === 0) {
    await prisma.supportTicket.createMany({
      data: [
        {
          id: "TCK-9001",
          tenantId: "BRK-1003",
          category: "FEED",
          module: "Feed & Bridge",
          priority: "P1",
          severity: "CRIT",
          status: "IN_PROGRESS",
          assignee: "R. Kaur",
          sla: "BREACHED",
          createdAt: new Date("2026-04-15T06:40:00Z"),
          firstResponseDue: new Date("2026-04-15T07:10:00Z"),
        },
        {
          id: "TCK-9002",
          tenantId: "BRK-1002",
          category: "BILLING",
          module: "Invoicing",
          priority: "P2",
          severity: "MED",
          status: "ASSIGNED",
          assignee: "M. Alvarez",
          sla: "ON_TRACK",
          createdAt: new Date("2026-04-15T05:10:00Z"),
          firstResponseDue: new Date("2026-04-15T09:10:00Z"),
        },
        {
          id: "TCK-9003",
          tenantId: "BRK-1005",
          category: "BRANDING",
          module: "White Label",
          priority: "P3",
          severity: "LOW",
          status: "WAITING",
          assignee: "M. Alvarez",
          sla: "ON_TRACK",
          createdAt: new Date("2026-04-14T18:30:00Z"),
          firstResponseDue: new Date("2026-04-15T14:30:00Z"),
        },
        {
          id: "TCK-9004",
          tenantId: "BRK-1006",
          category: "INTEGRATION",
          module: "LP Bridge",
          priority: "P2",
          severity: "HIGH",
          status: "OPEN",
          assignee: null,
          sla: "DUE_SOON",
          createdAt: new Date("2026-04-15T07:55:00Z"),
          firstResponseDue: new Date("2026-04-15T11:55:00Z"),
        },
      ],
    });
  }

  // ── Security Events ───────────────────────────────────────
  const haveSecEvents = await prisma.securityEvent.count();
  if (haveSecEvents === 0) {
    await prisma.securityEvent.createMany({
      data: [
        {
          id: "SE-01",
          at: new Date("2026-04-15T08:31:00Z"),
          type: "ADMIN_LOGIN_ANOMALY",
          actor: "admin@aegisglobal.io",
          source: "IP 102.89.x.x / LG",
          severity: "GUARDED",
          resolved: false,
        },
        {
          id: "SE-02",
          at: new Date("2026-04-15T04:02:00Z"),
          type: "BRUTE_FORCE",
          actor: "support@sentineltrade.co",
          source: "IP 45.11.x.x",
          severity: "HIGH_RISK",
          resolved: false,
        },
        {
          id: "SE-03",
          at: new Date("2026-04-14T19:10:00Z"),
          type: "CERT_EXPIRY",
          actor: "trade.meridiancap.eu",
          source: "ACME",
          severity: "ELEVATED",
          resolved: false,
        },
        {
          id: "SE-04",
          at: new Date("2026-04-14T12:20:00Z"),
          type: "FAILED_2FA",
          actor: "ops@novatrustfx.com",
          source: "Portal",
          severity: "SAFE",
          resolved: true,
        },
        {
          id: "SE-05",
          at: new Date("2026-04-13T23:41:00Z"),
          type: "SECRET_EXPIRY",
          actor: "lp-bridge/trueeight",
          source: "Vault",
          severity: "ELEVATED",
          resolved: false,
        },
      ],
    });
  }

  // ── Sample Trade for cross-portal verification ────────────
  const haveTrades = await prisma.trade.count({ where: { tenantId: "BRK-1001" } });
  if (haveTrades === 0) {
    await prisma.trade.createMany({
      data: [
        {
          id: "T-20260415-000001",
          tenantId: "BRK-1001",
          accountId: "ACC-100045",
          symbol: "XAUUSD",
          side: "BUY",
          volume: 0.10,
          openPrice: 2344.50,
          status: "OPEN",
          openedAt: new Date("2026-04-15T09:00:00Z"),
          lp: "LP-01",
        },
        {
          id: "T-20260415-000002",
          tenantId: "BRK-1001",
          accountId: "ACC-100045",
          symbol: "EURUSD",
          side: "SELL",
          volume: 0.50,
          openPrice: 1.08740,
          status: "OPEN",
          openedAt: new Date("2026-04-15T09:15:00Z"),
          lp: "LP-02",
        },
        {
          id: "T-20260414-000001",
          tenantId: "BRK-1001",
          accountId: "ACC-100045",
          symbol: "BTCUSD",
          side: "BUY",
          volume: 0.01,
          openPrice: 64210.00,
          pnl: 180.00,
          status: "CLOSED",
          openedAt: new Date("2026-04-14T14:30:00Z"),
          closedAt: new Date("2026-04-14T18:45:00Z"),
          lp: "LP-01",
        },
      ],
    });
  }

  console.log("✓ Seeded AeroNex ecosystem");
  console.log("  Login with (password: test123 | 2FA enabled):");
  console.log("    admin@aeronex.io       (InfraOS · PROVIDER_ADMIN)");
  console.log("    admin@halcyonfx.com    (Broker · BROKER_ADMIN · BRK-1001)");
  console.log("    trader@example.com     (Client · TRADER · BRK-1001)");
  console.log("  TOTP Secret (all accounts): " + SEED_TOTP_SECRET);
  console.log("  Add to authenticator app manually or use otpauth://totp/AeroNex:seed?secret=" + SEED_TOTP_SECRET);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
