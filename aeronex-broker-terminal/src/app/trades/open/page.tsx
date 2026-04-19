"use client";
import { PageHeader } from "@/components/shell/page-header";
import { DataGrid } from "@/components/data/data-grid";
import { trades as mockTrades } from "@/lib/mock-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import { toTrade } from "@/lib/adapters";
import type { Trade as ApiTrade } from "@/lib/api-types";
import type { Trade } from "@/types";
import * as React from "react";
import Link from "next/link";
import { OrderTicketDialog } from "@/components/dialogs/order-ticket-dialog";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { ModifySLTPDialog } from "@/components/dialogs/modify-sltp-dialog";
import { BulkCloseDialog } from "@/components/dialogs/bulk-close-dialog";
import { Download } from "lucide-react";

export default function OpenTradesPage() {
  const { setDrawerOpen, setDrawerEntity } = useShell();
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [bump, setBump] = React.useState(0);
  const [closing, setClosing] = React.useState<Trade | null>(null);
  const [modifying, setModifying] = React.useState<Trade | null>(null);
  const [selected, setSelected] = React.useState<Record<string, boolean>>({});
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [filterAccount, setFilterAccount] = React.useState("");
  const [filterSymbol, setFilterSymbol] = React.useState("");
  const [filterClient, setFilterClient] = React.useState("");
  const [activeFilters, setActiveFilters] = React.useState<{ account: string; symbol: string; client: string }>({ account: "", symbol: "", client: "" });
  const selectedIds = React.useMemo(() => Object.keys(selected).filter(k => selected[k]), [selected]);
  const toggleOne = (id: string) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const { data } = useApi<(ApiTrade & { account?: { client?: { name: string } | null } | null })[]>(`/api/trades?status=OPEN&_=${bump}`);
  const allTrades: Trade[] = data ? data.map(toTrade) : mockTrades.filter(t => t.status === "OPEN");
  const trades = allTrades.filter((t) => {
    if (activeFilters.account && !t.account?.toLowerCase().includes(activeFilters.account.toLowerCase())) return false;
    if (activeFilters.symbol && !t.symbol.toLowerCase().includes(activeFilters.symbol.toLowerCase())) return false;
    if (activeFilters.client && !t.client?.toLowerCase().includes(activeFilters.client.toLowerCase())) return false;
    return true;
  });
  const refresh = () => setBump((b) => b + 1);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); } }, [toast]);

  const exportCSV = () => {
    const headers = ["Ticket", "Symbol", "Type", "Volume", "Open Price", "P&L", "Open Time"];
    const rows = trades.map((t) => [
      t.id,
      t.symbol,
      t.side,
      t.volume.toFixed(2),
      t.openPrice.toString(),
      t.pnl.toFixed(2),
      t.openTime,
    ]);
    const csvContent = [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `open-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    setToast("Export complete");
  };
  return (
    <div className="space-y-3">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Trades", "Open Trades"]}
        title="Open Trades"
        actions={
          <>
            <Button variant="outline" onClick={exportCSV}>
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
            <Button variant="outline" disabled title="Exposure calculation requires real-time margin engine (not yet connected)" style={{ cursor: "not-allowed", opacity: 0.5 }}>Recalculate Exposure</Button>
            {selectedIds.length > 0 && (
              <Button variant="outline" onClick={() => setBulkOpen(true)}>
                Bulk Close ({selectedIds.length})
              </Button>
            )}
            <Button variant="brand" onClick={() => setTicketOpen(true)}>New Order</Button>
          </>
        }
      />
      <Card>
        <CardHeader
          title="Filters"
          right={
            <div className="flex items-center gap-2">
              <Input placeholder="Account…" className="w-36" value={filterAccount} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterAccount(e.target.value)} />
              <Input placeholder="Symbol…" className="w-28" value={filterSymbol} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterSymbol(e.target.value)} />
              <Input placeholder="Client…" className="w-36" value={filterClient} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterClient(e.target.value)} />
              <Button size="sm" onClick={() => setActiveFilters({ account: filterAccount, symbol: filterSymbol, client: filterClient })}>Apply</Button>
              <Button size="sm" variant="outline" onClick={() => { setFilterAccount(""); setFilterSymbol(""); setFilterClient(""); setActiveFilters({ account: "", symbol: "", client: "" }); }}>Clear Filters</Button>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataGrid
            rows={trades}
            onRowClick={(r) =>
              (setDrawerEntity({ kind: "Trade", id: r.id, title: `${r.symbol} · ${r.id}` }), setDrawerOpen(true))
            }
            columns={[
              {
                key: "_sel", header: "", align: "left", render: (r) => (
                  <input
                    type="checkbox"
                    checked={!!selected[r.id]}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleOne(r.id)}
                  />
                ),
              },
              { key: "id", header: "Trade ID", render: (r) => <Link href={`/trades/${r.id}`} className="text-brand-400 hover:underline" onClick={(e) => e.stopPropagation()}>{r.id}</Link> },
              { key: "account", header: "Account" },
              { key: "client", header: "Client" },
              { key: "symbol", header: "Symbol" },
              {
                key: "side", header: "Side", render: (r) => (
                  <Badge tone={r.side === "BUY" ? "good" : "bad"}>{r.side}</Badge>
                ),
              },
              { key: "volume", header: "Vol", align: "right", render: (r) => r.volume.toFixed(2) },
              { key: "openPrice", header: "Open", align: "right" },
              { key: "currentPrice", header: "Current", align: "right" },
              { key: "sl", header: "SL", align: "right" },
              { key: "tp", header: "TP", align: "right" },
              {
                key: "pnl", header: "P/L", align: "right", render: (r) => (
                  <span className={r.pnl >= 0 ? "text-good" : "text-bad"}>
                    {r.pnl >= 0 ? "+" : ""}
                    {r.pnl.toLocaleString()}
                  </span>
                ),
              },
              { key: "openTime", header: "Open Time" },
              {
                key: "actions", header: "", align: "right", render: (r) => (
                  <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <button className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
                      onClick={() => setModifying(r)}>SL/TP</button>
                    <button className="rounded border border-bad/40 bg-bad/10 px-2 py-0.5 text-2xs text-bad hover:bg-bad/20"
                      onClick={() => setClosing(r)}>Close</button>
                  </div>
                ),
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
      <BulkCloseDialog
        open={bulkOpen}
        ids={selectedIds}
        onClose={() => setBulkOpen(false)}
        onDone={() => { setSelected({}); refresh(); }}
      />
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
