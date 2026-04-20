"use client";
import * as React from "react";
import { useShell } from "@/components/shell/shell-context";
import { useApiWithRefetch } from "@/lib/use-api-with-refetch";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { ModifySLTPDialog } from "@/components/dialogs/modify-sltp-dialog";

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

  // Dialog state for position row actions
  const [closingTrade, setClosingTrade] = React.useState<ApiTrade | null>(null);
  const [modifyingTrade, setModifyingTrade] = React.useState<ApiTrade | null>(null);

  const onTradeAction = () => {
    setClosingTrade(null);
    setModifyingTrade(null);
    window.dispatchEvent(new CustomEvent("trades-created"));
  };

  // Live data from API with external refetch capability — scoped to selected account
  const acctQ = account ? `&accountId=${account}` : "";
  const posCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=OPEN${acctQ}`, { refreshKey: "trades-created" });
  const ordCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=PENDING${acctQ}`, { refreshKey: "trades-created" });
  const histCtx = useApiWithRefetch<ApiTrade[]>(`/api/trades?status=CLOSED&limit=100${acctQ}`, { refreshKey: "trades-created" });
  const txCtx = useApiWithRefetch<TxRow[]>(`/api/transactions?limit=100${acctQ}`, { refreshKey: "tx-created", pollMs: 30_000 });
  const notCtx = useApiWithRefetch<ApiNotice[]>("/api/notices", { refreshKey: "notices-updated", pollMs: 60_000 });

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
  // urgentCnt reserved for future badge display
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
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
      </div>
      <div className="flex-1 overflow-auto">
        <div className="relative h-full">
          {tab === "Positions" && <PositionsTable trades={positions} positionMode={positionMode} onClose={setClosingTrade} onModify={setModifyingTrade} />}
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

      {/* Position action dialogs */}
      {closingTrade && (
        <CloseTradeDialog
          open
          onClose={() => setClosingTrade(null)}
          onClosed={onTradeAction}
          tradeId={closingTrade.id}
          symbol={closingTrade.symbol}
          side={closingTrade.side as "BUY" | "SELL"}
          volume={Number(closingTrade.volume)}
          currentPrice={Number(closingTrade.closePrice ?? closingTrade.openPrice)}
        />
      )}
      {modifyingTrade && (
        <ModifySLTPDialog
          open
          onClose={() => setModifyingTrade(null)}
          onSaved={onTradeAction}
          tradeId={modifyingTrade.id}
          symbol={modifyingTrade.symbol}
          currentSl={modifyingTrade.sl != null ? Number(modifyingTrade.sl) : null}
          currentTp={modifyingTrade.tp != null ? Number(modifyingTrade.tp) : null}
        />
      )}
    </div>
  );
}

function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <th style={{
      whiteSpace: "nowrap", padding: "4px 8px", fontSize: 9,
      fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase",
      color: "var(--fg-3)", borderBottom: "1px solid var(--line)",
      textAlign: align, fontFamily: "'Geist', sans-serif",
      position: "sticky", top: 0, zIndex: 1, background: "var(--bg-2)",
    }}>
      {children}
    </th>
  );
}
function Td({ children, align = "left", className }: { children: React.ReactNode; align?: "left" | "right" | "center"; className?: string }) {
  return (
    <td className={className ?? undefined} style={{
      whiteSpace: "nowrap", padding: "0 8px", height: "var(--row-h)",
      borderBottom: "1px solid var(--line)",
      textAlign: align, verticalAlign: "middle", color: "var(--fg-1)",
      fontSize: 11, fontFamily: "'Geist Mono', monospace", fontVariantNumeric: "tabular-nums",
      transition: "background 0.1s",
    }}>
      {children}
    </td>
  );
}

