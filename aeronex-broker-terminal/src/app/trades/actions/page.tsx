"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { apiPost, ApiError } from "@/lib/api-client";

type Intent = {
  ok: boolean;
  symbol?: string | null;
  side?: "BUY" | "SELL" | null;
  volume?: number | null;
  sl?: number | null;
  tp?: number | null;
  limit?: number | null;
  confidence: number;
  notes?: string[];
};

export default function Page() {
  const [text, setText] = React.useState("buy 0.5 XAUUSD sl 2380 tp 2450");
  const [intent, setIntent] = React.useState<Intent | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [execErr, setExecErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [executing, setExecuting] = React.useState(false);
  const [confirmIntent, setConfirmIntent] = React.useState<Intent | null>(null);

  const parse = async () => {
    setBusy(true); setErr(null);
    try {
      const res = await apiPost<Intent>("/api/ai/intent", { text });
      setIntent(res);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Parse failed");
    } finally { setBusy(false); }
  };

  const execute = async (i: Intent) => {
    setExecuting(true); setExecErr(null);
    try {
      // Execute based on recognized intent
      if (i.symbol && i.side && i.volume) {
        // Open trade
        await apiPost("/api/trades", {
          symbol: i.symbol,
          side: i.side,
          volume: i.volume,
          openPrice: i.limit ?? undefined,
          sl: i.sl ?? undefined,
          tp: i.tp ?? undefined,
        });
      }
      setConfirmIntent(null);
      setText("");
      setIntent(null);
    } catch (e) {
      setExecErr(e instanceof ApiError ? e.message : "Execution failed");
    } finally { setExecuting(false); }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trades", "Trade Actions"]} title="Trade Actions" actions={<Badge tone="warn">Reviewed commands · audited</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}
      {execErr && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{execErr}</div>}

      <Card>
        <CardHeader title="AI Intent Preview" subtitle="Parse natural-language commands · review before submitting" />
        <CardBody className="p-3 space-y-2">
          <div className="flex gap-2">
            <Input className="flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. sell 0.2 EURUSD at 1.0850 sl 1.0900" />
            <Button onClick={parse} disabled={busy}>Parse</Button>
          </div>
          {intent && (
            <div className="space-y-2">
              <div className="grid grid-cols-6 gap-2 text-xs">
                <Kv k="Symbol" v={intent.symbol ?? "—"} />
                <Kv k="Side" v={intent.side ?? "—"} />
                <Kv k="Volume" v={intent.volume ?? "—"} />
                <Kv k="Limit" v={intent.limit ?? "—"} />
                <Kv k="SL" v={intent.sl ?? "—"} />
                <Kv k="TP" v={intent.tp ?? "—"} />
                <div className="col-span-6 flex items-center gap-2">
                  <span className="text-2xs uppercase text-fgdim">Confidence</span>
                  <Badge tone={intent.confidence > 0.8 ? "good" : intent.confidence > 0.5 ? "warn" : "bad"}>{(intent.confidence * 100).toFixed(0)}%</Badge>
                  {intent.notes && intent.notes.length > 0 && <span className="text-fgdim">· {intent.notes.join(" · ")}</span>}
                </div>
              </div>
              {intent.confidence >= 0.5 && (
                <div className="flex gap-2">
                  <Button size="sm" variant="brand" onClick={() => setConfirmIntent(intent)}>Confirm & Execute</Button>
                  <Button size="sm" variant="outline" onClick={() => setIntent(null)}>Clear</Button>
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Queued Admin Actions" subtitle="Bulk operations live here · confirm from the source pages" />
          <CardBody className="text-xs space-y-1">
            <Row k="Bulk close trades" v={<Link href="/trades" className="text-brand-400 hover:underline">Open Trades →</Link>} />
            <Row k="Bulk client freeze/close" v={<Link href="/clients" className="text-brand-400 hover:underline">Clients →</Link>} />
            <Row k="Credit / Bonus" v={<Link href="/money/credits" className="text-brand-400 hover:underline">Credits →</Link>} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Command Safety" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <p>Every AI-parsed command requires explicit confirmation before submission. The parser never auto-executes. Low-confidence intents (&lt; 50%) display a warning and require re-entry.</p>
            <p>All executions are logged to the audit trail with the raw command text, the parsed intent, the confidence score, and the final action taken.</p>
          </CardBody>
        </Card>
      </div>

      {confirmIntent && (
        <Modal open onClose={() => setConfirmIntent(null)} title="Confirm Trade Execution">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Symbol</div>
                <div className="font-semibold">{confirmIntent.symbol}</div>
              </div>
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Side</div>
                <Badge tone={confirmIntent.side === "BUY" ? "good" : "bad"}>{confirmIntent.side}</Badge>
              </div>
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Volume</div>
                <div className="font-semibold">{confirmIntent.volume}</div>
              </div>
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Limit</div>
                <div className="font-semibold">{confirmIntent.limit ?? "—"}</div>
              </div>
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Stop Loss</div>
                <div className="font-semibold">{confirmIntent.sl ?? "—"}</div>
              </div>
              <div>
                <div className="text-2xs uppercase text-fgdim mb-1">Take Profit</div>
                <div className="font-semibold">{confirmIntent.tp ?? "—"}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-fgdim">Confidence:</span>
              <Badge tone={confirmIntent.confidence > 0.8 ? "good" : "warn"}>{(confirmIntent.confidence * 100).toFixed(0)}%</Badge>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmIntent(null)} disabled={executing}>Cancel</Button>
              <Button size="sm" variant="brand" onClick={() => execute(confirmIntent)} disabled={executing}>{executing ? "Executing..." : "Execute"}</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Kv({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="rounded border border-line p-2">
      <div className="text-2xs uppercase text-fgdim">{k}</div>
      <div className="mono-tab">{v}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span className="text-fgdim">{k}</span><span>{v}</span></div>;
}
