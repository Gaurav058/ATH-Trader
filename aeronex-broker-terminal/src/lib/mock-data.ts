import type { Account, AuditEntry, Client, LPBridge, MarginAlert, Trade } from "@/types";

export const clients: Client[] = [
  { id: "CL-100234", name: "Arjun Mehta", country: "IN", status: "ACTIVE", owner: "Desk A", accounts: 3, kyc: "VERIFIED", restrictions: 0, financeWarn: false, lastActivity: "2m ago" },
  { id: "CL-100891", name: "Sofia Rossi", country: "IT", status: "RESTRICTED", owner: "Desk B", accounts: 2, kyc: "VERIFIED", restrictions: 1, financeWarn: true, lastActivity: "14m ago" },
  { id: "CL-102938", name: "Daniel Chen", country: "SG", status: "FROZEN", owner: "Desk A", accounts: 5, kyc: "VERIFIED", restrictions: 2, financeWarn: true, lastActivity: "1h ago" },
  { id: "CL-103455", name: "Aisha Khan", country: "AE", status: "KYC_PENDING", owner: "Desk C", accounts: 1, kyc: "PENDING", restrictions: 0, financeWarn: false, lastActivity: "3h ago" },
  { id: "CL-104102", name: "Lukas Weber", country: "DE", status: "ACTIVE", owner: "Desk B", accounts: 4, kyc: "VERIFIED", restrictions: 0, financeWarn: false, lastActivity: "just now" },
  { id: "CL-104588", name: "Marcos Silva", country: "BR", status: "ACTIVE", owner: "Desk A", accounts: 2, kyc: "VERIFIED", restrictions: 0, financeWarn: false, lastActivity: "7m ago" },
];

export const accounts: Account[] = [
  { id: "100234", client: "Arjun Mehta", group: "LIVE-ECN", leverage: "1:100", status: "ENABLED", balance: 52300.12, equity: 53120.88, marginLevel: 742, lastTrade: "11:42:03", environment: "LIVE", warning: "NONE" },
  { id: "100891", client: "Sofia Rossi", group: "LIVE-STD", leverage: "1:200", status: "READ_ONLY", balance: 8400.00, equity: 7911.22, marginLevel: 124, lastTrade: "11:40:55", environment: "LIVE", warning: "MED" },
  { id: "102938", client: "Daniel Chen", group: "LIVE-ECN", leverage: "1:50",  status: "FROZEN", balance: 215000, equity: 212300, marginLevel: 402, lastTrade: "09:11:12", environment: "LIVE", warning: "HIGH" },
  { id: "103455", client: "Aisha Khan",  group: "DEMO-STD", leverage: "1:500", status: "ENABLED", balance: 10000, equity: 10000, marginLevel: null, lastTrade: "—", environment: "DEMO", warning: "NONE" },
  { id: "104102", client: "Lukas Weber", group: "LIVE-PRIME", leverage: "1:30", status: "ENABLED", balance: 480000, equity: 481250, marginLevel: 912, lastTrade: "11:42:41", environment: "LIVE", warning: "NONE" },
  { id: "104588", client: "Marcos Silva", group: "LIVE-STD", leverage: "1:200", status: "DISABLED", balance: 300, equity: 300, marginLevel: null, lastTrade: "—", environment: "LIVE", warning: "LOW" },
];