function PositionsTable({ trades, positionMode, onClose, onModify }: { trades: ApiTrade[]; positionMode: "HEDGING" | "NETTING"; onClose: (t: ApiTrade) => void; onModify: (t: ApiTrade) => void }) {
  const displayTrades = positionMode === "NETTING" ? getNettedTrades(trades) : trades;
  const [selected, setSelected] = React.useState<string | null>(null);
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
          <Th align="center">Actions</Th>
        </tr>
      </thead>
      <tbody>
        {displayTrades.map((t) => {
          const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
          const isSelected = selected === t.id;
          return (
            <tr
              key={t.id}
              onClick={() => setSelected(t.id)}
              onDoubleClick={() => onModify(t)}
              style={{
                cursor: "pointer",
                background: isSelected ? "var(--accent-dim)" : undefined,
              }}
            >
              <Td align="left" className="text-fgdim">{t.id}</Td>
              <Td align="left">
                <span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 600 }}>{t.symbol}</span>
              </Td>
              <Td align="left">
                <span style={{
                  padding: "2px 8px", borderRadius: 4, fontSize: 10,
                  fontFamily: "'Geist', sans-serif", fontWeight: 600, letterSpacing: "0.06em",
                  background: t.side === "BUY" ? "var(--buy-dim)" : "var(--sell-dim)",
                  color: t.side === "BUY" ? "var(--buy)" : "var(--sell)",
                }}>{t.side}</span>
              </Td>
              <Td align="right">{Number(t.volume).toFixed(2)}</Td>
              <Td align="right">{Number(t.openPrice).toFixed(5)}</Td>
              <Td align="right" className="text-fgdim">{t.sl ? Number(t.sl).toFixed(5) : "—"}</Td>
              <Td align="right" className="text-fgdim">{t.tp ? Number(t.tp).toFixed(5) : "—"}</Td>
              <Td align="right">{t.closePrice ? Number(t.closePrice).toFixed(5) : "—"}</Td>
              <Td align="right" className="text-fgdim">—</Td>
              <Td align="right">
                <span style={{ fontWeight: 600, color: Number(pnl) >= 0 ? "var(--buy)" : "var(--sell)" }}>
                  {Number(pnl) >= 0 ? "+" : "−"}${Math.abs(Number(pnl)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </Td>
              <Td align="center">
                <span style={{ display: "inline-flex", gap: 4 }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); onModify(t); }}
                    title="Modify SL/TP"
                    style={{ padding: "1px 6px", borderRadius: 3, fontSize: 9, fontWeight: 600, border: "1px solid var(--line)", color: "var(--fg-2)", background: "var(--bg-2)", cursor: "pointer" }}
                  >
                    SL/TP
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); onClose(t); }}
                    title="Close position"
                    style={{ padding: "1px 6px", borderRadius: 3, fontSize: 9, fontWeight: 600, border: "1px solid var(--sell-dim)", color: "var(--sell)", background: "transparent", cursor: "pointer" }}
                  >
                    Close
                  </button>
                </span>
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
            <Td><span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 600 }}>{t.symbol}</span></Td>
            <Td>
              <span style={{
                padding: "2px 8px", borderRadius: 4, fontSize: 10,
                fontFamily: "'Geist', sans-serif", fontWeight: 600, letterSpacing: "0.06em",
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
              <Td><span style={{ fontFamily: "'Geist', sans-serif", fontWeight: 600 }}>{t.symbol}</span></Td>
              <Td>
                <span style={{
                  padding: "2px 8px", borderRadius: 4, fontSize: 10,
                  fontFamily: "'Geist', sans-serif", fontWeight: 600, letterSpacing: "0.06em",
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
                  fontFamily: "'Geist', sans-serif", fontWeight: 600, letterSpacing: "0.06em",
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
          <li key={n.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "6px 10px", borderBottom: "1px solid var(--line)" }}>
            <span style={{
              padding: "2px 8px", borderRadius: 4, fontSize: 10,
              fontFamily: "'Geist', sans-serif", fontWeight: 600, letterSpacing: "0.06em",
              background: sc.bg, color: sc.fg, flexShrink: 0,
            }}>{n.severity}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "'Geist', sans-serif", fontWeight: 600, fontSize: 11, color: "var(--fg-0)", lineHeight: 1.3 }}>{n.title}</div>
              <div style={{ fontSize: 10.5, color: "var(--fg-2)", lineHeight: 1.3, marginTop: 1 }}>{n.body}</div>
            </div>
            <span style={{ fontSize: 9.5, color: "var(--fg-3)", flexShrink: 0 }}>{new Date(n.publishedAt).toLocaleDateString()}</span>
          </li>
        );
      })}
    </ul>
  );
}
