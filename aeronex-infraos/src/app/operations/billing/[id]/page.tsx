"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
import { Download } from "lucide-react";

type Invoice = {
  id: string; tenantId: string; period: string;
  amount: number | string; payment: string;
  dueAt: string; paidAt: string | null; createdAt: string;
  tenant?: { id: string; name: string; region: string } | null;
};

function tone(p: string): "good" | "warn" | "bad" | "neutral" {
  if (p === "PAID") return "good";
  if (p === "DUE_SOON" || p === "GRACE") return "warn";
  if (p === "CANCELED") return "neutral";
  return "bad";
}

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [inv, setInv] = React.useState<Invoice | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    apiGet<Invoice>(`/api/invoices/${id}`).then(setInv).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);
  React.useEffect(load, [load]);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3000); return () => clearTimeout(t); } }, [flash]);

  const exportInvoice = () => {
    if (!inv) return;
    const amt = Number(inv.amount);
    const lines = [
      "AERONEX — INVOICE",
      "═".repeat(48),
      "",
      `Invoice ID:     ${inv.id}`,
      `Tenant:         ${inv.tenant?.name ?? inv.tenantId} (${inv.tenantId})`,
      `Region:         ${inv.tenant?.region ?? "—"}`,
      `Period:         ${inv.period}`,
      `Amount:         $${amt.toLocaleString()}`,
      `Status:         ${inv.payment.replace("_", " ")}`,
      `Due Date:       ${new Date(inv.dueAt).toLocaleDateString()}`,
      `Paid Date:      ${inv.paidAt ? new Date(inv.paidAt).toLocaleDateString() : "—"}`,
      `Created:        ${new Date(inv.createdAt).toLocaleString()}`,
      "",
      "═".repeat(48),
      `Generated:      ${new Date().toISOString().slice(0, 19).replace("T", " ")}`,
      `Source:         AeroNex InfraOS · Billing & Invoicing`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${inv.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setFlash(`Exported ${inv.id}`);
  };

  if (err && !inv) return <div className="p-4 text-bad">{err}</div>;
  if (!inv) return <div className="p-4 text-fgdim">Loading…</div>;

  const amount = Number(inv.amount);

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Operations", "Billing & Invoicing", inv.id]}
        title={`Invoice · ${inv.id}`}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={async () => {
              try {
                const res = await apiPatch<{ message: string }>(`/api/invoices/${inv.id}`, { action: "send_link" });
                setFlash(res.message); load();
              } catch { setFlash("Failed to send link"); }
            }}>Send Link</Button>
            <Button size="sm" variant="outline" onClick={async () => {
              try {
                const res = await apiPatch<{ message: string }>(`/api/invoices/${inv.id}`, { action: "retry" });
                setFlash(res.message); load();
              } catch { setFlash("Retry failed"); }
            }}>Retry Charge</Button>
            <Button size="sm" variant="outline" onClick={exportInvoice}><Download className="mr-1 h-3 w-3" />Export</Button>
            <Button size="sm" variant="outline" onClick={() => router.back()}>Back</Button>
          </div>
        }
      />

      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={tone(inv.payment)}>{inv.payment.replace("_", " ")}</Badge>} />
        <Stat label="Amount" value={`$${amount.toLocaleString()}`} />
        <Stat label="Period" value={inv.period} />
        <Stat label="Due" value={new Date(inv.dueAt).toLocaleDateString()} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Invoice" />
          <CardBody className="text-xs">
            <Row k="Invoice ID" v={inv.id} />
            <Row k="Tenant" v={<Link className="text-brand-400 hover:underline" href={`/tenants/${inv.tenantId}`}>{inv.tenant?.name ?? inv.tenantId}</Link>} />
            <Row k="Region" v={inv.tenant?.region ?? "—"} />
            <Row k="Period" v={inv.period} />
            <Row k="Amount" v={`$${amount.toLocaleString()}`} />
            <Row k="Created" v={new Date(inv.createdAt).toLocaleString()} />
            <Row k="Due" v={new Date(inv.dueAt).toLocaleString()} />
            <Row k="Paid" v={inv.paidAt ? new Date(inv.paidAt).toLocaleString() : "—"} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Next Steps" subtitle="Provider-side billing workflow" />
          <CardBody className="text-xs text-fgdim">
            <ol className="list-inside list-decimal space-y-1">
              <li>If overdue, trigger retry charge against the tenant payment method on file.</li>
              <li>If unpaid past grace, open Tenant Workspace → Commercial and consider SUSPEND_BILLING.</li>
              <li>Record a collections note in the audit trail with rationale.</li>
              <li>Send a direct payment link to the broker admin email.</li>
            </ol>
          </CardBody>
        </Card>
      </div>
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
