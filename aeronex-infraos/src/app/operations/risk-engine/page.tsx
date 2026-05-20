"use client";
import * as React from "react";
import Link from "next/link";
import { useApi } from "@/lib/use-api";
import { apiPatch } from "@/lib/api-client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AdvisoryBanner } from "@/components/ui/advisory-banner";

type PolicyTemplate = {
  key: string;
  marginCall: number;
  stopOut: number;
  maxLeverage: number;
  autoLiq: boolean;
  autoFreeze: boolean;
  desc: string;
};

const DEFAULT_TEMPLATES: PolicyTemplate[] = [
  { key: "CONSERVATIVE", marginCall: 100, stopOut: 50, maxLeverage: 100, autoLiq: true,  autoFreeze: true,  desc: "Retail-safe default. Tight stop-outs, low leverage cap." },
  { key: "STANDARD",     marginCall: 80,  stopOut: 40, maxLeverage: 200, autoLiq: true,  autoFreeze: true,  desc: "Balanced retail policy. Aligns with ESMA-style caps." },
  { key: "PRO",          marginCall: 50,  stopOut: 20, maxLeverage: 500, autoLiq: true,  autoFreeze: false, desc: "Qualified-investor tier. Deeper margin runway." },
  { key: "INSTITUTIONAL",marginCall: 30,  stopOut: 10, maxLeverage: 1000,autoLiq: false, autoFreeze: false, desc: "Manual intervention only. Dealer-desk supervised." },
];

const BOOK_ROUTES = [
  { name: "A-BOOK",  desc: "Full STP to LP — zero dealer risk, revenue via spread/commission.",        useCase: "Institutional clients, profitable retail cohorts" },
  { name: "B-BOOK",  desc: "Internalised — broker takes opposite side. Revenue via client losses.",    useCase: "Unprofitable retail cohorts, micro-lot accounts" },
  { name: "HYBRID",  desc: "Score-gated split routing — A for winners, B for losers, rebalanced daily.",useCase: "Default for mixed retail flow" },
  { name: "C-BOOK",  desc: "Partial-hedge aggregate — net exposure hedged to LP per symbol window.",   useCase: "High-volume flow with tail risk" },
];

const HEDGING_RULES = [
  { k: "Net-exposure cap", v: "Auto-hedge to LP when |net| > symbol threshold" },
  { k: "Correlation groups", v: "XAU / XAG / DXY hedge as basket" },
  { k: "Weekend flattening", v: "Force-flat all positions > $50k notional before Friday close" },
  { k: "News-window freeze", v: "Block new opens 2min before scheduled high-impact events" },
  { k: "Concentration limit", v: "No single client > 15% of book net exposure" },
];

const DEALER_QUEUES = [
  { q: "L1 Auto", sla: "< 100ms",  covers: "All A-book flow, B-book < $1k notional" },
  { q: "L2 Review", sla: "< 5s",   covers: "B-book $1k–$50k · requires dealer ack" },
  { q: "L3 Manual", sla: "< 60s",  covers: "B-book > $50k · dealer price + fill" },
  { q: "L4 Escalation", sla: "< 5m",covers: "All orders flagged by anomaly engine" },
];

interface PolicyRule {
  id: string;
  name: string;
  enabled: boolean;
}

type PolicyResponse = { rules?: PolicyRule[] };

