"use client";
import * as React from "react";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { Modal } from "@/components/ui/modal";
import { useShell } from "@/components/shell/shell-context";
import { useApiWithRefetch } from "@/lib/use-api-with-refetch";
import { useApi } from "@/lib/use-api";
import { PenLine, Scissors, XCircle } from "lucide-react";

type Tab = "Positions" | "Orders" | "History" | "Transactions" | "Notices";

type ApiTrade = {
  id: string; accountId: string; symbol: string; side: "BUY" | "SELL";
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
  const [selectedTradeId, setSelectedTradeId] = React.useState<string | null>(null);
  const [actionTrade, setActionTrade] = React.useState<ApiTrade | null>(null);
  const [closeTrade, setCloseTrade] = React.useState<{
    trade: ApiTrade;
    initialCloseVolume?: number;
    initialAction?: "modify" | "close" | "partial";
    marketPrice?: number;
    floatingPnl?: number | null;
  } | null>(null);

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
  const { data: markRows } = useApi<Array<{ symbol: string; bid: number; ask: number }>>(
    actionTrade ? `/api/quotes?symbols=${encodeURIComponent(actionTrade.symbol)}` : null,
  );
  const markRow = actionTrade ? (markRows ?? []).find((row) => row.symbol === actionTrade.symbol) ?? null : null;
  const markPrice = actionTrade
    ? actionTrade.side === "BUY"
      ? markRow?.bid ?? Number(actionTrade.openPrice)
      : markRow?.ask ?? Number(actionTrade.openPrice)
    : null;
  const livePnl = actionTrade && markPrice != null
    ? (actionTrade.side === "BUY"
      ? (markPrice - Number(actionTrade.openPrice)) * Number(actionTrade.volume) * 100000
      : (Number(actionTrade.openPrice) - markPrice) * Number(actionTrade.volume) * 100000)
    : null;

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
      if (positions.length === 1) {
        const trade = positions[0];
        setSelectedTradeId(trade.id);
        if (action === "modify" || action === "sltp") {
          setCloseTrade({ trade, initialAction: "modify" });
          return;
        }
        if (action === "close") {
          setCloseTrade({ trade, initialAction: "close" });
          return;
        }
        if (action === "partial") {
          setCloseTrade({ trade, initialAction: "partial", initialCloseVolume: Math.max(0.01, Number((trade.volume / 2).toFixed(2))) });
          return;
        }
      }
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
  }, [positions]);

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

  const refreshTrades = React.useCallback(() => {
    window.dispatchEvent(new CustomEvent("trades-created"));
  }, []);

  const openTradeActions = React.useCallback((trade: ApiTrade) => {
    setSelectedTradeId(trade.id);
    setActionTrade(trade);
  }, []);

  if (collapsed) {
    return (
      <div className="flex h-full items-center justify-between px-3" style={{ borderTop: "1px solid var(--line)", background: "var(--bg-1)", fontSize: 11 }}>
        <span style={{ color: "var(--fg-3)" }}>Bottom panel collapsed</span>
        <button
          onClick={() => setCollapsed(false)}
          style={{ borderRadius: 4, border: "1px solid var(--line)", padding: "2px 8px", color: "var(--fg-2)", fontSize: 10, cursor: "default" }}
        >
          Expand
        </button>
      </div>
    );
  }

  const tabs: { label: Tab; count: number }[] = [
    { label: "Positions", count: positions.length },
    { label: "Orders", count: orders.length },
    { label: "History", count: history.length },
    { label: "Transactions", count: txRows.length },
    { label: "Notices", count: notices.length },
  ];

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-1)" }}>
      {hint && (
        <div style={{ borderBottom: "1px solid var(--line)", background: "oklch(0.72 0.17 45 / .08)", padding: "3px 10px", fontSize: 10, color: "var(--accent)" }}>
          {hint}
        </div>
      )}
      {/* Blotter tab bar */}
      <div className="blot-tabs" style={{ height: 30 }}>
        {tabs.map(({ label: t, count }) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`btab ${tab === t ? "active" : ""}`}
          >
            {t}
            <span className="n">{count}</span>
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <div style={{ display: "flex", gap: 2, alignItems: "center", padding: "0 4px" }}>
          <span className="t-chip">Filter</span>
          <span className="t-chip">Group: Symbol</span>
          <span className="t-chip">Export</span>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <div className="relative h-full">
          {tab === "Positions" && (
            <PositionsTable
              trades={positions}
              positionMode={positionMode}
              selectedTradeId={selectedTradeId}
              onSelectTrade={(trade) => setSelectedTradeId(trade.id)}
              onOpenTradeActions={openTradeActions}
            />
          )}
          {tab === "Orders" && <OrdersTable trades={orders} />}
          {tab === "History" && <HistoryTable trades={history} />}
          {tab === "Transactions" && <TransactionsTable rows={txRows} />}
          {tab === "Notices" && <NoticesList notices={notices} />}
          
          {((tab === "Positions" && isLoadingPositions) ||
            (tab === "Orders" && isLoadingOrders) ||
            (tab === "History" && isLoadingHistory) ||
            (tab === "Transactions" && isLoadingTx) ||
            (tab === "Notices" && isLoadingNotices)) && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ background: "oklch(0.08 0.01 250 / .5)", backdropFilter: "blur(4px)" }}>
              <div className="flex flex-col items-center gap-2">
                <div className="h-8 w-8 animate-spin rounded-full" style={{ border: "2px solid var(--accent)", borderTopColor: "transparent" }} />
                <span style={{ fontSize: 11, color: "var(--fg-3)" }}>Refreshing...</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {actionTrade && (
        <Modal open={!!actionTrade} onClose={() => setActionTrade(null)} title={`Position Actions · ${actionTrade.symbol}`} width={420}>
          <div className="space-y-3 text-xs">
            <div className="rounded border border-line bg-ink-700 px-3 py-2.5 text-fgdim">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-fg">{actionTrade.symbol} · {actionTrade.side}</span>
                <span className="mono-tab">{Number(actionTrade.volume).toFixed(2)} lots</span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-2xs">
                <span>Open {Number(actionTrade.openPrice).toFixed(5)}</span>
                <span>Mark {markPrice != null ? Number(markPrice).toFixed(5) : "—"}</span>
                <span>SL {actionTrade.sl != null ? Number(actionTrade.sl).toFixed(5) : "—"}</span>
                <span>TP {actionTrade.tp != null ? Number(actionTrade.tp).toFixed(5) : "—"}</span>
              </div>
              <div className="mt-2 rounded border border-line bg-ink-900 px-2 py-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="uppercase tracking-wide text-fgdim">Live P/L</span>
                  <span className="mono-tab font-semibold" style={{ color: (livePnl ?? 0) >= 0 ? "var(--buy)" : "var(--sell)" }}>
                    {livePnl == null ? "—" : `${livePnl >= 0 ? "+" : ""}${livePnl.toFixed(2)}`}
                  </span>
                </div>
              </div>
            </div>
            <div className="grid gap-2">
              <button
                onClick={() => {
                  setCloseTrade({
                    trade: actionTrade,
                    initialAction: "modify",
                    marketPrice: markPrice ?? Number(actionTrade.openPrice),
                    floatingPnl: livePnl,
                  });
                  setActionTrade(null);
                }}
                className="blotter-action-button flex items-center gap-2 rounded px-3 py-2 text-left"
              >
                <PenLine className="h-3.5 w-3.5" />
                Modify TP / SL
              </button>
              <button
                onClick={() => {
                  setCloseTrade({
                    trade: actionTrade,
                    initialAction: "partial",
                    initialCloseVolume: Math.max(0.01, Number((actionTrade.volume / 2).toFixed(2))),
                    marketPrice: markPrice ?? Number(actionTrade.openPrice),
                    floatingPnl: livePnl,
                  });
                  setActionTrade(null);
                }}
                className="blotter-action-button flex items-center gap-2 rounded px-3 py-2 text-left"
              >
                <Scissors className="h-3.5 w-3.5" />
                Partial Close
              </button>
              <button
                onClick={() => {
                  setCloseTrade({
                    trade: actionTrade,
                    initialAction: "close",
                    marketPrice: markPrice ?? Number(actionTrade.openPrice),
                    floatingPnl: livePnl,
                  });
                  setActionTrade(null);
                }}
                className="flex items-center gap-2 rounded border border-bad/40 bg-bad/10 px-3 py-2 text-left text-bad hover:bg-bad/20"
              >
                <XCircle className="h-3.5 w-3.5" />
                Close Position
              </button>
            </div>
          </div>
        </Modal>
      )}

      {closeTrade && (
        <CloseTradeDialog
          open={!!closeTrade}
          onClose={() => setCloseTrade(null)}
          onClosed={refreshTrades}
          tradeId={closeTrade.trade.id}
          symbol={closeTrade.trade.symbol}
          side={closeTrade.trade.side}
          volume={Number(closeTrade.trade.volume)}
          openPrice={Number(closeTrade.trade.openPrice)}
          currentPrice={Number(closeTrade.marketPrice ?? closeTrade.trade.closePrice ?? closeTrade.trade.openPrice)}
          floatingPnl={closeTrade.floatingPnl ?? closeTrade.trade.pnl ?? closeTrade.trade.profit ?? null}
          currentTp={closeTrade.trade.tp ?? null}
          currentSl={closeTrade.trade.sl ?? null}
          initialAction={closeTrade.initialAction}
          initialCloseVolume={closeTrade.initialCloseVolume}
        />
      )}
    </div>
  );
}

