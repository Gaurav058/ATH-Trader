"use client";
import * as React from "react";
import { cn } from "@/lib/cn";
import { positions, orders, history, transactions, notices } from "@/lib/mock-data";
import { Badge } from "@/components/ui/badge";
import { useShell } from "@/components/shell/shell-context";
import type { Position } from "@/types";

type Tab = "Positions" | "Orders" | "History" | "Transactions" | "Notices";

export function BottomTabs() {
  const { positionMode } = useShell();
  const [tab, setTab] = React.useState<Tab>("Positions");
  return (
    <div className="flex h-full flex-col bg-ink-900">
      <div className="flex items-center border-t border-b border-line bg-ink-800 text-xs">
        {(["Positions","Orders","History","Transactions","Notices"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "border-r border-line px-3 py-1.5",
              tab === t ? "bg-ink-900 text-fg" : "text-fgdim hover:text-fg"
            )}
          >
            {t}
            {t === "Positions" && <span className="ml-1 text-2xs text-fgdim">({positions.length})</span>}
            {t === "Orders" && <span className="ml-1 text-2xs text-fgdim">({orders.length})</span>}
            {t === "Notices" && <span className="ml-1 text-2xs text-warn">({notices.filter(n => n.severity !== "INFO").length})</span>}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto">
        {tab === "Positions" && <PositionsTable positionMode={positionMode} />}
        {tab === "Orders" && <OrdersTable />}
        {tab === "History" && <HistoryTable />}
        {tab === "Transactions" && <TransactionsTable />}
        {tab === "Notices" && <NoticesList />}
      </div>
    </div>
  );
}

function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <th className={cn("whitespace-nowrap border-b border-line px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-fgdim", align === "right" && "text-right", align === "center" && "text-center")}>
      {children}
    </th>
  );
}
function Td({ children, align = "left", className }: { children: React.ReactNode; align?: "left" | "right" | "center"; className?: string }) {
  return (
    <td className={cn("mono-tab whitespace-nowrap border-b border-line/40 px-3 py-1.5 text-xs", align === "right" && "text-right", align === "center" && "text-center", className)}>
      {children}
    </td>
  );
}

