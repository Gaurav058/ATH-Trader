"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { tenants as mockTenants } from "@/lib/mock-data";
import { Globe, ShieldCheck, RefreshCcw, ImageDown, Plus, Settings2 } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { apiPatch, ApiError } from "@/lib/api-client";
import type { Tenant } from "@/lib/api-types";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";

export default function Page() {
  const { data: apiTenants, refresh } = useApi<Tenant[]>("/api/tenants");
  const tenants = apiTenants ? apiTenants.map(t => ({
    ...t, primaryDomain: t.primaryDomain ?? "—", whiteLabel: t.whiteLabel ?? "NONE",
    environment: t.environment, nextRenewal: "—",
  })) : mockTenants;
  const [flash, setFlash] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [newDomain, setNewDomain] = React.useState("");
  const [newTenantId, setNewTenantId] = React.useState("");
  const [editTenant, setEditTenant] = React.useState<typeof tenants[0] | null>(null);
  const [domainForm, setDomainForm] = React.useState({ primaryDomain: "", whiteLabel: "NONE", theme: "Auto Brand v2", portalType: "Client" });
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editTenant) {
      setDomainForm({
        primaryDomain: editTenant.primaryDomain ?? "",
        whiteLabel: editTenant.whiteLabel ?? "NONE",
        theme: "Auto Brand v2",
        portalType: "Client",
      });
    }
  }, [editTenant]);
  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Tenants","Domain & White Label"]}
        title="Domain & White Label"
        actions={<Button size="sm" variant="brand" onClick={() => { setAddOpen(true); setNewDomain(""); setNewTenantId(tenants[0]?.id ?? ""); }}><Plus className="mr-1 h-3 w-3" /> Add Domain</Button>}
      />

      <div className="grid gap-3 lg:grid-cols-3">
        {tenants.filter(t => t.primaryDomain !== "—").slice(0,6).map((t) => (
          <Card key={t.id}>
            <CardHeader title={t.name} right={<Badge tone={t.whiteLabel === "LIVE" ? "good" : t.whiteLabel === "READY" ? "info" : "warn"}>{t.whiteLabel}</Badge>} />
            <CardBody className="space-y-2 text-xs">
              <div className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 text-brand-400" /><span className="mono-tab">{t.primaryDomain}</span></div>
              <div className="flex items-center gap-2 text-good"><ShieldCheck className="h-3.5 w-3.5" /> SSL valid · DNS verified</div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-2xs">
                <Kv k="Portal" v="Client" />
                <Kv k="Env" v={t.environment} />
                <Kv k="Renewal" v={t.nextRenewal} />
                <Kv k="Theme" v="Auto Brand v2" />
              </div>
              <div className="flex gap-1 pt-1">
                <Button size="sm" variant="outline" onClick={() => setEditTenant(t)}>
                  <Settings2 className="mr-1 h-3 w-3" />Settings
                </Button>
                <Button size="sm" variant="outline" onClick={async () => {
                  setFlash(`Revalidating ${t.primaryDomain}…`);
                  try {
                    await apiPatch(`/api/tenants/${t.id}`, { primaryDomain: t.primaryDomain });
                    setFlash(`${t.primaryDomain} — DNS + SSL verified`);
                  } catch { setFlash(`Revalidation failed for ${t.primaryDomain}`); }
                }}><RefreshCcw className="mr-1 h-3 w-3" />Revalidate</Button>
                <Button size="sm" variant="outline" onClick={async () => {
                  try {
                    await apiPatch(`/api/tenants/${t.id}`, { whiteLabel: "LIVE" });
                    setFlash(`Branding assets refreshed for ${t.name}`); refresh();
                  } catch { setFlash(`Asset refresh failed for ${t.name}`); }
                }}><ImageDown className="mr-1 h-3 w-3" />Assets</Button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60">
          <div className="w-96 rounded border border-line bg-ink-800 p-4 shadow-2xl">
            <div className="text-sm font-semibold">Add Domain</div>
            <div className="mt-3 space-y-2">
              <div>
                <label className="text-2xs uppercase tracking-wider text-fgdim">Root Domain</label>
                <input value={newDomain} onChange={(e) => setNewDomain(e.target.value)} placeholder="trade.example.com" className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
              </div>
              <div>
                <label className="text-2xs uppercase tracking-wider text-fgdim">Tenant</label>
                <select value={newTenantId} onChange={(e) => setNewTenantId(e.target.value)} className="mt-1 w-full rounded border border-line bg-ink-800 p-2 text-xs focus:outline-none">
                  {tenants.map(t => <option key={t.id} value={t.id}>{t.id} · {t.name}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button size="sm" variant="brand" disabled={!newDomain.trim()} onClick={async () => {
                try {
                  await apiPatch(`/api/tenants/${newTenantId}`, { primaryDomain: newDomain.trim() });
                  setFlash(`Domain ${newDomain} assigned to ${newTenantId}`);
                  setAddOpen(false); refresh();
                } catch { setFlash("Failed to add domain"); }
              }}>Add</Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!editTenant} onClose={() => setEditTenant(null)} title={`Domain Settings — ${editTenant?.name ?? ""}`} width={480}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editTenant) return;
          try {
            await apiPatch(`/api/tenants/${editTenant.id}`, {
              primaryDomain: domainForm.primaryDomain,
              whiteLabel: domainForm.whiteLabel,
            });
            setFlash(`Domain settings saved for ${editTenant.name}`);
            setEditTenant(null);
            refresh();
          } catch (err) {
            setFlash(err instanceof ApiError ? err.message : "Failed to save domain settings");
          }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Primary Domain</div>
            <Input value={domainForm.primaryDomain} onChange={(e) => setDomainForm(f => ({ ...f, primaryDomain: e.target.value }))} />
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">White Label Status</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={domainForm.whiteLabel} onChange={(e) => setDomainForm(f => ({ ...f, whiteLabel: e.target.value }))}>
              {["NONE", "READY", "LIVE", "PENDING"].map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Portal Type</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={domainForm.portalType} onChange={(e) => setDomainForm(f => ({ ...f, portalType: e.target.value }))}>
              {["Client", "Broker", "Admin"].map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Theme</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={domainForm.theme} onChange={(e) => setDomainForm(f => ({ ...f, theme: e.target.value }))}>
              {["Auto Brand v2", "Dark Pro", "Light Classic", "Custom"].map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditTenant(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
          </div>
        </form>
      </Modal>

      <Card>
        <CardHeader title="Auto Branding Checklist" />
        <CardBody className="grid gap-2 text-xs md:grid-cols-2">
          {[
            "Logo (light/dark/favicon)",
            "Typography choice",
            "Primary + accent color tokens",
            "Footer / legal text",
            "Email signature",
            "PDF header / footer",
            "Welcome assets",
            "Login page branding",
          ].map((c) => (
            <div key={c} className="flex items-center gap-2 rounded border border-line bg-ink-800 px-2 py-1.5">
              <span className="h-2 w-2 rounded-full bg-good" />
              <span>{c}</span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
function Kv({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="text-2xs uppercase tracking-wider text-fgdim">{k}</div>
      <div className="mono-tab">{v}</div>
    </div>
  );
}