export default function Page() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { data: _apiData } = useApi<PolicyResponse>("/api/risk/policy");

  /* ── Interactive toggle state ── */
  const [templates, setTemplates] = React.useState<PolicyTemplate[]>(DEFAULT_TEMPLATES);
  const [flash, setFlash] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (flash) { const t = setTimeout(() => setFlash(null), 2500); return () => clearTimeout(t); }
  }, [flash]);

  async function handleToggle(key: string, field: "autoLiq" | "autoFreeze") {
    const tpl = templates.find((t) => t.key === key);
    if (!tpl || busy) return;

    const newVal = field === "autoLiq" ? !tpl.autoLiq : !tpl.autoFreeze;
    const label = field === "autoLiq" ? "Auto-Liquidate" : "Auto-Freeze";

    // Optimistic update
    setTemplates((prev) =>
      prev.map((t) => (t.key === key ? { ...t, [field]: newVal } : t))
    );
    setBusy(`${key}-${field}`);

    try {
      await apiPatch("/api/risk/policy", {
        ...(field === "autoLiq" ? { autoLiquidate: newVal } : { autoFreezeOnBreach: newVal }),
        reason: `${key} template: ${label} → ${newVal ? "ON" : "OFF"}`,
      });
      setFlash(`${key} ${label} → ${newVal ? "ON" : "OFF"}`);
    } catch {
      // Revert on failure
      setTemplates((prev) =>
        prev.map((t) => (t.key === key ? { ...t, [field]: !newVal } : t))
      );
      setFlash(`Failed to update ${key} ${label}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "Risk Engine Control"]}
        title="Risk Engine Control"
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="warn">Advisory</Badge>
            <Badge tone="neutral">{templates.length} policy templates</Badge>
          </div>
        }
      />
      <AdvisoryBanner
        featureKey="AI_RISK_CONSOLE"
        label="Advisory — risk console outputs are non-binding"
        reason="Margin-call, stop-out, hedging rules, and dealer-queue assignments shown here are preview-grade. Live enforcement happens in the trade-open gate (Patch 04) and recordTransaction(). The evaluation harness for this surface ships separately."
      />

      {/* Flash toast */}
      {flash && (
        <div className="fixed top-4 right-4 z-50 rounded bg-bg2 border border-line px-4 py-2 text-xs shadow-lg animate-in fade-in">
          {flash}
        </div>
      )}

      <Card>
        <CardHeader title="Risk Policy Templates" subtitle="Provider-level defaults · brokers inherit then override per-tenant" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Template</th>
                <th className="p-2 text-right">Margin Call %</th>
                <th className="p-2 text-right">Stop-Out %</th>
                <th className="p-2 text-right">Max Leverage</th>
                <th className="p-2 text-center">Auto-Liq</th>
                <th className="p-2 text-center">Auto-Freeze</th>
                <th className="p-2 text-left">Description</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((p) => (
                <tr key={p.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{p.key}</td>
                  <td className="p-2 mono-tab text-right">{p.marginCall}%</td>
                  <td className="p-2 mono-tab text-right">{p.stopOut}%</td>
                  <td className="p-2 mono-tab text-right">1:{p.maxLeverage}</td>
                  <td className="p-2 text-center">
                    <button
                      onClick={() => handleToggle(p.key, "autoLiq")}
                      disabled={busy === `${p.key}-autoLiq`}
                      className="cursor-pointer disabled:opacity-50"
                      title={`Toggle Auto-Liquidate ${p.autoLiq ? "OFF" : "ON"}`}
                    >
                      <Badge tone={p.autoLiq ? "warn" : "neutral"}>
                        {busy === `${p.key}-autoLiq` ? "..." : p.autoLiq ? "ON" : "OFF"}
                      </Badge>
                    </button>
                  </td>
                  <td className="p-2 text-center">
                    <button
                      onClick={() => handleToggle(p.key, "autoFreeze")}
                      disabled={busy === `${p.key}-autoFreeze`}
                      className="cursor-pointer disabled:opacity-50"
                      title={`Toggle Auto-Freeze ${p.autoFreeze ? "OFF" : "ON"}`}
                    >
                      <Badge tone={p.autoFreeze ? "warn" : "neutral"}>
                        {busy === `${p.key}-autoFreeze` ? "..." : p.autoFreeze ? "ON" : "OFF"}
                      </Badge>
                    </button>
                  </td>
                  <td className="p-2 text-fgdim">{p.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Book Routing Frameworks" subtitle="A / B / Hybrid / C-book templates" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {BOOK_ROUTES.map((b) => (
                <li key={b.name} className="px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold mono-tab">{b.name}</span>
                    <span className="text-2xs text-fgdim">{b.useCase}</span>
                  </div>
                  <div className="text-fgdim mt-1">{b.desc}</div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Hedging Rules" subtitle="Net-exposure management across the book" />
          <CardBody className="text-xs space-y-1">
            {HEDGING_RULES.map((r) => (
              <div key={r.k} className="flex justify-between border-b border-line py-1 last:border-none">
                <span className="text-fgdim">{r.k}</span>
                <span className="text-right">{r.v}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Dealer Queue Templates" subtitle="Tier routing by notional + risk score" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Queue</th><th className="p-2 text-left">SLA</th><th className="p-2 text-left">Covers</th></tr>
            </thead>
            <tbody>
              {DEALER_QUEUES.map((q) => (
                <tr key={q.q} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{q.q}</td>
                  <td className="p-2 mono-tab text-fgdim">{q.sla}</td>
                  <td className="p-2">{q.covers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Exposure Threshold Defaults" subtitle="Per-symbol net-exposure caps · tenants can tighten, not loosen" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Symbol Class</th><th className="p-2 text-right">Net Cap (USD)</th><th className="p-2 text-right">Alert @</th><th className="p-2 text-right">Auto-Hedge @</th></tr>
            </thead>
            <tbody>
              {[
                { c: "FX Majors",  cap: "5,000,000", alert: "60%", hedge: "85%" },
                { c: "FX Minors",  cap: "2,000,000", alert: "50%", hedge: "80%" },
                { c: "Metals",     cap: "1,500,000", alert: "50%", hedge: "75%" },
                { c: "Indices",    cap: "3,000,000", alert: "60%", hedge: "85%" },
                { c: "Crypto",     cap: "500,000",   alert: "40%", hedge: "70%" },
              ].map((r) => (
                <tr key={r.c} className="border-b border-line last:border-none">
                  <td className="p-2">{r.c}</td>
                  <td className="p-2 mono-tab text-right">{r.cap}</td>
                  <td className="p-2 mono-tab text-right">{r.alert}</td>
                  <td className="p-2 mono-tab text-right">{r.hedge}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="text-2xs text-fgdim">
        Per-tenant policy overrides live in the broker&apos;s <Link href="/tenants" className="text-brand-400 hover:underline">Tenant Workspace</Link> → Risk tab.
        Runtime (floating-P/L recompute + auto-liq) lives in the broker terminal at <code className="mono-tab">/risk/policy</code>.
      </div>
    </div>
  );
}
