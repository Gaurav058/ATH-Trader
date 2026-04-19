"use client";
import * as React from "react";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { useShell } from "@/components/shell/shell-context";
import { useApiWithRefetch } from "@/lib/use-api-with-refetch";

type Tab = "Positions" | "Orders" | "History" | "Transactions" | "Notices";

type ApiTrade = {
  id: string; symbol: string; side: "BUY" | "SELL";
  volume: number; openPrice: number; closePrice: number | null;
  pnl?: number; profit?: number | null;
  sl?: number | null; tp?: number | null;
  status: string; openedAt: string; closedAt: string | null;
};
type TxRow = {
  id: string; kind: string; amount: number | string;
  balanceAfter: number | string; createdAt: string;
  description?: string | null;
  account?: { currency?: string } | null;
};
type ApiNotice = {
  id: string; severity: "INFO" | "WARN" | "CRIT";
  title: string; body: string; publishedAt: string;
};

export function BottomTabs() {
  const { positionMode, account } = useShell();
  const [tab, setTab] = React.useState<Tab>("Positions");
  const [collapsed, setCollapsed] = React.useState(false);
  const [hint, setHint] = React.useState<string | null>(null);

  // Live data from API with external refetch capability — scoped to selected account
  const acctQ = account ? `&accountId=${account}` : "";
  const posCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=OPEN${acctQ}`, { refreshKey: "trades-created" });
  const ordCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=PENDING${acctQ}`, { refreshKey: "trades-created" });
  const histCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=CLOSED&limit=100${acctQ}`, { refreshKey: "trades-created" });
  const txCtx = useApiWithRefetch<TxRow[]>(`/api/transactions?limit=100${acctQ}`, { refreshKey: "tx-created" });
  const notCtx = useApiWithRefetch<ApiNotice[]>("/api/notices", { refreshKey: "notices-updated" });

  const positionsData = posCtx.data;
  const ordersData = ordCtx.data;
  const historyData = histCtx.data;
  const txData = txCtx.data;
  const noticesData = notCtx.data;
  
  // Track loading state for visual feedback
  const isLoadingPositions = posCtx.loading;
  const isLoadingOrders = ordCtx.loading;
  const isLoadingHistory = histCtx.loading;
  const isLoadingTx = txCtx.loading;
  const isLoadingNotices = notCtx.loading;

  const positions  = positionsData ?? [];
  const orders     = ordersData ?? [];
  const history    = historyData ?? [];
  const txRows     = txData ?? [];
  const notices    = noticesData ?? [];
  const urgentCnt  = notices.filter((n) => n.severity !== "INFO").length;

  React.useEffect(() => {
    const onToggle = () => setCollapsed((v) => !v);
    const onReset = () => setCollapsed(false);
    const onOpenTab = (e: Event) => {
      const detail = (e as CustomEvent<Tab>).detail;
      if (detail) {
        setCollapsed(false);
        setTab(detail);
      }
    };
    const onPosAction = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (!action) return;
      const label =
        action === "modify" ? "Select a position to modify." :
        action === "close" ? "Select a position to close." :
        action === "partial" ? "Select a position for partial close." :
        action === "sltp" ? "Select a position to update SL/TP." :
        null;
      if (label) {
        setCollapsed(false);
        setTab("Positions");
        setHint(label);
      }
    };

    window.addEventListener("toggle-bottom-panel", onToggle as EventListener);
    window.addEventListener("reset-layout", onReset as EventListener);
    window.addEventListener("open-bottom-tab", onOpenTab as EventListener);
    window.addEventListener("open-position-action", onPosAction as EventListener);
    return () => {
      window.removeEventListener("toggle-bottom-panel", onToggle as EventListener);
      window.removeEventListener("reset-layout", onReset as EventListener);
      window.removeEventListener("open-bottom-tab", onOpenTab as EventListener);
      window.removeEventListener("open-position-action", onPosAction as EventListener);
    };
  }, []);

  React.useEffect(() => {
    const onTradesCreated = () => {
      // Force the trade terminal into view so users see the new state immediately.
      setCollapsed(false);
      setTab("Positions");
      setHint("Trade submitted. Refreshing positions...");
    };

    window.addEventListener("trades-created", onTradesCreated as EventListener);
    return () => window.removeEventListener("trades-created", onTradesCreated as EventListener);
  }, []);

  React.useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 2200);
    return () => clearTimeout(t);
  }, [hint]);

  if (collapsed) {
    return (
      <div className="flex h-full items-center justify-between border-t border-line bg-ink-800 px-3 text-xs">
        <span className="text-fgdim">Bottom panel collapsed</span>
        <button
          onClick={() => setCollapsed(false)}
          className="rounded border border-line px-2 py-0.5 text-fgdim hover:bg-ink-700 hover:text-fg"
        >
          Expand
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-ink-900">
      {hint && (
        <div className="border-b border-line bg-brand-500/10 px-3 py-1 text-2xs text-brand-300">
          {hint}
        </div>
      )}
      <div className="flex items-center border-t border-b border-line bg-ink-800 text-xs">
        {(["Positions","Orders","History","Transactions","Notices"] as Tab[]).map((t) => {
          const isLoading = 
            (t === "Positions" && isLoadingPositions) ||
            (t === "Orders" && isLoadingOrders) ||
            (t === "History" && isLoadingHistory) ||
            (t === "Transactions" && isLoadingTx) ||
            (t === "Notices" && isLoadingNotices);
          
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "border-r border-line px-3 py-1.5 flex items-center gap-1",
                tab === t ? "bg-ink-900 text-fg" : "text-fgdim hover:text-fg"
              )}
            >
              {isLoading && (
                <span className="inline-block h-3 w-3 animate-spin rounded-full border border-current border-t-transparent"></span>
              )}
              <span>{t}</span>
              {t === "Positions" && <span className="ml-1 text-2xs text-fgdim">({positions.length})</span>}
              {t === "Orders" && <span className="ml-1 text-2xs text-fgdim">({orders.length})</span>}
              {t === "Notices" && urgentCnt > 0 && <span className="ml-1 text-2xs text-warn">({urgentCnt})</span>}
            </button>
          );
        })}
      </div>
      <div className="flex-1 overflow-auto">
        <div className="relative h-full">
          {tab === "Positions" && <PositionsTable trades={positions} positionMode={positionMode} />}
          {tab === "Orders" && <OrdersTable trades={orders} />}
          {tab === "History" && <HistoryTable trades={history} />}
          {tab === "Transactions" && <TransactionsTable rows={txRows} />}
          {tab === "Notices" && <NoticesList notices={notices} />}
          
          {((tab === "Positions" && isLoadingPositions) ||
            (tab === "Orders" && isLoadingOrders) ||
            (tab === "History" && isLoadingHistory) ||
            (tab === "Transactions" && isLoadingTx) ||
            (tab === "Notices" && isLoadingNotices)) && (
            <div className="absolute inset-0 flex items-center justify-center bg-ink-900/50 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"></div>
                <span className="text-xs text-fgdim">Refreshing...</span>
              </div>
            </div>
          )}
        </div>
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

function PositionsTable({ trades, positionMode }: { trades: ApiTrade[]; positionMode: "HEDGING" | "NETTING" }) {
  const displayTrades = positionMode === "NETTING" ? getNettedTrades(trades) : trades;
  if (!displayTrades.length) return <div className="p-4 text-center text-xs text-fgdim">No open positions.</div>;
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["Ticket","Symbol","Side","Vol","Open","SL","TP","P/L","Opened"].map((h) => (
          <Th key={h} align={["Vol","Open","SL","TP","P/L"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {displayTrades.map((t) => {
          const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
          return (
            <tr key={t.id} className="hover:bg-ink-700/60">
              <Td>{t.id}</Td>
              <Td>{t.symbol}</Td>
              <Td><Badge tone={t.side === "BUY" ? "good" : "bad"}>{t.side}</Badge></Td>
              <Td align="right">{Number(t.volume).toFixed(2)}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right">{t.sl ? Number(t.sl).toFixed(5) : "—"}</Td>
              <Td align="right">{t.tp ? Number(t.tp).toFixed(5) : "—"}</Td>
              <Td align="right" className={Number(pnl) >= 0 ? "text-good" : "text-bad"}>
                {Number(pnl) >= 0 ? "+" : ""}{Number(pnl).toFixed(2)}
              </Td>
              <Td>{t.openedAt.replace("T", " ").slice(0, 16)}</Td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function getNettedTrades(trades: ApiTrade[]): ApiTrade[] {
  const netMap = new Map<string, ApiTrade>();
  for (const t of trades) {
    if (!netMap.has(t.symbol)) { netMap.set(t.symbol, { ...t }); continue; }
    const ex = netMap.get(t.symbol)!;
    const exVol = Number(ex.volume), myVol = Number(t.volume);
    const pnlSum = Number(ex.pnl ?? ex.profit ?? 0) + Number(t.pnl ?? t.profit ?? 0);
    if (ex.side === t.side) {
      (ex as { volume: number }).volume = exVol + myVol;
    } else {
      const net = exVol - myVol;
      if (net > 0) { (ex as { volume: number }).volume = net; }
      else if (net < 0) { ex.side = t.side; (ex as { volume: number }).volume = Math.abs(net); }
      else { netMap.delete(t.symbol); continue; }
    }
    (ex as { pnl: number }).pnl = pnlSum;
  }
  return Array.from(netMap.values());
}

function OrdersTable({ trades }: { trades: ApiTrade[] }) {
  if (!trades.length) return <div className="p-4 text-center text-xs text-fgdim">No pending orders.</div>;
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["Ticket","Symbol","Side","Price","Vol","SL","TP","Created"].map((h) => (
          <Th key={h} align={["Price","Vol","SL","TP"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {trades.map((t) => (
          <tr key={t.id} className="hover:bg-ink-700/60">
            <Td>{t.id}</Td>
            <Td>{t.symbol}</Td>
            <Td><Badge tone={t.side === "BUY" ? "good" : "bad"}>{t.side}</Badge></Td>
            <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
            <Td align="right">{Number(t.volume).toFixed(2)}</Td>
            <Td align="right">{t.sl ? Number(t.sl).toFixed(5) : "—"}</Td>
            <Td align="right">{t.tp ? Number(t.tp).toFixed(5) : "—"}</Td>
            <Td>{t.openedAt.replace("T", " ").slice(0, 16)}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HistoryTable({ trades }: { trades: ApiTrade[] }) {
  if (!trades.length) return <div className="p-4 text-center text-xs text-fgdim">No closed trades in last 100.</div>;
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["Ticket","Symbol","Side","Vol","Open","Close","P/L","Opened","Closed"].map((h) => (
          <Th key={h} align={["Vol","Open","Close","P/L"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {trades.map((t) => {
          const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
          return (
            <tr key={t.id} className="hover:bg-ink-700/60">
              <Td>{t.id}</Td>
              <Td>{t.symbol}</Td>
              <Td><Badge tone={t.side === "BUY" ? "good" : "bad"}>{t.side}</Badge></Td>
              <Td align="right">{Number(t.volume).toFixed(2)}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right">{t.closePrice ? Number(t.closePrice).toFixed(5) : "—"}</Td>
              <Td align="right" className={Number(pnl) >= 0 ? "text-good" : "text-bad"}>
                {Number(pnl) >= 0 ? "+" : ""}{Number(pnl).toFixed(2)}
              </Td>
              <Td>{t.openedAt.replace("T", " ").slice(0, 16)}</Td>
              <Td>{t.closedAt ? t.closedAt.replace("T", " ").slice(0, 16) : "—"}</Td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TransactionsTable({ rows }: { rows: TxRow[] }) {
  if (!rows.length) return <div className="p-4 text-center text-xs text-fgdim">No transactions.</div>;
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-ink-700">
        <tr>{["ID","Kind","Amount","Balance After","Time","Description"].map((h) => (
          <Th key={h} align={["Amount","Balance After"].includes(h) ? "right" : "left"}>{h}</Th>
        ))}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-ink-700/60">
            <Td className="text-fgdim">{r.id.slice(0, 8)}</Td>
            <Td>
              <Badge tone={r.kind === "DEPOSIT" ? "good" : r.kind === "WITHDRAWAL" ? "warn" : "info"}>
                {r.kind.replace(/_/g, " ")}
              </Badge>
            </Td>
            <Td align="right">{Number(r.amount).toLocaleString()}</Td>
            <Td align="right">{Number(r.balanceAfter).toLocaleString()}</Td>
            <Td>{new Date(r.createdAt).toLocaleString()}</Td>
            <Td className="text-fgdim">{r.description ?? "—"}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NoticesList({ notices }: { notices: ApiNotice[] }) {
  if (!notices.length) return <div className="p-4 text-center text-xs text-fgdim">No notices.</div>;
  return (
    <ul className="divide-y divide-line/40 text-xs">
      {notices.map((n) => (
        <li key={n.id} className="flex items-start gap-3 px-3 py-2">
          <Badge tone={n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info"}>{n.severity}</Badge>
          <div className="flex-1">
            <div className="font-semibold text-fg">{n.title}</div>
            <div className="text-fgdim">{n.body}</div>
          </div>
          <span className="text-2xs text-fgdim">{new Date(n.publishedAt).toLocaleDateString()}</span>
        </li>
      ))}
    </ul>
  );
}
