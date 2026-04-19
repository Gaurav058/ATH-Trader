"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Trade = { id: string; symbol: string; side: "BUY" | "SELL"; volume: number; openPrice: number; status: string };

type Row = { symbol: string; buyVol: number; sellVol: number; net: number; notional: number; trades: number };

const CONTRACT_SIZE: Record<string, number> = {
  EURUSD: 100000, GBPUSD: 100000, USDJPY: 100000,
  XAUUSD: 100, XAGUSD: 5000,
  BTCUSD: 1, ETHUSD: 1,
};

export default function Page() {
  const [trades, setTrades] = React.useState<Trade[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Trade[]>("/api/trades?status=OPEN").then(setTrades).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const rows: Row[] = React.useMemo(() => {
    const map = new Map<string, Row>();
    (trades ?? []).forEach((t) => {
      const r = map.get(t.symbol) ?? { symbol: t.symbol, buyVol: 0, sellVol: 0, net: 0, notional: 0, trades: 0 };
      const v = Number(t.volume);
      if (t.side === "BUY") r.buyVol += v; else r.sellVol += v;
      r.net = r.buyVol - r.sellVol;
      const cs = CONTRACT_SIZE[t.symbol] ?? 100000;
      r.notional += v * cs * Number(t.openPrice);
      r.trades += 1;
      map.set(t.symbol, r);
    });
    return Array.from(map.values()).sort((a, b) => Math.abs(b.notional) - Math.abs(a.notional));
  }, [trades]);

  const totalNotional = rows.reduce((s, r) => s + Math.abs(r.notional), 0);
  const maxRow = rows[0];
  const concentrationPct = totalNotional && maxRow ? Math.round((Math.abs(maxRow.notional) / totalNotional) * 100) : 0;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Risk & Monitoring", "Exposure Monitor"]} title="Exposure Monitor" actions={<Badge tone="neutral">{rows.length} symbols</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Open Trades</div><div className="text-lg mono-tab">{trades?.length ?? 0}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Symbols</div><div className="text-lg mono-tab">{rows.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Total Notional (USD)</div><div className="text-lg mono-tab">{Math.round(totalNotional).toLocaleString()}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Top Concentration</div><div className="text-lg mono-tab">{concentrationPct}%</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Per-Symbol Exposure" subtitle="Buy / Sell / Net volume + notional · alerts on high concentration" />
        <CardBody className="p-0">
          {trades === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : rows.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No open trades.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Symbol</th><th className="p-2 text-right">Buy Vol</th><th className="p-2 text-right">Sell Vol</th><th className="p-2 text-right">Net</th><th className="p-2 text-right">Notional (USD)</th><th className="p-2 text-right">Trades</th><th className="p-2 text-left">Concentration</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const pct = totalNotional ? (Math.abs(r.notional) / totalNotional) * 100 : 0;
                  const tone: "good" | "warn" | "bad" = pct > 40 ? "bad" : pct > 20 ? "warn" : "good";
                  return (
                    <tr key={r.symbol} className="border-b border-line last:border-none">
                      <td className="p-2 mono-tab">{r.symbol}</td>
                      <td className="p-2 mono-tab text-right">{r.buyVol.toFixed(2)}</td>
                      <td className="p-2 mono-tab text-right">{r.sellVol.toFixed(2)}</td>
                      <td className={`p-2 mono-tab text-right ${r.net > 0 ? "text-good" : r.net < 0 ? "text-bad" : ""}`}>{r.net.toFixed(2)}</td>
                      <td className="p-2 mono-tab text-right">{Math.round(r.notional).toLocaleString()}</td>
                      <td className="p-2 mono-tab text-right">{r.trades}</td>
                      <td className="p-2"><Badge tone={tone}>{pct.toFixed(1)}%</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Policy Bands" subtitle="Concentration alert thresholds" />
        <CardBody className="text-xs text-fgdim grid grid-cols-3 gap-2">
          <div className="rounded border border-line p-2"><Badge tone="good">≤ 20%</Badge> <div className="mt-1">Healthy distribution</div></div>
          <div className="rounded border border-line p-2"><Badge tone="warn">20–40%</Badge> <div className="mt-1">Watchlist — consider hedging</div></div>
          <div className="rounded border border-line p-2"><Badge tone="bad">&gt; 40%</Badge> <div className="mt-1">Auto-hedge policy triggers</div></div>
        </CardBody>
      </Card>
    </div>
  );
}
