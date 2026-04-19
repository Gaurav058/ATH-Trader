"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";
import type { Trade } from "@/lib/api-types";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [trade, setTrade] = React.useState<Trade | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Trade>(`/api/trades/${id}`)
      .then(setTrade)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!trade) return <div className="p-4 text-fgdim">Loading…</div>;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading", "Orders", trade.id]}
        title={`Order · ${trade.symbol}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <Card>
        <CardHeader title="Order Lifecycle" />
        <CardBody className="text-xs">
          <Row k="Order ID" v={trade.id} />
          <Row k="Status" v={<Badge tone={trade.status === "OPEN" ? "good" : "neutral"}>{trade.status}</Badge>} />
          <Row k="Side" v={<Badge tone={trade.side === "BUY" ? "good" : "bad"}>{trade.side}</Badge>} />
          <Row k="Symbol" v={trade.symbol} />
          <Row k="Volume" v={Number(trade.volume).toFixed(2)} />
          <Row k="Open Price" v={Number(trade.openPrice).toFixed(5)} />
          <Row k="Close Price" v={trade.closePrice != null ? Number(trade.closePrice).toFixed(5) : "—"} />
          <Row k="Realised P/L" v={trade.profit != null ? (Number(trade.profit) >= 0 ? "+" : "") + Number(trade.profit).toFixed(2) : "—"} />
          <Row k="Account" v={trade.accountId} />
          <Row k="Opened" v={new Date(trade.openedAt).toLocaleString()} />
          <Row k="Closed" v={trade.closedAt ? new Date(trade.closedAt).toLocaleString() : "—"} />
        </CardBody>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
