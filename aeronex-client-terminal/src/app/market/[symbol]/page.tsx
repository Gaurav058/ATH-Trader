"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, apiGet, apiPost, ApiError } from "@/lib/api-client";
import { useShell } from "@/components/shell/shell-context";
import { OrderTicketDialog } from "@/components/dialogs/order-ticket-dialog";
import { CheckCircle2, AlertCircle } from "lucide-react";

type Quote = {
  symbol: string; bid: number; ask: number; last: number;
  dailyHigh?: number | null; dailyLow?: number | null;
  changePct: number; volume24h: number; updatedAt: string;
};

export default function SymbolDetailPage() {
  const { symbol } = useParams<{ symbol: string }>();
  const router = useRouter();
  const { oneClickTrading, account } = useShell();
  const sym = decodeURIComponent(symbol).toUpperCase();
  const [q, setQ] = React.useState<Quote | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [fav, setFav] = React.useState(false);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [oneClickVolume, setOneClickVolume] = React.useState("0.01");
  const [flashMsg, setFlashMsg] = React.useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const rows = await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(sym)}`);
        if (!alive) return;
        setQ(rows[0] ?? null);
        setErr(null);
      } catch (e) {
        if (!alive) return;
        setErr(e instanceof ApiError ? e.message : "Quote unavailable");
      }
    };
    tick();
    const t = setInterval(tick, 2500);
    return () => { alive = false; clearInterval(t); };
  }, [sym]);

  React.useEffect(() => {
    apiGet<{ symbols: { symbol: string }[] }>("/api/watchlist")
      .then((w) => setFav(!!w.symbols?.some((s) => s.symbol === sym)))
      .catch(() => {});
  }, [sym]);

  const toggleFav = async () => {
    try {
      if (fav) { await api(`/api/watchlist/${encodeURIComponent(sym)}`, { method: "DELETE" }); setFav(false); }
      else { await apiPost("/api/watchlist", { symbol: sym }); setFav(true); }
    } catch { /* ignore */ }
  };

  const handleOneClickOrder = async (side: "BUY" | "SELL") => {
    if (!q) return;
    setSubmitting(true);
    try {
      const vol = Number(oneClickVolume);
      if (!account) throw new Error("Select an account first");
      if (!Number.isFinite(vol) || vol <= 0) throw new Error("Invalid volume");
      await apiPost("/api/trades", {
        accountId: account,
        symbol: sym,
        side,
        volume: vol,
        openPrice: side === "BUY" ? q.ask : q.bid,
      });
      setFlashMsg({ text: `${side} ${sym} ${oneClickVolume} @ ${side === "BUY" ? q.ask.toFixed(5) : q.bid.toFixed(5)}`, type: "success" });
      setTimeout(() => setFlashMsg(null), 2500);
    } catch (e) {
      setFlashMsg({
        text: e instanceof ApiError ? (e.message || `API ${e.status}`) : "Order rejected",
        type: "error",
      });
      setTimeout(() => setFlashMsg(null), 3000);
    } finally {
      setSubmitting(false);
    }
  };

  const spread = q ? (q.ask - q.bid) : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading", "Market Watch", sym]}
        title={sym}
        actions={
          <>
            <Button variant="outline" onClick={() => router.back()}>Back</Button>
            <Button variant="outline" onClick={toggleFav}>{fav ? "★ Favourited" : "☆ Favourite"}</Button>
            {!oneClickTrading && <Button variant="brand" onClick={() => setTicketOpen(true)}>New Order</Button>}
          </>
        }
      />
      {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}

      {/* Flash message for one-click trades */}
      {flashMsg && (
        <div className={`rounded border px-3 py-2 text-xs flex items-center gap-2 ${
          flashMsg.type === "success"
            ? "border-good/40 bg-good/10 text-good"
            : "border-bad/40 bg-bad/10 text-bad"
        }`}>
          {flashMsg.type === "success" ? <CheckCircle2 className="h-4 w-4 flex-shrink-0" /> : <AlertCircle className="h-4 w-4 flex-shrink-0" />}
          {flashMsg.text}
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        <Stat label="Bid" value={q?.bid?.toFixed(5) ?? "—"} tone="bad" />
        <Stat label="Ask" value={q?.ask?.toFixed(5) ?? "—"} tone="good" />
        <Stat label="Spread" value={spread != null ? spread.toFixed(5) : "—"} />
        <Stat label="Change %" value={q ? `${q.changePct >= 0 ? "+" : ""}${Number(q.changePct).toFixed(2)}%` : "—"} tone={q && Number(q.changePct) >= 0 ? "good" : "bad"} />
      </div>

      {/* One-click trading panel */}
      {oneClickTrading && (
        <Card>
          <CardHeader title="Quick Trade" subtitle="Execute market orders instantly" />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="text-xs">
                <label className="block text-fgdim mb-1">Volume (lots)</label>
                <div className="flex gap-1 mb-2">
                  {["0.01", "0.1", "0.5", "1.0"].map((v) => (
                    <button
                      key={v}
                      onClick={() => setOneClickVolume(v)}
                      className={`flex-1 rounded px-1.5 py-1 text-2xs font-medium transition-colors ${
                        oneClickVolume === v
                          ? "bg-brand-500 text-white"
                          : "border border-line bg-ink-900 text-fgdim hover:text-fg hover:bg-ink-800"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleOneClickOrder("SELL")}
                disabled={!q || submitting}
                className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs font-medium text-bad hover:bg-bad/20 disabled:opacity-40 transition-colors"
              >
                ↓ SELL {oneClickVolume}
                <div className="text-2xs text-bad/60 mt-0.5">{q ? q.bid.toFixed(5) : "—"}</div>
              </button>
              <button
                onClick={() => handleOneClickOrder("BUY")}
                disabled={!q || submitting}
                className="rounded border border-good/40 bg-good/10 px-3 py-2 text-xs font-medium text-good hover:bg-good/20 disabled:opacity-40 transition-colors"
              >
                ↑ BUY {oneClickVolume}
                <div className="text-2xs text-good/60 mt-0.5">{q ? q.ask.toFixed(5) : "—"}</div>
              </button>
            </div>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="Price Chart (placeholder)" subtitle="Live chart module will mount here in the next pass." />
        <CardBody>
          <div className="flex h-64 items-center justify-center rounded border border-dashed border-line bg-ink-900 text-xs text-fgdim">
            Chart stream · {sym} · updates every 2.5 s
          </div>
        </CardBody>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Spec" />
          <CardBody className="text-xs">
            <Row k="Symbol" v={sym} />
            <Row k="Last" v={q?.last?.toFixed(5) ?? "—"} />
            <Row k="Daily High" v={q?.dailyHigh ? Number(q.dailyHigh).toFixed(5) : "—"} />
            <Row k="Daily Low" v={q?.dailyLow ? Number(q.dailyLow).toFixed(5) : "—"} />
            <Row k="24h Volume" v={q ? Number(q.volume24h).toLocaleString() : "—"} />
            <Row k="Last update" v={q ? new Date(q.updatedAt).toLocaleTimeString() : "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Compliance" />
          <CardBody className="space-y-2 text-2xs text-fgdim">
            <div className="flex items-center gap-2"><Badge tone="warn">DISCLAIMER</Badge> Quotes are indicative. Trading CFDs involves risk of loss.</div>
            <div>Orders route via your broker&apos;s bound liquidity providers. No investment advice is provided on this screen.</div>
          </CardBody>
        </Card>
      </div>
      <OrderTicketDialog
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        onFilled={() => setTicketOpen(false)}
      />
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
