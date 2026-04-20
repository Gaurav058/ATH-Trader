"use client";
import { DataGrid } from "@/components/data/data-grid";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { ModifySLTPDialog } from "@/components/dialogs/modify-sltp-dialog";
import { OrderTicketDialog } from "@/components/dialogs/order-ticket-dialog";
import { PageHeader } from "@/components/shell/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { toAccount, toPosition } from "@/lib/adapters";
import { apiGet } from "@/lib/api-client";
import type { Account as ApiAccount, Trade as ApiTrade } from "@/lib/api-types";
import { useApi } from "@/lib/use-api";
import type { Account, Position } from "@/types";
import { HelpCircle } from "lucide-react";
import Link from "next/link";
import * as React from "react";

type FloatRow = {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  pnl: number;
  mark: number | null;
  marked: boolean;
};
type FloatPayload = { trades: FloatRow[]; totalPnl: number };
type NetPosition = Position & { count: number };
type TxRow = {
  id: string;
  accountId: string;
  kind: string;
  amount: number | string;
};

export default function Page() {
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [bump, setBump] = React.useState(0);
  const [closing, setClosing] = React.useState<Position | null>(null);
  const [modifying, setModifying] = React.useState<Position | null>(null);
  const [showTooltip, setShowTooltip] = React.useState(false);
  const { positionMode, account } = useShell();
  const acctQ = account ? `&accountId=${account}` : "";
  const { data } = useApi<ApiTrade[]>(
    `/api/trades?status=OPEN${acctQ}&_=${bump}`,
  );
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const accounts: Account[] = apiAccounts ? apiAccounts.map(toAccount) : [];
  const selectedAccount =
    accounts.find((item) => item.id === account) ?? accounts[0] ?? null;
  const { data: transactions } = useApi<TxRow[]>(
    selectedAccount
      ? `/api/transactions?accountId=${selectedAccount.id}&limit=200`
      : "/api/transactions?limit=0",
  );
  const basePositions: Position[] = data ? data.map(toPosition) : [];

  // Live floating P/L — poll every 3s, merge onto the position rows.
  const [floats, setFloats] = React.useState<Record<string, FloatRow>>({});
  const [livePnl, setLivePnl] = React.useState<number | null>(null);
  React.useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const fpQ = account ? `?accountId=${account}` : "";
        const res = await apiGet<FloatPayload>(
          `/api/trades/floating-pnl${fpQ}`,
        );
        if (!alive) return;
        const m: Record<string, FloatRow> = {};
        for (const r of res.trades) m[r.id] = r;
        setFloats(m);
        setLivePnl(res.totalPnl);
      } catch {
        /* offline — keep stale marks */
      }
    };
    tick();
    const t = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [bump, data, account]);

  const positions: Position[] = basePositions.map((p) => {
    const f = floats[p.id];
    if (!f || !f.marked) return p;
    return { ...p, pnl: f.pnl, currentPrice: f.mark ?? p.currentPrice };
  });

  // Aggregate positions by symbol if in NETTING mode
  const displayPositions: (Position | NetPosition)[] = React.useMemo(() => {
    if (positionMode === "HEDGING") return positions;

    const bySymbol: Record<string, Position[]> = {};
    for (const p of positions) {
      if (!bySymbol[p.symbol]) bySymbol[p.symbol] = [];
      bySymbol[p.symbol].push(p);
    }

    const netted: NetPosition[] = [];
    for (const symbol in bySymbol) {
      const grp = bySymbol[symbol];
      if (grp.length === 1) {
        netted.push({ ...grp[0], count: 1 });
        continue;
      }

      const buyVol = grp
        .filter((p) => p.side === "BUY")
        .reduce((a, p) => a + p.volume, 0);
      const sellVol = grp
        .filter((p) => p.side === "SELL")
        .reduce((a, p) => a + p.volume, 0);
      const netVol = Math.abs(buyVol - sellVol);
      const netSide: "BUY" | "SELL" = buyVol > sellVol ? "BUY" : "SELL";

      const avgPrice =
        grp.reduce((a, p) => a + p.openPrice * p.volume, 0) /
        grp.reduce((a, p) => a + p.volume, 0);
      const totalPnl = grp.reduce((a, p) => a + p.pnl, 0);
      const totalMargin = grp.reduce((a, p) => a + p.margin, 0);

      netted.push({
        id: `NET-${symbol}`,
        symbol,
        side: netSide,
        volume: netVol,
        openPrice: avgPrice,
        currentPrice: grp[0].currentPrice,
        sl: null,
        tp: null,
        pnl: totalPnl,
        margin: totalMargin,
        openTime: grp[grp.length - 1].openTime,
        count: grp.length,
      });
    }
    return netted;
  }, [positions, positionMode]);

  const totalPnl = livePnl ?? displayPositions.reduce((a, p) => a + p.pnl, 0);
  const totalMargin = displayPositions.reduce((a, p) => a + p.margin, 0);
  const accountCredit = (transactions ?? []).reduce(
    (sum, row) =>
      row.kind === "CREDIT_ADJUSTMENT" ? sum + Number(row.amount) : sum,
    0,
  );
  const usedMargin = selectedAccount
    ? Math.max(
        0,
        Number(selectedAccount.equity) - Number(selectedAccount.freeMargin),
      )
    : totalMargin;
  const currency = selectedAccount?.currency ?? "USD";
  const refresh = () => setBump((b) => b + 1);
  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading", "Open Positions"]}
        title="Open Positions"
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              Print
            </Button>
            <Button variant="brand" onClick={() => setTicketOpen(true)}>
              New Order
            </Button>
          </>
        }
      />
      <div className="flex items-center justify-between rounded border border-line bg-ink-800 p-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-fgdim">
            Position Mode:
          </span>
          <Badge tone={positionMode === "HEDGING" ? "brand" : "warn"}>
            {positionMode}
          </Badge>
          <button
            className="ml-1 text-fgdim hover:text-fg transition-colors relative"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            <HelpCircle className="h-4 w-4" />
            {showTooltip && (
              <div className="absolute left-0 top-6 z-10 w-48 rounded border border-line bg-ink-900 p-2 text-xs text-fg shadow-lg">
                <strong>
                  {positionMode === "HEDGING" ? "Hedging" : "Netting"}
                </strong>
                <p className="mt-1">
                  {positionMode === "HEDGING"
                    ? "Each position is shown individually. Multiple BUY and SELL positions on the same symbol are allowed simultaneously."
                    : "Positions on the same symbol are aggregated into a net position showing combined volume, average price, and total P&L."}
                </p>
              </div>
            )}
          </button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
        <Stat
          label="Balance"
          value={
            selectedAccount
              ? `${currency} ${Number(selectedAccount.balance).toLocaleString()}`
              : "—"
          }
        />
        <Stat
          label="Equity"
          value={
            selectedAccount
              ? `${currency} ${Number(selectedAccount.equity).toLocaleString()}`
              : "—"
          }
        />
        <Stat
          label="Margin"
          value={`${currency} ${usedMargin.toLocaleString()}`}
        />
        <Stat
          label="Free Margin"
          value={
            selectedAccount
              ? `${currency} ${Number(selectedAccount.freeMargin).toLocaleString()}`
              : "—"
          }
        />
        <Stat
          label="P/L"
          value={`${totalPnl >= 0 ? "+" : ""}${currency} ${totalPnl.toLocaleString()}`}
          tone={totalPnl >= 0 ? "good" : "bad"}
        />
        <Stat
          label="Margin %"
          value={
            selectedAccount?.marginLevel != null
              ? `${Number(selectedAccount.marginLevel).toFixed(2)}%`
              : "—"
          }
        />
        <Stat
          label="Credit"
          value={`${currency} ${accountCredit.toLocaleString()}`}
        />
        <Stat
          label={
            positionMode === "NETTING" ? "Net Positions" : "Open Positions"
          }
          value={displayPositions.length}
        />
      </div>
      <Card>
        <CardHeader
          title={
            positionMode === "NETTING"
              ? "Net Positions (Aggregated)"
              : "Positions"
          }
        />
        <CardBody className="p-0">
          <DataGrid
            rows={displayPositions}
            columns={[
              {
                key: "id",
                header: "ID",
                render: (r) => {
                  if ("count" in r && r.count > 1) {
                    return (
                      <span className="text-fgdim">
                        {r.id} ({r.count}×)
                      </span>
                    );
                  }
                  return (
                    <Link
                      href={`/positions/${r.id}`}
                      className="text-brand-400 hover:underline"
                    >
                      {r.id}
                    </Link>
                  );
                },
              },
              {
                key: "symbol",
                header: "Symbol",
                render: (r) => (
                  <Link
                    href={`/market/${encodeURIComponent(r.symbol)}`}
                    className="hover:underline"
                  >
                    {r.symbol}
                  </Link>
                ),
              },
              {
                key: "side",
                header: "Side",
                render: (r) => (
                  <Badge tone={r.side === "BUY" ? "good" : "bad"}>
                    {r.side}
                  </Badge>
                ),
              },
              {
                key: "volume",
                header: "Volume",
                align: "right",
                render: (r) => r.volume.toFixed(2),
              },
              { key: "openPrice", header: "Open", align: "right" },
              { key: "currentPrice", header: "Current", align: "right" },
              {
                key: "sl",
                header: "SL",
                align: "right",
                render: (r) => r.sl ?? "—",
              },
              {
                key: "tp",
                header: "TP",
                align: "right",
                render: (r) => r.tp ?? "—",
              },
              {
                key: "margin",
                header: "Margin",
                align: "right",
                render: (r) => `$${r.margin.toLocaleString()}`,
              },
              {
                key: "pnl",
                header: "P/L",
                align: "right",
                render: (r) => (
                  <span className={r.pnl >= 0 ? "text-good" : "text-bad"}>
                    {r.pnl >= 0 ? "+" : ""}
                    {r.pnl}
                  </span>
                ),
              },
              { key: "openTime", header: "Open Time" },
              {
                key: "actions",
                header: "",
                align: "right",
                render: (r) => {
                  if ("count" in r && r.count > 1) {
                    return (
                      <span className="text-2xs text-fgdim">(aggregated)</span>
                    );
                  }
                  return (
                    <div
                      className="flex justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
                        onClick={() => setModifying(r)}
                      >
                        SL/TP
                      </button>
                      <button
                        className="rounded border border-bad/40 bg-bad/10 px-2 py-0.5 text-2xs text-bad hover:bg-bad/20"
                        onClick={() => setClosing(r)}
                      >
                        Close
                      </button>
                    </div>
                  );
                },
              },
            ]}
          />
        </CardBody>
      </Card>
      <OrderTicketDialog
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        onFilled={refresh}
      />
      {closing && (
        <CloseTradeDialog
          open={!!closing}
          onClose={() => setClosing(null)}
          onClosed={refresh}
          tradeId={closing.id}
          symbol={closing.symbol}
          side={closing.side as "BUY" | "SELL"}
          volume={closing.volume}
          currentPrice={closing.currentPrice}
        />
      )}
      {modifying && (
        <ModifySLTPDialog
          open={!!modifying}
          onClose={() => setModifying(null)}
          onSaved={refresh}
          tradeId={modifying.id}
          symbol={modifying.symbol}
          currentSl={typeof modifying.sl === "number" ? modifying.sl : null}
          currentTp={typeof modifying.tp === "number" ? modifying.tp : null}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "neutral" | "good" | "bad";
}) {
  const t = { neutral: "text-fg", good: "text-good", bad: "text-bad" } as const;
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">
        {label}
      </div>
      <div className={`mono-tab mt-1 text-lg font-semibold ${t[tone]}`}>
        {value}
      </div>
    </div>
  );
}
