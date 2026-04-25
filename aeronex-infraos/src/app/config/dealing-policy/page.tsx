"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Settings2 } from "lucide-react";

type Tenant = { id: string; name: string; environment: string; lifecycle: string };

const FRAMEWORKS = [
  { key: "PURE_STP",     name: "Pure STP",           book: "A-100",    revenue: "Spread + commission",      fits: "Institutional · high-net-worth" },
  { key: "RETAIL_HYB",   name: "Retail hybrid",      book: "A/B score-gated",revenue: "Spread + internalised losses", fits: "Default retail brokerage" },
  { key: "INTERNALISED", name: "Fully internalised", book: "B-100",    revenue: "Client losses only",       fits: "Small-ticket retail · starter brokers" },
  { key: "C_BOOK_NET",   name: "C-book net-hedge",   book: "Net-exposure hedged",revenue: "Spread + residual net P/L", fits: "High-volume · tail-risk-sensitive" },
];

const BOOK_ASSIGNMENT = [
  { rule: "Client score > 80",        book: "A-book",  reason: "Profitable cohort · STP only" },
  { rule: "Client score 40–80",       book: "Hybrid",  reason: "Mixed flow · dynamic split" },
  { rule: "Client score < 40",        book: "B-book",  reason: "Unprofitable cohort · internalise" },
  { rule: "Notional > $50k",          book: "A-book",  reason: "Override — size cap on B-book" },
  { rule: "Symbol.riskClass = HIGH",  book: "A-book",  reason: "No B-book for crypto / exotic" },
  { rule: "News-window open",         book: "A-book",  reason: "Auto-route to LP during volatility" },
];

const EXCEPTION_QUEUES = [
  { q: "Dealer Review",      trigger: "Notional > $50k · B-book candidate",       sla: "< 5s" },
  { q: "Manual Fill",        trigger: "Notional > $250k · any book",              sla: "< 60s" },
  { q: "Compliance Hold",    trigger: "PEP match · sanctions hit",                sla: "Manual only" },
  { q: "Risk Block",         trigger: "Concentration breach · exposure cap",      sla: "Auto-reject < 250ms" },
];

