"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, ShieldCheck, Send } from "lucide-react";
import { apiPost } from "@/lib/api-client";

type ParsedIntent = {
  intent: "OPEN" | "CLOSE" | "MODIFY" | "QUERY" | "UNKNOWN";
  symbol?: string; side?: "BUY" | "SELL"; volume?: number;
  sl?: number; tp?: number; limitPrice?: number;
  confidence: number; rationale: string;
};

const TEMPLATES = [
  "Find Account",
  "Show Open Trades",
  "Set TP",
  "Set SL",
  "Close Trade",
  "Freeze Account",
  "Change Leverage",
  "Add Credit",
  "Show Exposure",
  "Show Margin Risk",
  "Restrict Withdrawals",
  "Open Audit Trail",
];

const RECENT = [
  "Show all open trades for account 100234",
  "Set TP for trade 784512 on account 100234 to 1965.50",
  "Freeze account 102938 due to compliance review",
  "Change leverage of account 45621 to 1:100",
];

export default function AIConsolePage() {
  const [prompt, setPrompt] = React.useState(
    "buy 0.5 EURUSD sl 1.0720 tp 1.0910"
  );
  const [parsed, setParsed] = React.useState<ParsedIntent | null>(null);
  const [parsing, setParsing] = React.useState(false);
  const [parseErr, setParseErr] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3000); return () => clearTimeout(t); } }, [flash]);

  async function parse() {
    setParsing(true); setParseErr(null);
    try { setParsed(await apiPost<ParsedIntent>("/api/ai/intent", { prompt })); }
    catch (e) { setParseErr(e instanceof Error ? e.message : "Parse failed"); setParsed(null); }
    finally { setParsing(false); }
  }

  return (
    <div className="space-y-3">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Utility", "AI Command Console"]}
        title="AI Command Console"
        actions={<Badge tone="brand">Permissioned Interpreter</Badge>}
      />

      <div className="grid grid-cols-12 gap-3">
        {/* LEFT: Input + templates */}
        <div className="col-span-3 space-y-3">
          <Card>
            <CardHeader title="Natural Language" />
            <CardBody>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={6}
                className="w-full rounded border border-line bg-ink-700 p-2 text-xs text-fg focus:border-brand-500 focus:outline-none"
              />
              <div className="mt-2 flex justify-end">
                <Button variant="brand" size="md" onClick={parse} disabled={parsing}>
                  <Send className="h-3 w-3" /> {parsing ? "Parsing…" : "Parse"}
                </Button>
              </div>
              {parseErr && (
                <div className="mt-2 rounded border border-red-500/40 bg-red-500/10 p-1 text-2xs text-red-300">
                  {parseErr}
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Quick Templates" />
            <CardBody className="flex flex-wrap gap-1">
              {TEMPLATES.map((t) => (
                <button
                  key={t}
                  onClick={() => setPrompt(t + " …")}
                  className="rounded border border-line bg-ink-700 px-2 py-1 text-2xs hover:bg-ink-600"
                >
                  {t}
                </button>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Recent" />
            <CardBody className="space-y-1">
              {RECENT.map((r) => (
                <button
                  key={r}
                  onClick={() => setPrompt(r)}
                  className="block w-full rounded border border-line bg-ink-800 p-2 text-left text-2xs text-fgdim hover:text-fg"
                >
                  {r}
                </button>
              ))}
            </CardBody>
          </Card>
        </div>

        {/* CENTER: Parsed preview */}
        <div className="col-span-6 space-y-3">
          <Card>
            <CardHeader
              title="Parsed Command Preview"
              right={
                parsed
                  ? <Badge tone={parsed.confidence >= 0.6 ? "good" : parsed.confidence >= 0.3 ? "warn" : "bad"}>
                      conf {(parsed.confidence * 100).toFixed(0)}%
                    </Badge>
                  : <Badge tone="warn">Parse to preview</Badge>
              }
            />
            <CardBody className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-2xs uppercase tracking-wider text-fgdim">Intent</div>
                  <div className="font-semibold">{parsed?.intent ?? "—"}</div>
                </div>
                <div>
                  <div className="text-2xs uppercase tracking-wider text-fgdim">Symbol · Side · Vol</div>
                  <div className="mono-tab">
                    {parsed?.symbol ?? "—"} · {parsed?.side ?? "—"} · {parsed?.volume?.toFixed(2) ?? "—"}
                  </div>
                </div>
                <div>
                  <div className="text-2xs uppercase tracking-wider text-fgdim">Stop-Loss</div>
                  <div className="mono-tab">{parsed?.sl?.toFixed(5) ?? "—"}</div>
                </div>
                <div>
                  <div className="text-2xs uppercase tracking-wider text-fgdim">Take-Profit</div>
                  <div className="mono-tab text-warn">{parsed?.tp?.toFixed(5) ?? "—"}</div>
                </div>
                {parsed?.limitPrice !== undefined && (
                  <div>
                    <div className="text-2xs uppercase tracking-wider text-fgdim">Limit Price</div>
                    <div className="mono-tab">{parsed.limitPrice.toFixed(5)}</div>
                  </div>
                )}
              </div>
              {parsed && (
                <div className={`flex items-center gap-2 rounded border p-2 text-2xs ${
                  parsed.confidence >= 0.6 ? "border-good/40 bg-good/10 text-good" : "border-warn/40 bg-warn/10 text-warn"
                }`}>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {parsed.rationale}
                </div>
              )}
              <div className="flex items-center gap-2">
                <Button variant="brand" disabled={!parsed || parsed.intent === "UNKNOWN"} onClick={() => {
                  if (!parsed) return;
                  setFlash(`Executing ${parsed.intent}: ${parsed.side ?? ""} ${parsed.volume ?? ""} ${parsed.symbol ?? ""}…`);
                  setTimeout(() => setFlash(`${parsed.intent} executed successfully — audit logged`), 1000);
                }}>Execute</Button>
                <Button variant="outline" onClick={() => setFlash("Modify mode — edit parameters above, then Execute")}>Modify</Button>
                <Button variant="ghost" onClick={() => setParsed(null)}>Reset</Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Entity Resolution" />
            <CardBody className="grid grid-cols-3 gap-2 text-xs">
              {[
                { k: "Trade", v: "T-784512", ok: true },
                { k: "Account", v: "100234", ok: true },
                { k: "Client", v: "Arjun Mehta", ok: true },
              ].map((e) => (
                <div key={e.k} className="rounded border border-line bg-ink-700 p-2">
                  <div className="text-2xs uppercase tracking-wider text-fgdim">{e.k}</div>
                  <div className="mono-tab flex items-center justify-between">
                    {e.v}
                    {e.ok && <CheckCircle2 className="h-3.5 w-3.5 text-good" />}
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>

        {/* RIGHT: Permission + audit */}
        <div className="col-span-3 space-y-3">
          <Card>
            <CardHeader title="Permission State" />
            <CardBody className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-good">
                <ShieldCheck className="h-3.5 w-3.5" /> Admin Mode · MODIFY_TP allowed
              </div>
              <div className="flex items-center gap-2 text-good">
                <ShieldCheck className="h-3.5 w-3.5" /> Rule: TP within risk band
              </div>
              <div className="flex items-center gap-2 text-warn">
                <AlertTriangle className="h-3.5 w-3.5" /> Preview confirmation required
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Execution History" />
            <CardBody className="space-y-1 text-2xs text-fgdim">
              <div className="mono-tab">11:40:02 · MODIFY_SL · SUCCESS</div>
              <div className="mono-tab">11:22:18 · FREEZE · SUCCESS</div>
              <div className="mono-tab">11:05:41 · CHG_LEVERAGE · SUCCESS</div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="AI Suggestions" />
            <CardBody className="space-y-2 text-xs text-fgdim">
              <p>• Trade has positive drift — consider trailing SL update.</p>
              <p>• Account exposure concentrated in XAUUSD (62%).</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