function PositionsTable({ positionMode }: { positionMode: "HEDGING" | "NETTING" }) {
  const calculateSwap = (p: Position) => p.side === "BUY" ? p.volume * -0.5 : p.volume * 0.3;
  const calculateCommission = (p: Position) => p.volume * 2.0;

  const displayPositions = positionMode === "NETTING" ? getNettedPositions(positions) : positions;

  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["ID","Symbol","Side","Vol","Open","Current","SL","TP","Margin","Swap","Commission","P/L","Open Time"].map((h,i) => (
          <Th key={h} align={["Vol","Open","Current","SL","TP","Margin","Swap","Commission","P/L"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {displayPositions.map((p) => {
          const swap = calculateSwap(p);
          const commission = calculateCommission(p);
          const totalPnL = p.pnl + swap - commission;
          return (
            <tr key={p.id} className="hover:bg-ink-700/60">
              <Td>{p.id}</Td>
              <Td>{p.symbol}</Td>
              <Td><Badge tone={p.side === "BUY" ? "good" : "bad"}>{p.side}</Badge></Td>
              <Td align="right">{p.volume.toFixed(2)}</Td>
              <Td align="right">{p.openPrice}</Td>
              <Td align="right">{p.currentPrice}</Td>
              <Td align="right">{p.sl ?? "—"}</Td>
              <Td align="right">{p.tp ?? "—"}</Td>
              <Td align="right">${p.margin.toLocaleString()}</Td>
              <Td align="right" className={swap >= 0 ? "text-good" : "text-bad"}>{swap >= 0 ? "+" : ""}{swap.toFixed(2)}</Td>
              <Td align="right">{commission.toFixed(2)}</Td>
              <Td align="right" className={totalPnL >= 0 ? "text-good" : "text-bad"}>{totalPnL >= 0 ? "+" : ""}{totalPnL}</Td>
              <Td>{p.openTime}</Td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function getNettedPositions(positions: Position[]): Position[] {
  const netMap = new Map<string, Position>();
  for (const p of positions) {
    if (netMap.has(p.symbol)) {
      const existing = netMap.get(p.symbol)!;
      const netVolume = existing.side === "BUY" ? existing.volume - p.volume : p.volume - existing.volume;
      if (netVolume > 0) {
        existing.side = existing.side === "BUY" ? "BUY" : "SELL";
        existing.volume = netVolume;
      } else if (netVolume < 0) {
        existing.side = existing.side === "BUY" ? "SELL" : "BUY";
        existing.volume = Math.abs(netVolume);
      } else {
        netMap.delete(p.symbol);
      }
    } else {
      netMap.set(p.symbol, { ...p });
    }
  }
  return Array.from(netMap.values());
}
function OrdersTable() {
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["ID","Symbol","Type","Price","Vol","SL","TP","Status","Created"].map((h) => (
          <Th key={h} align={["Price","Vol","SL","TP"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id} className="hover:bg-ink-700/60">
            <Td>{o.id}</Td>
            <Td>{o.symbol}</Td>
            <Td><Badge tone="info">{o.type}</Badge></Td>
            <Td align="right">{o.price}</Td>
            <Td align="right">{o.volume.toFixed(2)}</Td>
            <Td align="right">{o.sl ?? "—"}</Td>
            <Td align="right">{o.tp ?? "—"}</Td>
            <Td><Badge tone={o.status === "PENDING" ? "warn" : o.status === "FILLED" ? "good" : "neutral"}>{o.status}</Badge></Td>
            <Td>{o.created}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function HistoryTable() {
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["ID","Symbol","Side","Vol","Open","Close","P/L","Swap","Commission","Closed"].map((h) => (
          <Th key={h} align={["Vol","Open","Close","P/L","Swap","Commission"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {history.map((h) => (
          <tr key={h.id} className="hover:bg-ink-700/60">
            <Td>{h.id}</Td>
            <Td>{h.symbol}</Td>
            <Td><Badge tone={h.side === "BUY" ? "good" : "bad"}>{h.side}</Badge></Td>
            <Td align="right">{h.volume.toFixed(2)}</Td>
            <Td align="right">{h.openPrice}</Td>
            <Td align="right">{h.closePrice}</Td>
            <Td align="right" className={h.pnl >= 0 ? "text-good" : "text-bad"}>{h.pnl >= 0 ? "+" : ""}{h.pnl}</Td>
            <Td align="right">{h.swap.toFixed(2)}</Td>
            <Td align="right">{h.commission.toFixed(2)}</Td>
            <Td>{h.closed}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function TransactionsTable() {
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["ID","Type","Amount","Currency","Status","Method","Time"].map((h) => (
          <Th key={h} align={["Amount"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {transactions.map((t) => (
          <tr key={t.id} className="hover:bg-ink-700/60">
            <Td>{t.id}</Td>
            <Td><Badge tone={t.type === "DEPOSIT" ? "good" : t.type === "WITHDRAW" ? "warn" : "info"}>{t.type}</Badge></Td>
            <Td align="right">${t.amount.toLocaleString()}</Td>
            <Td>{t.currency}</Td>
            <Td><Badge tone={t.status === "PROCESSED" ? "good" : t.status === "PENDING" ? "warn" : "bad"}>{t.status}</Badge></Td>
            <Td>{t.method ?? "—"}</Td>
            <Td>{t.time}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function NoticesList() {
  return (
    <ul className="divide-y divide-line/40 text-xs">
      {notices.map((n) => (
        <li key={n.id} className="flex items-start gap-3 px-3 py-2">
          <Badge tone={n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info"}>{n.kind}</Badge>
          <div className="flex-1">
            <div className="font-semibold text-fg">{n.title}</div>
            <div className="text-fgdim">{n.detail}</div>
          </div>
          <span className="text-2xs text-fgdim">{n.time}</span>
        </li>
      ))}
    </ul>
  );
}
