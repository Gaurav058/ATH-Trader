"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";
import { CloseTradeDialog } from "@/components/dialogs/close-trade-dialog";
import { ModifySLTPDialog } from "@/components/dialogs/modify-sltp-dialog";

type Trade = {
  id: string; accountId: string; tenantId: string;
  symbol: string; side: "BUY" | "SELL"; volume: number;
  openPrice: number; closePrice: number | null;
  sl: number | null; tp: number | null;
  pnl: number; status: "OPEN" | "CLOSED" | "PENDING" | "CANCELED" | "REJECTED";
  openedAt: string; closedAt: string | null;
  lp: string | null;
  account?: { id: string; client: { id: string; code: string; name: string; email: string } | null };
};

export default function TradeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [t, setT] = React.useState<Trade | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [bump, setBump] = React.useState(0);
  const [closing, setClosing] = React.useState(false);
  const [modifying, setModifying] = React.useState(false);

  React.useEffect(() => {
    apiGet<Trade>(`/api/trades/${id}`).then(setT).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id, bump]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!t) return <div className="p-4 text-fgdim">Loading…</div>;

  const isOpen = t.status === "OPEN";
  const sideTone = t.side === "BUY" ? "good" : "bad";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trades", "Open", t.id]}
        title={`${t.symbol} · ${t.side} ${Number(t.volume).toFixed(2)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => router.back()}>Back</Button>
            {isOpen && <Button variant="outline" onClick={() => setModifying(true)}>Modify SL/TP</Button>}
            {isOpen && <Button variant="outline" onClick={() => setClosing(true)}>Broker Close</Button>}
          </>
        }
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={isOpen ? "good" : "neutral"}>{t.status}</Badge>} />
        <Stat label="Side" value={<Badge tone={sideTone}>{t.side}</Badge>} />
        <Stat label="Realised P/L" value={t.pnl != null ? `${Number(t.pnl) >= 0 ? "+" : ""}${Number(t.pnl).toFixed(2)}` : "—"} />
        <Stat label="LP" value={t.lp ?? "—"} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Trade" />
          <CardBody className="text-xs">
            <Row k="Trade ID" v={t.id} />
            <Row k="Symbol" v={t.symbol} />
            <Row k="Volume" v={Number(t.volume).toFixed(2)} />
            <Row k="Open Price" v={Number(t.openPrice).toFixed(5)} />
            <Row k="Close Price" v={t.closePrice != null ? Number(t.closePrice).toFixed(5) : "—"} />
            <Row k="SL" v={t.sl != null ? Number(t.sl).toFixed(5) : "—"} />
            <Row k="TP" v={t.tp != null ? Number(t.tp).toFixed(5) : "—"} />
            <Row k="Opened" v={new Date(t.openedAt).toLocaleString()} />
            <Row k="Closed" v={t.closedAt ? new Date(t.closedAt).toLocaleString() : "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Counterparty" />
          <CardBody className="text-xs">
            <Row k="Account" v={<Link className="text-brand-400 hover:underline" href={`/accounts/${t.accountId}`}>{t.accountId}</Link>} />
            <Row k="Client" v={t.account?.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${t.account.client.id}`}>{t.account.client.code} · {t.account.client.name}</Link> : "—"} />
            <Row k="Tenant" v={t.tenantId} />
          </CardBody>
        </Card>
      </div>
      {closing && isOpen && (
        <CloseTradeDialog
          open={closing}
          onClose={() => setClosing(false)}
          onClosed={() => setBump((b) => b + 1)}
          tradeId={t.id}
          symbol={t.symbol}
          side={t.side}
          volume={Number(t.volume)}
          currentPrice={Number(t.closePrice ?? t.openPrice)}
        />
      )}
      {modifying && isOpen && (
        <ModifySLTPDialog
          open={modifying}
          onClose={() => setModifying(false)}
          onSaved={() => setBump((b) => b + 1)}
          tradeId={t.id}
          symbol={t.symbol}
          currentSl={t.sl}
          currentTp={t.tp}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mono-tab mt-1 text-lg font-semibold text-fg">{value}</div>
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
