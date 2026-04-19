"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";
import { useShell } from "@/components/shell/shell-context";

type Order = {
  id: string; tenantId: string; accountId: string;
  symbol: string; side: "BUY" | "SELL";
  volume: number | string; openPrice: number | string | null;
  sl: number | string | null; tp: number | string | null;
  status: string; type?: string | null;
  openedAt: string; createdAt?: string;
};

const FILTERS = ["PENDING", "OPEN", "CLOSED", "CANCELED", "ALL"] as const;

export default function Page() {
  const { account } = useShell();
  const [rows, setRows] = React.useState<Order[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<typeof FILTERS[number]>("PENDING");

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (filter !== "ALL") params.set("status", filter);
    if (account) params.set("accountId", account);
    const qs = params.toString();
    apiGet<Order[]>(`/api/trades${qs ? `?${qs}` : ""}`).then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [filter, account]);

  const badgeTone = (s: string) =>
    s === "OPEN" ? "good" :
    s === "PENDING" ? "warn" :
    s === "CLOSED" ? "neutral" :
    s === "CANCELED" ? "bad" : "info";

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trading", "Orders"]} title="Orders" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      <Card>
        <CardHeader
          title="My Orders"
          subtitle={rows ? `${rows.length} rows` : "Loading…"}
          right={
            <div className="flex gap-1 text-2xs">
              {FILTERS.map((f) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={"rounded border px-2 py-0.5 " + (filter === f ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
                  {f}
                </button>
              ))}
            </div>
          }
        />
        <CardBody className="p-0">
          {rows && rows.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Order ID</th>
                  <th className="p-2 text-left">Symbol</th>
                  <th className="p-2 text-left">Side</th>
                  <th className="p-2 text-right">Volume</th>
                  <th className="p-2 text-right">Price</th>
                  <th className="p-2 text-right">SL</th>
                  <th className="p-2 text-right">TP</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">Opened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/orders/${o.id}`} className="text-brand-400 hover:underline">{o.id.slice(0, 8)}</Link></td>
                    <td className="p-2">{o.symbol}</td>
                    <td className="p-2"><Badge tone={o.side === "BUY" ? "good" : "bad"}>{o.side}</Badge></td>
                    <td className="p-2 text-right mono-tab">{Number(o.volume).toFixed(2)}</td>
                    <td className="p-2 text-right mono-tab">{o.openPrice != null ? Number(o.openPrice).toFixed(5) : "—"}</td>
                    <td className="p-2 text-right mono-tab text-fgdim">{o.sl != null ? Number(o.sl).toFixed(5) : "—"}</td>
                    <td className="p-2 text-right mono-tab text-fgdim">{o.tp != null ? Number(o.tp).toFixed(5) : "—"}</td>
                    <td className="p-2"><Badge tone={badgeTone(o.status)}>{o.status}</Badge></td>
                    <td className="p-2 text-fgdim">{new Date(o.openedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{rows ? "No orders match this filter." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