function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <th style={{
      whiteSpace: "nowrap", padding: "5px 8px", fontSize: 10.5,
      fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase",
      color: "var(--fg-3)", borderBottom: "1px solid var(--line)",
      textAlign: align, fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
      position: "sticky", top: 0, zIndex: 1, background: "var(--bg-1)",
    }}>
      {children}
    </th>
  );
}
function Td({ children, align = "left", className }: { children: React.ReactNode; align?: "left" | "right" | "center"; className?: string }) {
  return (
    <td className={className ?? undefined} style={{
      whiteSpace: "nowrap", padding: "0 8px", height: "var(--row-h)",
      borderBottom: "1px solid oklch(0.25 0.005 250 / .25)",
      textAlign: align, verticalAlign: "middle", color: "var(--fg-0)",
      fontSize: 12, fontFamily: "var(--font-geist-mono), monospace", fontVariantNumeric: "tabular-nums",
    }}>
      {children}
    </td>
  );
}

function PositionsTable({
  trades,
  positionMode,
  selectedTradeId,
  onSelectTrade,
  onOpenTradeActions,
}: {
  trades: ApiTrade[];
  positionMode: "HEDGING" | "NETTING";
  selectedTradeId: string | null;
  onSelectTrade: (trade: ApiTrade) => void;
  onOpenTradeActions: (trade: ApiTrade) => void;
}) {
  const displayTrades = positionMode === "NETTING" ? getNettedTrades(trades) : trades;
  if (!displayTrades.length) return <div style={{ padding: 16, textAlign: "center", fontSize: 11, color: "var(--fg-3)" }}>No open positions.</div>;
  return (
    <table className="tbl" style={{ width: "100%" }}>
      <thead>
        <tr>
          <Th align="left">Ticket</Th>
          <Th align="left">Symbol</Th>
          <Th align="left">Side</Th>
          <Th align="right">Volume</Th>
          <Th align="right">Open</Th>
          <Th align="right">S/L</Th>
          <Th align="right">T/P</Th>
          <Th align="right">Price</Th>
          <Th align="right">Swap</Th>
          <Th align="right">P&L</Th>
          <Th align="right">Manage</Th>
        </tr>
      </thead>
      <tbody>
        {displayTrades.map((t) => {
          const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
          return (
            <tr
              key={t.id}
              className={selectedTradeId === t.id ? "blotter-row-selected" : undefined}
              onClick={() => onSelectTrade(t)}
              onDoubleClick={() => onOpenTradeActions(t)}
            >
              <Td align="left" className="text-fgdim">{t.id}</Td>
              <Td align="left">
                <span style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600 }}>{t.symbol}</span>
              </Td>
              <Td align="left">
                <span style={{
                  padding: "2px 8px", borderRadius: 4, fontSize: 10,
                  fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, letterSpacing: "0.06em",
                  background: t.side === "BUY" ? "var(--buy-dim)" : "var(--sell-dim)",
                  color: t.side === "BUY" ? "var(--buy)" : "var(--sell)",
                }}>{t.side}</span>
              </Td>
              <Td align="right">{Number(t.volume).toFixed(2)}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right" className="text-fgdim">{t.sl ? Number(t.sl).toFixed(5) : "—"}</Td>
              <Td align="right" className="text-fgdim">{t.tp ? Number(t.tp).toFixed(5) : "—"}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right" className="text-fgdim">0.00</Td>
              <Td align="right">
                <span style={{ fontWeight: 600, color: Number(pnl) >= 0 ? "var(--buy)" : "var(--sell)" }}>
                  {Number(pnl) >= 0 ? "+" : "−"}${Math.abs(Number(pnl)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </Td>
              <Td align="right">
                <button className="blotter-action-button rounded px-2 py-0.5 text-[11px]" onClick={(event) => { event.stopPropagation(); onOpenTradeActions(t); }}>
                  Manage
                </button>
              </Td>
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
  if (!trades.length) return <div style={{ padding: 16, textAlign: "center", fontSize: 11, color: "var(--fg-3)" }}>No pending orders.</div>;
  return (
    <table className="tbl" style={{ width: "100%" }}>
      <thead>
        <tr>
          <Th align="left">Ticket</Th>
          <Th align="left">Symbol</Th>
          <Th align="left">Side</Th>
          <Th align="right">Price</Th>
          <Th align="right">Vol</Th>
          <Th align="right">S/L</Th>
          <Th align="right">T/P</Th>
          <Th align="left">Created</Th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t) => (
          <tr key={t.id}>
            <Td className="text-fgdim">{t.id}</Td>
            <Td><span style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600 }}>{t.symbol}</span></Td>
            <Td>
              <span style={{
                padding: "2px 8px", borderRadius: 4, fontSize: 10,
                fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, letterSpacing: "0.06em",
                background: t.side === "BUY" ? "var(--buy-dim)" : "var(--sell-dim)",
                color: t.side === "BUY" ? "var(--buy)" : "var(--sell)",
              }}>{t.side}</span>
            </Td>
            <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
            <Td align="right">{Number(t.volume).toFixed(2)}</Td>
            <Td align="right" className="text-fgdim">{t.sl ? Number(t.sl).toFixed(5) : "—"}</Td>
            <Td align="right" className="text-fgdim">{t.tp ? Number(t.tp).toFixed(5) : "—"}</Td>
            <Td>{t.openedAt.replace("T", " ").slice(0, 16)}</Td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HistoryTable({ trades }: { trades: ApiTrade[] }) {
  if (!trades.length) return <div style={{ padding: 16, textAlign: "center", fontSize: 11, color: "var(--fg-3)" }}>No closed trades in last 100.</div>;
  return (
    <table className="tbl" style={{ width: "100%" }}>
      <thead>
        <tr>
          <Th align="left">Ticket</Th>
          <Th align="left">Symbol</Th>
          <Th align="left">Side</Th>
          <Th align="right">Vol</Th>
          <Th align="right">Open</Th>
          <Th align="right">Close</Th>
          <Th align="right">P&L</Th>
          <Th align="left">Opened</Th>
          <Th align="left">Closed</Th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t) => {
          const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
          return (
            <tr key={t.id}>
              <Td className="text-fgdim">{t.id}</Td>
              <Td><span style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600 }}>{t.symbol}</span></Td>
              <Td>
                <span style={{
                  padding: "2px 8px", borderRadius: 4, fontSize: 10,
                  fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, letterSpacing: "0.06em",
                  background: t.side === "BUY" ? "var(--buy-dim)" : "var(--sell-dim)",
                  color: t.side === "BUY" ? "var(--buy)" : "var(--sell)",
                }}>{t.side}</span>
              </Td>
              <Td align="right">{Number(t.volume).toFixed(2)}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right">{t.closePrice ? Number(t.closePrice).toFixed(5) : "—"}</Td>
              <Td align="right">
                <span style={{ fontWeight: 600, color: Number(pnl) >= 0 ? "var(--buy)" : "var(--sell)" }}>
                  {Number(pnl) >= 0 ? "+" : "−"}${Math.abs(Number(pnl)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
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
  if (!rows.length) return <div style={{ padding: 16, textAlign: "center", fontSize: 11, color: "var(--fg-3)" }}>No transactions.</div>;
  const kindColor = (k: string) => {
    if (k === "DEPOSIT") return { bg: "var(--buy-dim)", fg: "var(--buy)" };
    if (k === "WITHDRAWAL") return { bg: "var(--sell-dim)", fg: "var(--sell)" };
    return { bg: "var(--accent-dim)", fg: "var(--accent)" };
  };
  return (
    <table className="tbl" style={{ width: "100%" }}>
      <thead>
        <tr>
          <Th align="left">ID</Th>
          <Th align="left">Kind</Th>
          <Th align="right">Amount</Th>
          <Th align="right">Balance After</Th>
          <Th align="left">Time</Th>
          <Th align="left">Description</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const kc = kindColor(r.kind);
          return (
            <tr key={r.id}>
              <Td className="text-fgdim">{r.id.slice(0, 8)}</Td>
              <Td>
                <span style={{
                  padding: "2px 8px", borderRadius: 4, fontSize: 10,
                  fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, letterSpacing: "0.06em",
                  background: kc.bg, color: kc.fg,
                }}>{r.kind.replace(/_/g, " ")}</span>
              </Td>
              <Td align="right">{Number(r.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Td>
              <Td align="right">{Number(r.balanceAfter).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Td>
              <Td>{new Date(r.createdAt).toLocaleString()}</Td>
              <Td className="text-fgdim">{r.description ?? "—"}</Td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function NoticesList({ notices }: { notices: ApiNotice[] }) {
  if (!notices.length) return <div style={{ padding: 16, textAlign: "center", fontSize: 11, color: "var(--fg-3)" }}>No notices.</div>;
  const sevColor = (s: string) => {
    if (s === "CRIT") return { bg: "var(--sell-dim)", fg: "var(--sell)" };
    if (s === "WARN") return { bg: "var(--accent-dim)", fg: "var(--accent)" };
    return { bg: "var(--bg-3)", fg: "var(--fg-2)" };
  };
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {notices.map((n) => {
        const sc = sevColor(n.severity);
        return (
          <li key={n.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "6px 10px", borderBottom: "1px solid oklch(0.25 0.005 250 / .25)" }}>
            <span style={{
              padding: "2px 8px", borderRadius: 4, fontSize: 10,
              fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, letterSpacing: "0.06em",
              background: sc.bg, color: sc.fg, flexShrink: 0,
            }}>{n.severity}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif", fontWeight: 600, fontSize: 11.5, color: "var(--fg-0)", lineHeight: 1.3 }}>{n.title}</div>
              <div style={{ fontSize: 10.5, color: "var(--fg-2)", lineHeight: 1.3, marginTop: 1 }}>{n.body}</div>
            </div>
            <span style={{ fontSize: 9.5, color: "var(--fg-3)", flexShrink: 0 }}>{new Date(n.publishedAt).toLocaleDateString()}</span>
          </li>
        );
      })}
    </ul>
  );
}
