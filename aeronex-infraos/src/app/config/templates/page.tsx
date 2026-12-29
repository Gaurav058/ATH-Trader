"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Settings2 } from "lucide-react";
import { apiPost, ApiError } from "@/lib/api-client";

const FAMILIES = [
  {
    family: "Branding",
    items: [
      { key: "BRAND_DEFAULT",   name: "Default AVORA CAPITAL dark",   desc: "Ink/brand palette · Inter/JetBrains fonts" },
      { key: "BRAND_LIGHT",     name: "Light institutional",    desc: "White surface · brand accent retained" },
      { key: "BRAND_HIGH_CTR",  name: "High-contrast",          desc: "WCAG AAA · large type · reduced chrome" },
    ],
  },
  {
    family: "Notifications",
    items: [
      { key: "NTF_EMAIL_MIN",   name: "Minimal email set",      desc: "Onboarding + money lifecycle only" },
      { key: "NTF_EMAIL_FULL",  name: "Full email set",         desc: "All 9 canonical templates" },
      { key: "NTF_MULTI",       name: "Multi-channel",          desc: "EMAIL + SMS + WHATSAPP + PUSH" },
    ],
  },
  {
    family: "Reports",
    items: [
      { key: "RPT_BROKER_DAILY",name: "Broker daily pack",      desc: "P/L · volume · exposure · top movers" },
      { key: "RPT_CLIENT_STMT", name: "Client monthly statement",desc: "Opening · closing · fees · trades" },
      { key: "RPT_REGULATOR",   name: "Regulator T+1",          desc: "MiFIR + ASIC formats" },
    ],
  },
  {
    family: "Disclosures",
    items: [
      { key: "DSC_RISK_RETAIL", name: "Retail risk warning",    desc: "Short-form · app boot · quarterly refresh" },
      { key: "DSC_LEVERAGE_EU", name: "EU leverage disclosure", desc: "1:30 cap · neg-bal protection copy" },
      { key: "DSC_CONFLICT",    name: "B-book conflict of interest", desc: "Required for tenants routing B-book" },
    ],
  },
  {
    family: "Dealing Policies",
    items: [
      { key: "DLP_STP_ONLY",    name: "Pure STP",               desc: "100% A-book · no internalisation" },
      { key: "DLP_RETAIL_HYB",  name: "Retail hybrid",          desc: "Score-gated A/B split" },
      { key: "DLP_INST_C",      name: "Institutional C-book",   desc: "Net-exposure hedging only" },
    ],
  },
  {
    family: "LP Route Policies",
    items: [
      { key: "LP_LOWEST_PRICE", name: "Lowest price",           desc: "Smart routing · best quote wins" },
      { key: "LP_PRIMARY_FAIL", name: "Primary + failover",     desc: "Pinned primary · 1 hot standby" },
      { key: "LP_VOLUME_SPLIT", name: "Volume split",           desc: "Weighted distribution across N LPs" },
    ],
  },
];

export default function Page() {
  // Fetch available template configs from /api/features
  useApi("/api/features");

  const [editTemplate, setEditTemplate] = React.useState<{ key: string; name: string; desc: string; family: string } | null>(null);
  const [tplForm, setTplForm] = React.useState({ name: "", desc: "", version: "1.0", isDefault: true });
  const [flash, setFlash] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editTemplate) {
      setTplForm({ name: editTemplate.name, desc: editTemplate.desc, version: "1.0", isDefault: true });
    }
  }, [editTemplate]);

  const total = FAMILIES.reduce((s, f) => s + f.items.length, 0);
  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader crumbs={["Platform Configuration", "Templates"]} title="Templates" actions={<Badge tone="neutral">{total} templates · {FAMILIES.length} families</Badge>} />

      <div className="grid grid-cols-2 gap-3">
        {FAMILIES.map((f) => (
          <Card key={f.family}>
            <CardHeader title={f.family} subtitle={`${f.items.length} templates`} />
            <CardBody className="p-0">
              <ul className="divide-y divide-line text-xs">
                {f.items.map((i) => (
                  <li key={i.key} className="px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="mono-tab">{i.key}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-2xs text-fgdim">{i.name}</span>
                        <button onClick={() => setEditTemplate({ ...i, family: f.family })}
                          className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Template Settings">
                          <Settings2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-fgdim mt-1">{i.desc}</div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        ))}
      </div>

      <Modal open={!!editTemplate} onClose={() => setEditTemplate(null)} title={`Template Settings — ${editTemplate?.key ?? ""}`} width={460}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiPost("/api/config/system", {
              tier: "GLOBAL",
              key: `template.${editTemplate?.key}`,
              value: JSON.stringify({ name: tplForm.name, desc: tplForm.desc, version: tplForm.version, isDefault: tplForm.isDefault }),
            });
            setFlash(`Template ${editTemplate?.key} settings saved`);
            setEditTemplate(null);
          } catch (err) {
            setFlash(`Error: ${err instanceof ApiError ? err.message : "Save failed"}`);
          } finally {
            setSaving(false);
          }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Template Key</div><Input value={editTemplate?.key ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Family</div><Input value={editTemplate?.family ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Display Name</div>
            <Input value={tplForm.name} onChange={(e) => setTplForm(f => ({ ...f, name: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Description</div>
            <Input value={tplForm.desc} onChange={(e) => setTplForm(f => ({ ...f, desc: e.target.value }))} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Version</div>
              <Input value={tplForm.version} onChange={(e) => setTplForm(f => ({ ...f, version: e.target.value }))} />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Default Template</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={String(tplForm.isDefault)} onChange={(e) => setTplForm(f => ({ ...f, isDefault: e.target.value === "true" }))}>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditTemplate(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand" disabled={saving}>{saving ? "Saving…" : "Save Settings"}</Button>
          </div>
        </form>
      </Modal>

      <Card>
        <CardHeader title="Inheritance Model" subtitle="How a tenant picks up a template" />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>Each tenant binds to one template per family. The binding resolves at read-time through the six-tier config cascade, so emergency overrides and environment overrides still apply on top of the template values.</p>
          <p>Templates are immutable once published. Editing a template creates a new version; tenants are migrated forward via a scheduled rollout window (see <span className="mono-tab">Release & Update Control</span>).</p>
        </CardBody>
      </Card>
    </div>
  );
}
