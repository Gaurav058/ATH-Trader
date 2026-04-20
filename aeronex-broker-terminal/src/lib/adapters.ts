/**
 * Adapters: API DTO → Broker Terminal frontend shapes.
 * Fills display-only fields with defaults so existing pages render unchanged.
 */
import type { Client, Account, Trade, AuditEntry } from "@/types";
import type { Account as ApiAccount, Trade as ApiTrade, AuditEntry as ApiAudit } from "./api-types";

export type ApiClient = {
  id: string; code: string; name: string; email: string | null;
  country: string | null; kyc: "NONE" | "BASIC" | "FULL";
  risk: "SAFE" | "GUARDED" | "ELEVATED" | "HIGH_RISK";
  status: "ACTIVE" | "LOCKED" | "CLOSED";
};

export function toClient(c: ApiClient): Client {
  const map: Record<string, Client["status"]> = {
    ACTIVE: "ACTIVE", LOCKED: "RESTRICTED", CLOSED: "FROZEN",
  };
  return {
    id: c.code, name: c.name, country: c.country ?? "—",
    status: map[c.status] ?? "ACTIVE",
    owner: "—", accounts: 0,
    kyc: c.kyc === "FULL" ? "VERIFIED" : c.kyc === "BASIC" ? "PENDING" : "REJECTED",
    restrictions: 0, financeWarn: false, lastActivity: "—",
  };
}

export function toAccount(a: ApiAccount & { client?: { code: string; name: string } | null }): Account {
  return {
    id: a.id, client: a.client?.name ?? a.clientId,
    group: a.server, leverage: a.leverage,
    status: a.status === "ACTIVE" ? "ENABLED" : a.status === "LOCKED" ? "FROZEN" : "DISABLED",
    balance: Number(a.balance), equity: Number(a.equity),
    marginLevel: Number(a.marginLevel ?? 0), lastTrade: "—",
    environment: "LIVE", warning: "NONE",
  };
}

export function toTrade(t: ApiTrade & { account?: { client?: { name: string } | null } | null }): Trade {
  const statusMap: Record<string, Trade["status"]> = {
    OPEN: "OPEN", CLOSED: "CLOSED", PENDING: "PENDING",
    CANCELED: "CANCELLED", CANCELLED: "CANCELLED", REJECTED: "CLOSED",
  };
  return {
    id: t.id, account: t.accountId,
    client: t.account?.client?.name ?? "—",
    symbol: t.symbol, side: t.side, volume: Number(t.volume),
    openPrice: Number(t.openPrice),
    currentPrice: Number(t.closePrice ?? t.openPrice),
    sl: t.sl != null ? Number(t.sl) : null,
    tp: t.tp != null ? Number(t.tp) : null,
    pnl: Number(t.profit ?? 0),
    status: statusMap[t.status] ?? "OPEN",
    openTime: t.openedAt.replace("T", " ").slice(0, 16),
  };
}

export function toAudit(a: ApiAudit): AuditEntry {
  return {
    id: a.id,
    actor: a.actor,
    time: a.at.replace("T", " ").slice(0, 16),
    target: a.targetType + (a.targetId ? `:${a.targetId}` : ""),
    action: a.action,
    origin: "MANUAL",
    outcome: "SUCCESS",
    before: "—",
    after: "—",
  };
}