"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { ModifySLTPDialog } from "@/components/dialogs/modify-sltp-dialog";
import type { Trade } from "@/lib/api-types";

type FloatRow = { id: string; symbol: string; side: "BUY" | "SELL"; pnl: number; mark: number | null; marked: boolean };

export default function PositionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [trade, setTrade] = React.useState<Trade | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [bump, setBump] = React.useState(0);
  const [mark, setMark] = React.useState<FloatRow | null>(null);
  const [closing, setClosing] = React.useState(false);
  const [modifying, setModifying] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    apiGet<Trade>(`/api/trades/${id}`)
      .then((t) => { if (alive) setTrade(t); })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
    return () => { alive = false; };
  }, [id, bump]);

  React.useEffect(() => {
    if (!trade || trade.status !== "OPEN") return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await apiGet<{ trades: FloatRow[] }>("/api/trades/floating-pnl");
        if (!alive) return;
        setMark(r.trades.find((x) => x.id === id) ?? null);
      } catch { /* offline */ }
    };
    tick();
    const t = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(t); };
  }, [trade, id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!trade) return <div className="p-4 text-fgdim">Loading…</div>;

  const isOpen = trade.status === "OPEN";
  const pnl = mark?.pnl ?? trade.profit ?? 0;
  const currentPrice = mark?.mark ?? trade.closePrice ?? trade.openPrice;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading", "Open Positions", trade.id]}
        title={`${trade.symbol} · ${trade.side} ${Number(trade.volume).toFixed(2)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => router.back()}>Back</Button>
            {isOpen && (
              <>
                <Button variant="outline" onClick={() => setModifying(true)}>Modify SL/TP</Button>
                <Button variant="outline" onClick={() => setClosing(true)}>Close</Button>
              </>
            )}
          </>
        }
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={isOpen ? "good" : "neutral"}>{trade.status}</Badge>} />
        <Stat label="Side" value={<Badge tone={trade.side === "BUY" ? "good" : "bad"}>{trade.side}</Badge>} />
        <Stat label={isOpen ? "Floating P/L" : "Realised P/L"} value={`${pnl >= 0 ? "+" : ""}${Number(pnl).toFixed(2)}`} tone={pnl >= 0 ? "good" : "bad"} />
        <Stat label={isOpen ? "Mark" : "Close Price"} value={currentPrice != null ? Number(currentPrice).toFixed(5) : "—"} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Order" />
          <CardBody className="text-xs">
            <Row k="Trade ID" v={trade.id} />
            <Row k="Account" v={trade.accountId} />
            <Row k="Symbol" v={trade.symbol} />
            <Row k="Volume" v={Number(trade.volume).toFixed(2)} />
            <Row k="Open Price" v={Number(trade.openPrice).toFixed(5)} />
            <Row k="Close Price" v={trade.closePrice != null ? Number(trade.closePrice).toFixed(5) : "—"} />
            <Row k="Opened" v={new Date(trade.openedAt).toLocaleString()} />
            <Row k="Closed" v={trade.closedAt ? new Date(trade.closedAt).toLocaleString() : "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Risk Brackets" />
          <CardBody className="text-xs">
            <Row k="Stop Loss (SL)" v={(trade as unknown as { sl?: number | null }).sl ?? "—"} />
            <Row k="Take Profit (TP)" v={(trade as unknown as { tp?: number | null }).tp ?? "—"} />
            <Row k="Tenant" v={trade.tenantId} />
          </CardBody>
        </Card>
      </div>
      {closing && isOpen && (
        <CloseTradeDialog
          open={closing}
          onClose={() => setClosing(false)}
          onClosed={() => setBump((b) => b + 1)}
          tradeId={trade.id}
          symbol={trade.symbol}
          side={trade.side}
          volume={Number(trade.volume)}
          currentPrice={Number(currentPrice ?? trade.openPrice)}
        />
      )}
      {modifying && isOpen && (
        <ModifySLTPDialog
          open={modifying}
          onClose={() => setModifying(false)}
          onSaved={() => setBump((b) => b + 1)}
          tradeId={trade.id}
          symbol={trade.symbol}
          currentSl={(trade as unknown as { sl?: number | null }).sl ?? null}
          currentTp={(trade as unknown as { tp?: number | null }).tp ?? null}
        />
      )}
    </div>
  );
}

function Stat({ label, value, tone = "neutral" }: { label: string; value: React.ReactNode; tone?: "neutral" | "good" | "bad" }) {
  const t = { neutral: "text-fg", good: "text-good", bad: "text-bad" } as const;
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
      <div className={`mono-tab mt-1 text-lg font-semibold ${t[tone]}`}>{value}</div>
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
