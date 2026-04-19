"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataGrid } from "@/components/data/data-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/use-api";
import { toTrade } from "@/lib/adapters";
import type { Trade as ApiTrade } from "@/lib/api-types";
import type { Trade } from "@/types";
import * as React from "react";
import { Download } from "lucide-react";
import { trades as mockTrades } from "@/lib/mock-data";

export default function TradeHistoryPage() {
  const [filterAccount, setFilterAccount] = React.useState("");
  const [filterSymbol, setFilterSymbol] = React.useState("");
  const [filterFromDate, setFilterFromDate] = React.useState("");
  const [filterToDate, setFilterToDate] = React.useState("");
  const [activeFilters, setActiveFilters] = React.useState<{ account: string; symbol: string; fromDate: string; toDate: string }>({ account: "", symbol: "", fromDate: "", toDate: "" });
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); } }, [toast]);

  const { data, loading, error } = useApi<(ApiTrade & { account?: { client?: { name: string } | null } | null })[]>(
    "/api/trades?status=CLOSED",
  );
  const allTrades: Trade[] = (data ?? []).length > 0 ? (data ?? []).map(toTrade) : mockTrades.filter(t => t.status === "CLOSED");
  const trades = allTrades.filter((t) => {
    if (activeFilters.account && !t.account?.toLowerCase().includes(activeFilters.account.toLowerCase())) return false;
    if (activeFilters.symbol && !t.symbol.toLowerCase().includes(activeFilters.symbol.toLowerCase())) return false;
    return true;
  });

  const exportCSV = () => {
    const headers = ["Ticket", "Symbol", "Type", "Volume", "Open Price", "Close Price", "P&L", "Open Time", "Close Time"];
    const rows = trades.map((t) => [
      t.id,
      t.symbol,
      t.side,
      t.volume.toFixed(2),
      t.openPrice.toString(),
      t.currentPrice.toString(),
      t.pnl.toFixed(2),
      t.openTime,
      t.openTime,
    ]);
    const csvContent = [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `closed-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    setToast("Export complete");
  };

  return (
    <div className="space-y-3">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader crumbs={["Trades", "History"]} title="Trade History"
        actions={
          <Button variant="outline" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
        }
      />
      <Card>
        <CardHeader
          title="Filters"
          right={
            <div className="flex items-center gap-2">
              <Input placeholder="Account…" className="w-36" value={filterAccount} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterAccount(e.target.value)} />
              <Input placeholder="Symbol…" className="w-28" value={filterSymbol} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterSymbol(e.target.value)} />
              <Input placeholder="From Date" className="w-36" type="date" value={filterFromDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterFromDate(e.target.value)} />
              <Input placeholder="To Date" className="w-36" type="date" value={filterToDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterToDate(e.target.value)} />
              <Button size="sm" onClick={() => setActiveFilters({ account: filterAccount, symbol: filterSymbol, fromDate: filterFromDate, toDate: filterToDate })}>Apply</Button>
              <Button size="sm" variant="outline" onClick={() => { setFilterAccount(""); setFilterSymbol(""); setFilterFromDate(""); setFilterToDate(""); setActiveFilters({ account: "", symbol: "", fromDate: "", toDate: "" }); }}>Clear Filters</Button>
            </div>
          }
        />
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
                { key: "close", header: "Close", align: "right", render: (t) => <span className="mono-tab">{t.currentPrice}</span> },
                { key: "pnl", header: "P/L", align: "right", render: (t) => <span className={`mono-tab ${t.pnl >= 0 ? "text-good" : "text-bad"}`}>{t.pnl.toFixed(2)}</span> },
                { key: "time", header: "Opened", render: (t) => <span className="mono-tab text-2xs text-fgdim">{t.openTime}</span> },
              ]}
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
