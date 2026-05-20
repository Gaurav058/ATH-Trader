"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataGrid } from "@/components/data/data-grid";
import { useApi } from "@/lib/use-api";
import { toClosedTrade } from "@/lib/adapters";
import type { Trade as ApiTrade } from "@/lib/api-types";
import { useShell } from "@/components/shell/shell-context";

export default function Page() {
  const { account } = useShell();
  const acctQ = account ? `&accountId=${account}` : "";
  const { data, loading, error } = useApi<ApiTrade[]>(`/api/trades?status=CLOSED${acctQ}`);
  const trades = data ? data.map(toClosedTrade) : [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trading", "History"]} title="Trade History" />
      <Card>
        <CardBody>
          {loading && <div className="p-3 text-xs text-fgdim">Loading…</div>}
          {error && <div className="p-3 text-xs text-bad">API error: {error.message}</div>}
          {!loading && !error && trades.length === 0 && (
            <div className="p-3 text-xs text-fgdim">No closed trades yet.</div>
          )}
          {trades.length > 0 && (
            <DataGrid
              rows={trades}
              columns={[
                { key: "id", header: "Trade", render: (t) => <span className="mono-tab">{t.id}</span> },
                { key: "symbol", header: "Symbol", render: (t) => <span className="font-medium">{t.symbol}</span> },
                { key: "side", header: "Side", render: (t) => <Badge tone={t.side === "BUY" ? "good" : "bad"}>{t.side}</Badge> },
                { key: "vol", header: "Vol", align: "right", render: (t) => <span className="mono-tab">{t.volume}</span> },
                { key: "open", header: "Open", align: "right", render: (t) => <span className="mono-tab">{t.openPrice}</span> },
                { key: "close", header: "Close", align: "right", render: (t) => <span className="mono-tab">{t.closePrice}</span> },
                // G11 (Phase 2D) — Gross is entry-vs-exit math; Swap is the
                // overnight financing carry; P/L is the net the trader saw
                // posted to the ledger. Gross − Swap = P/L.
                { key: "gross", header: "Gross", align: "right", render: (t) => <span className={`mono-tab ${t.grossPnl >= 0 ? "text-good" : "text-bad"}`}>{t.grossPnl.toFixed(2)}</span> },
                { key: "swap", header: "Swap", align: "right", render: (t) => <span className={`mono-tab ${t.swap === 0 ? "text-fgdim" : t.swap < 0 ? "text-bad" : "text-good"}`}>{t.swap.toFixed(2)}</span> },
                { key: "pnl", header: "Net P/L", align: "right", render: (t) => <span className={`mono-tab ${t.pnl >= 0 ? "text-good" : "text-bad"}`}>{t.pnl.toFixed(2)}</span> },
                { key: "closeTime", header: "Closed", render: (t) => <span className="mono-tab text-2xs text-fgdim">{t.closeTime}</span> },
              ]}
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
