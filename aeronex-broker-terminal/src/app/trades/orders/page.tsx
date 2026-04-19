"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiPatch, ApiError } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type { Trade as ApiTrade } from "@/lib/api-types";

type Trade = {
  id: string; symbol: string; side: "BUY" | "SELL"; volume: number;
  openPrice: number; sl: number | null; tp: number | null;
  status: "OPEN" | "PENDING" | "CLOSED" | "CANCELED" | "REJECTED";
  openedAt: string; accountId: string;
};

export default function Page() {
  const { data: orders, error: apiError } = useApi<ApiTrade[]>("/api/trades?status=PENDING");
  const [err, setErr] = React.useState<string | null>(null);

  // Convert API trades to local format
  const tradeData: Trade[] = (orders ?? []).map((t) => ({
    id: t.id,
    symbol: t.symbol,
    side: t.side,
    volume: t.volume,
    openPrice: t.openPrice,
    sl: null,
    tp: null,
    status: t.status as "PENDING",
    openedAt: t.openedAt,
    accountId: t.accountId,
  }));

  const cancel = async (id: string) => {
    try {
      await apiPatch(`/api/trades/${id}`, { status: "CANCELED" });
      setErr(null);
      // Force refresh by setting a timestamp
      window.location.reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Cancel failed"); }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trades", "Orders"]} title="Pending Orders" actions={<Badge tone="neutral">{tradeData.length} pending</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}
      {apiError && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">API error: {apiError.message}</div>}

      <Card>
        <CardHeader title="Pending Orders Book" subtitle="Limit / Stop orders waiting for price · modify SL/TP or cancel" />
        <CardBody className="p-0">
          {!orders ? <div className="p-4 text-xs text-fgdim">Loading…</div> : tradeData.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No pending orders.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr>
                  <th className="p-2 text-left">ID</th>
                  <th className="p-2 text-left">Symbol</th>
                  <th className="p-2 text-left">Side</th>
                  <th className="p-2 text-right">Volume</th>
                  <th className="p-2 text-right">Limit / Stop</th>
                  <th className="p-2 text-right">SL</th>
                  <th className="p-2 text-right">TP</th>
                  <th className="p-2 text-left">Account</th>
                  <th className="p-2 text-left">Placed</th>
                  <th className="p-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {tradeData.map((o) => (
                  <tr key={o.id} className="border-b border-line last:border-none">
                    <td className="p-2 mono-tab"><Link href={`/trades/${o.id}`} className="text-brand-400 hover:underline">{o.id}</Link></td>
                    <td className="p-2 mono-tab">{o.symbol}</td>
                    <td className="p-2"><Badge tone={o.side === "BUY" ? "good" : "bad"}>{o.side}</Badge></td>
                    <td className="p-2 mono-tab text-right">{Number(o.volume).toFixed(2)}</td>
                    <td className="p-2 mono-tab text-right">{Number(o.openPrice).toFixed(5)}</td>
                    <td className="p-2 mono-tab text-right text-fgdim">{o.sl ? Number(o.sl).toFixed(5) : "—"}</td>
                    <td className="p-2 mono-tab text-right text-fgdim">{o.tp ? Number(o.tp).toFixed(5) : "—"}</td>
                    <td className="p-2 mono-tab"><Link href={`/accounts/${o.accountId}`} className="text-brand-400 hover:underline">{o.accountId}</Link></td>
                    <td className="p-2 mono-tab text-fgdim">{new Date(o.openedAt).toLocaleString()}</td>
                    <td className="p-2 text-right"><Button size="sm" variant="outline" onClick={() => cancel(o.id)}>Cancel</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