export const trades: Trade[] = [
  { id: "T-784512", account: "100234", client: "Arjun Mehta", symbol: "XAUUSD", side: "BUY", volume: 1.5, openPrice: 1958.20, currentPrice: 1962.40, sl: 1950.00, tp: 1970.00, pnl: 630, status: "OPEN", openTime: "11:05:22" },
  { id: "T-784530", account: "100234", client: "Arjun Mehta", symbol: "EURUSD", side: "SELL", volume: 2.0, openPrice: 1.0842, currentPrice: 1.0836, sl: 1.0860, tp: 1.0800, pnl: 120, status: "OPEN", openTime: "11:07:41" },
  { id: "T-784601", account: "100891", client: "Sofia Rossi", symbol: "US30", side: "BUY", volume: 0.5, openPrice: 34210, currentPrice: 34185, sl: 34100, tp: 34350, pnl: -125, status: "OPEN", openTime: "10:52:00" },
  { id: "T-784622", account: "102938", client: "Daniel Chen", symbol: "BTCUSD", side: "BUY", volume: 0.2, openPrice: 43120, currentPrice: 43510, pnl: 78, sl: 42800, tp: 44000, status: "OPEN", openTime: "09:11:12" },
  { id: "T-784644", account: "104102", client: "Lukas Weber", symbol: "GBPUSD", side: "SELL", volume: 3.0, openPrice: 1.2645, currentPrice: 1.2631, sl: 1.2680, tp: 1.2580, pnl: 420, status: "OPEN", openTime: "11:32:10" },
  { id: "T-784651", account: "104588", client: "Marcos Silva", symbol: "USDJPY", side: "BUY", volume: 1.0, openPrice: 149.82, currentPrice: 149.74, sl: 149.40, tp: 150.40, pnl: -80, status: "OPEN", openTime: "11:35:55" },
];

export const marginAlerts: MarginAlert[] = [
  { accountId: "100891", client: "Sofia Rossi", equity: 7911.22, usedMargin: 6400, marginLevel: 124, threshold: "CALL", urgency: "HIGH" },
  { accountId: "102938", client: "Daniel Chen", equity: 212300, usedMargin: 52800, marginLevel: 402, threshold: "WARN", urgency: "MED" },
  { accountId: "104588", client: "Marcos Silva", equity: 300, usedMargin: 250, marginLevel: 120, threshold: "CALL", urgency: "HIGH" },
];

export const lpBridges: LPBridge[] = [
  { id: "LP-01", provider: "FXMarketNet", type: "STP", connection: "LIVE", volume24h: 418_200_000, fx: 1.0, status: "NORMAL" },
  { id: "LP-02", provider: "PrimeFX",     type: "A-Book", connection: "LIVE", volume24h: 196_900_000, fx: 1.0, status: "NORMAL" },
  { id: "LP-03", provider: "CoreDepth",   type: "Hybrid", connection: "DEGRADED", volume24h: 87_400_000,  fx: 1.0, status: "WARN" },
  { id: "LP-04", provider: "TrueEight",   type: "B-Book", connection: "LIVE", volume24h: 54_300_000,  fx: 1.0, status: "NORMAL" },
];

export const auditEntries: AuditEntry[] = [
  { id: "A-9001", actor: "admin.arya", time: "11:42:14", target: "Account 100891", action: "APPLY_RESTRICTION", before: "none", after: "withdrawal_freeze", reason: "compliance review", origin: "MANUAL", outcome: "SUCCESS" },
  { id: "A-9002", actor: "ai.console", time: "11:40:02", target: "Trade T-784622", action: "MODIFY_SL", before: "42600", after: "42800", reason: "operator approved AI preview", origin: "AI", outcome: "SUCCESS" },
  { id: "A-9003", actor: "mgr.leo",    time: "11:33:51", target: "Account 102938", action: "FREEZE", before: "ENABLED", after: "FROZEN", reason: "suspicious activity", origin: "MANUAL", outcome: "SUCCESS" },
  { id: "A-9004", actor: "admin.arya", time: "11:29:11", target: "Account 104588", action: "DISABLE", before: "ENABLED", after: "DISABLED", reason: "dormant / low balance", origin: "MANUAL", outcome: "SUCCESS" },
];

export const summary = {
  openTrades: 128,
  openVolume: 412.8,
  floatingPnl: 18230,
  marginCalls: marginAlerts.filter(a => a.threshold !== "WARN").length,
  activeClients: clients.filter(c => c.status === "ACTIVE").length,
  frozenAccounts: accounts.filter(a => a.status === "FROZEN").length,
  lpLive: lpBridges.filter(b => b.connection === "LIVE").length,
  lpTotal: lpBridges.length,
};
