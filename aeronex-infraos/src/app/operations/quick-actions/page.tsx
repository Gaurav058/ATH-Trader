"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { apiPost } from "@/lib/api-client";
import type { Tenant } from "@/lib/api-types";
import {
  Power, EyeOff, Wrench, RefreshCcw, MailWarning, UserCog, RotateCw,
  ImageDown, Globe, Radio, Ban, Undo2, BellRing, AlertTriangle
} from "lucide-react";

const ACTIONS = [
  { id: "enable-tenant",    label: "Enable Tenant",           icon: Power,        tone: "good",  dangerous: false, reason: false },
  { id: "disable-tenant",   label: "Disable Tenant",          icon: EyeOff,       tone: "bad",   dangerous: true,  reason: true  },
  { id: "maintenance",      label: "Toggle Maintenance",      icon: Wrench,       tone: "warn",  dangerous: false, reason: true  },
  { id: "module-toggle",    label: "Enable / Disable Module", icon: RotateCw,     tone: "info",  dangerous: false, reason: true  },
  { id: "invoice-retry",    label: "Re-run Invoicing Job",    icon: RefreshCcw,   tone: "info",  dangerous: false, reason: false },
  { id: "payment-reminder", label: "Trigger Payment Reminder", icon: MailWarning, tone: "info",  dangerous: false, reason: false },
  { id: "onboarding-email", label: "Re-send Onboarding Email", icon: MailWarning, tone: "info",  dangerous: false, reason: false },
  { id: "rotate-support",   label: "Rotate Support Owner",    icon: UserCog,      tone: "info",  dangerous: false, reason: true  },
  { id: "resync",           label: "Re-sync Integration",     icon: RotateCw,     tone: "info",  dangerous: false, reason: false },
  { id: "refresh-brand",    label: "Refresh Branding Assets", icon: ImageDown,    tone: "info",  dangerous: false, reason: false },
  { id: "revalidate-domain",label: "Force Domain Revalidation", icon: Globe,      tone: "warn",  dangerous: false, reason: false },
  { id: "activate-backup",  label: "Activate Backup Feed",    icon: Radio,        tone: "warn",  dangerous: true,  reason: true  },
  { id: "suspend-billing",  label: "Suspend (Billing)",       icon: Ban,          tone: "bad",   dangerous: true,  reason: true  },
  { id: "restore",          label: "Restore from Restricted", icon: Undo2,        tone: "good",  dangerous: false, reason: true  },
  { id: "ack-incident",     label: "Acknowledge Incident",    icon: BellRing,     tone: "info",  dangerous: false, reason: false },
] as const;

export default function Page() {
  const { data: apiTenants } = useApi<Tenant[]>("/api/tenants");
  const tenants = apiTenants ?? [];
  const [sel, setSel] = React.useState<string>("");
  const [running, setRunning] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  // Set default selection once data loads
  React.useEffect(() => { if (!sel && tenants.length) setSel(tenants[0].id); }, [tenants, sel]);
  const [flash, setFlash] = React.useState<string | null>(null);

  async function run(id: string, dangerous: boolean, requiresReason: boolean) {
    if (dangerous && confirmId !== id) { setConfirmId(id); setReason(""); return; }
    setRunning(id); setConfirmId(null);
    try {
      const res = await apiPost<{ ok: boolean; message: string }>("/api/actions", {
        action: id,
        tenantId: sel,
        ...(requiresReason && reason ? { reason } : {}),
      });
      setFlash(res.message ?? `Action "${id}" executed on ${sel}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Action failed";
      setFlash(`Error: ${msg}`);
    } finally {
      setRunning(null);
      setReason("");
      setTimeout(() => setFlash(null), 4000);
    }
  }

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="rounded border border-good/40 bg-good/10 p-2 text-xs text-good">{flash}</div>}
      {confirmId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60">
          <div className="w-96 rounded border border-line bg-ink-800 p-4 shadow-2xl">
            <div className="text-sm font-semibold text-bad">Confirm Dangerous Action</div>
            <div className="mt-2 text-xs text-fgdim">You are about to run <strong>{confirmId}</strong> on <strong>{sel}</strong>. This action may be destructive.</div>
            {ACTIONS.find(a => a.id === confirmId)?.reason && (
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)…" className="mt-2 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
            )}
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setConfirmId(null)}>Cancel</Button>
              <Button size="sm" variant="danger" onClick={() => run(confirmId, true, !!ACTIONS.find(a => a.id === confirmId)?.reason)} disabled={!!ACTIONS.find(a => a.id === confirmId)?.reason && !reason.trim()}>Confirm & Run</Button>
            </div>
          </div>
        </div>
      )}
      <PageHeader
        crumbs={["Operations","Quick Actions Console"]}
        title="Quick Actions Console"
        actions={<Badge tone="bad">Permission-gated · Audit required</Badge>}
      />

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3">
          <span className="text-2xs uppercase tracking-wider text-fgdim">Target tenant</span>
          <select
            value={sel}
            onChange={(e) => setSel(e.target.value)}
            aria-label="Target tenant"
            title="Target tenant"
            className="mono-tab h-7 rounded border border-line bg-ink-800 px-2 text-xs focus:outline-none"
          >
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.name}</option>)}
          </select>
          <div className="ml-auto flex items-center gap-2 text-2xs text-fgdim">
            <AlertTriangle className="h-3 w-3 text-warn" />
            Dangerous actions require confirmation and reason.
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Available Actions" />
        <CardBody>
          <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-5">
            {ACTIONS.map((a) => {
              const Icon = a.icon;
              return (
                <div key={a.id}
                  className={`rounded border p-3 ${a.dangerous ? "border-bad/40 bg-bad/5" : "border-line bg-ink-800"}`}>
                  <div className="flex items-start justify-between">
                    <Icon className="h-4 w-4 text-brand-400" />
                    {a.dangerous && <Badge tone="bad">DANGEROUS</Badge>}
                  </div>
                  <div className="mt-2 text-xs font-medium">{a.label}</div>
                  <div className="mt-1 text-2xs text-fgdim">
                    {a.reason ? "Reason required · impact summary · audit" : "Confirmation · audit"}
                  </div>
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" variant={a.dangerous ? "outline" : "brand"} onClick={() => run(a.id, a.dangerous, a.reason)} disabled={running === a.id}>
                      {running === a.id ? "Running…" : "Run"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="AI Troubleshooting Assistant" right={<Badge tone="info">Support Copilot</Badge>} />
        <CardBody className="space-y-2 text-xs">
          <p className="text-fgdim">
            The InfraOS AI assistant summarizes issue patterns, suggests likely root causes, and drafts safe quick actions.
            It is a copilot — it never autonomously suspends tenants, mutates financial records, rotates secrets, or rewires infra.
          </p>
          <div className="rounded border border-info/30 bg-info/5 p-2 text-info text-2xs">
            <strong>Suggested:</strong> BRK-1003 feed failover has auto-activated; consider extending cooldown to 5m and notifying support engineer.
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