export default function Page() {
  const [tenants, setTenants] = React.useState<Tenant[]>([]);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Tenant[]>("/api/tenants").then(setTenants).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  // Deterministic demo policy assignment
  const assigned = (t: Tenant) => {
    const idx = (t.name.charCodeAt(0) + t.name.length) % FRAMEWORKS.length;
    return FRAMEWORKS[idx];
  };

  const [editFW, setEditFW] = React.useState<typeof FRAMEWORKS[0] | null>(null);
  const [fwForm, setFWForm] = React.useState({ name: "", book: "", revenue: "", fits: "" });
  const [editRule, setEditRule] = React.useState<typeof BOOK_ASSIGNMENT[0] | null>(null);
  const [ruleForm, setRuleForm] = React.useState({ rule: "", book: "A-book", reason: "" });
  const [flash, setFlash] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editFW) setFWForm({ name: editFW.name, book: editFW.book, revenue: editFW.revenue, fits: editFW.fits });
  }, [editFW]);
  React.useEffect(() => {
    if (editRule) setRuleForm({ rule: editRule.rule, book: editRule.book, reason: editRule.reason });
  }, [editRule]);

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader crumbs={["Platform Configuration", "Dealing Policy Control"]} title="Dealing Policy Control" actions={<Badge tone="neutral">{FRAMEWORKS.length} frameworks</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <Card>
        <CardHeader title="Policy Frameworks" subtitle="Provider-level dealing archetypes · tenants inherit one" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Key</th><th className="p-2 text-left">Name</th><th className="p-2 text-left">Book</th><th className="p-2 text-left">Revenue</th><th className="p-2 text-left">Fits</th><th className="p-2 text-right"></th></tr>
            </thead>
            <tbody>
              {FRAMEWORKS.map((f) => (
                <tr key={f.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{f.key}</td>
                  <td className="p-2">{f.name}</td>
                  <td className="p-2 mono-tab text-fgdim">{f.book}</td>
                  <td className="p-2 text-fgdim">{f.revenue}</td>
                  <td className="p-2 text-fgdim">{f.fits}</td>
                  <td className="p-2 text-right">
                    <button onClick={() => setEditFW(f)} className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Framework Settings">
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Book Assignment Templates" subtitle="How each order is routed within a hybrid policy" />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Rule</th><th className="p-2 text-left">Book</th><th className="p-2 text-left">Reason</th><th className="p-2 text-right"></th></tr>
              </thead>
              <tbody>
                {BOOK_ASSIGNMENT.map((r) => (
                  <tr key={r.rule} className="border-b border-line last:border-none">
                    <td className="p-2 text-fgdim">{r.rule}</td>
                    <td className="p-2"><Badge tone={r.book === "A-book" ? "good" : r.book === "B-book" ? "warn" : "info"}>{r.book}</Badge></td>
                    <td className="p-2 text-fgdim">{r.reason}</td>
                    <td className="p-2 text-right">
                      <button onClick={() => setEditRule(r)} className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Rule Settings">
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Exception Queue Templates" subtitle="Orders that cannot auto-route" />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Queue</th><th className="p-2 text-left">Trigger</th><th className="p-2 text-right">SLA</th></tr>
              </thead>
              <tbody>
                {EXCEPTION_QUEUES.map((q) => (
                  <tr key={q.q} className="border-b border-line last:border-none">
                    <td className="p-2 mono-tab">{q.q}</td>
                    <td className="p-2 text-fgdim">{q.trigger}</td>
                    <td className="p-2 mono-tab text-right">{q.sla}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Tenant Policy Assignment" subtitle="Which framework each tenant inherits · override via Tenant Workspace" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Tenant</th><th className="p-2 text-left">Env</th><th className="p-2 text-left">Framework</th><th className="p-2 text-left">Book Mix</th><th className="p-2 text-right">Action</th></tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const f = assigned(t);
                return (
                  <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/tenants/${t.id}`} className="text-brand-400 hover:underline">{t.name}</Link></td>
                    <td className="p-2 mono-tab">{t.environment}</td>
                    <td className="p-2 mono-tab">{f.key}</td>
                    <td className="p-2 text-fgdim">{f.book}</td>
                    <td className="p-2 text-right"><Link href={`/tenants/${t.id}`} className="text-brand-400 hover:underline">Override →</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Modal open={!!editFW} onClose={() => setEditFW(null)} title={`Policy Framework — ${editFW?.key ?? ""}`} width={480}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiPost("/api/config/system", {
              tier: "GLOBAL",
              key: `dealing.framework.${editFW?.key}`,
              value: JSON.stringify({ name: fwForm.name, book: fwForm.book, revenue: fwForm.revenue, fits: fwForm.fits }),
            });
            setFlash(`Framework ${editFW?.key} updated`);
            setEditFW(null);
          } catch (err) {
            setFlash(`Error: ${err instanceof ApiError ? err.message : "Save failed"}`);
          } finally {
            setSaving(false);
          }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Key</div><Input value={editFW?.key ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Name</div>
            <Input value={fwForm.name} onChange={(e) => setFWForm(f => ({ ...f, name: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Book Model</div>
            <Input value={fwForm.book} onChange={(e) => setFWForm(f => ({ ...f, book: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Revenue Model</div>
            <Input value={fwForm.revenue} onChange={(e) => setFWForm(f => ({ ...f, revenue: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Best Fits</div>
            <Input value={fwForm.fits} onChange={(e) => setFWForm(f => ({ ...f, fits: e.target.value }))} />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditFW(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand" disabled={saving}>{saving ? "Saving…" : "Save Framework"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editRule} onClose={() => setEditRule(null)} title="Book Assignment Rule" width={420}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiPost("/api/config/system", {
              tier: "GLOBAL",
              key: `dealing.rule.${ruleForm.rule.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 40)}`,
              value: JSON.stringify({ rule: ruleForm.rule, book: ruleForm.book, reason: ruleForm.reason }),
            });
            setFlash(`Rule updated`);
            setEditRule(null);
          } catch (err) {
            setFlash(`Error: ${err instanceof ApiError ? err.message : "Save failed"}`);
          } finally {
            setSaving(false);
          }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Rule Condition</div>
            <Input value={ruleForm.rule} onChange={(e) => setRuleForm(f => ({ ...f, rule: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Target Book</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={ruleForm.book} onChange={(e) => setRuleForm(f => ({ ...f, book: e.target.value }))}>
              {["A-book", "B-book", "Hybrid"].map(b => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Reason</div>
            <Input value={ruleForm.reason} onChange={(e) => setRuleForm(f => ({ ...f, reason: e.target.value }))} />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditRule(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand" disabled={saving}>{saving ? "Saving…" : "Save Rule"}</Button>
          </div>
        </form>
      </Modal>

      <Card>
        <CardHeader title="Inheritance & Override Rules" />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>Framework choice cascades through the six-tier config system. A tenant inherits the default framework unless an explicit override is written at the TENANT tier. Environment and Emergency tiers can force all tenants to PURE_STP during market stress.</p>
          <p>Every override is audited as CRIT when it changes the default book direction (A → B or B → A).</p>
        </CardBody>
      </Card>
    </div>
  );
}
