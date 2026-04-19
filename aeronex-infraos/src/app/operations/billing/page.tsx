"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { invoices as mockInvoices } from "@/lib/mock-data";
import type { Invoice } from "@/types";
import { Receipt, RefreshCcw, Send, Download } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { apiPatch, apiPost } from "@/lib/api-client";
import { toInvoice } from "@/lib/adapters";
import type { Invoice as ApiInvoice } from "@/lib/api-types";
import Link from "next/link";

export default function Page() {
  const { data, refresh } = useApi<ApiInvoice[]>("/api/invoices");
  const invoices: Invoice[] = data ? data.map(toInvoice) : mockInvoices;
  const [flash, setFlash] = React.useState<string | null>(null);
  const [cycling, setCycling] = React.useState(false);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);

  const downloadFile = (content: string, filename: string, mime = "text/csv") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const header = ["Invoice", "Tenant", "Period", "Amount", "Status", "Due", "Paid"];
    const rows = invoices.map((i) => [
      i.id, i.tenantId, i.period, i.amount, i.payment, i.dueAt, i.paidAt ?? "",
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadFile(csv, `invoices-${new Date().toISOString().slice(0, 10)}.csv`);
    setFlash("Invoices exported to CSV");
  };

  const exportInvoice = (inv: Invoice) => {
    const lines = [
      "AERONEX — INVOICE",
      "═".repeat(48),
      "",
      `Invoice ID:     ${inv.id}`,
      `Tenant:         ${inv.broker} (${inv.tenantId})`,
      `Period:         ${inv.period}`,
      `Amount:         $${inv.amount.toLocaleString()}`,
      `Status:         ${inv.payment.replace("_", " ")}`,
      `Due Date:       ${inv.dueAt}`,
      `Paid Date:      ${inv.paidAt ?? "—"}`,
      "",
      "═".repeat(48),
      `Generated:      ${new Date().toISOString().slice(0, 19).replace("T", " ")}`,
      `Source:         AeroNex InfraOS · Billing & Invoicing`,
    ];
    downloadFile(lines.join("\n"), `${inv.id}.txt`, "text/plain");
    setFlash(`Exported ${inv.id}`);
  };
  const columns: Column<Invoice>[] = [
    { key: "id",      header: "Invoice", render: (i) => <Link href={`/operations/billing/${i.id}`} className="mono-tab text-brand-400 hover:underline">{i.id}</Link> },
    { key: "broker",  header: "Broker",  render: (i) => <div><div className="font-medium">{i.broker}</div><div className="text-2xs text-fgdim">{i.tenantId}</div></div> },
    { key: "period",  header: "Period",  render: (i) => <span className="mono-tab">{i.period}</span> },
    { key: "amount",  header: "Amount",  align: "right", render: (i) => <span className="mono-tab">${i.amount.toLocaleString()}</span> },
    { key: "payment", header: "Status",  render: (i) => <Badge tone={tone(i.payment)}>{i.payment.replace("_"," ")}</Badge> },
    { key: "due",     header: "Due",     render: (i) => <span className="mono-tab text-2xs">{i.dueAt}</span> },
    { key: "paid",    header: "Paid",    render: (i) => <span className="mono-tab text-2xs">{i.paidAt ?? "—"}</span> },
    { key: "actions", header: "Actions", render: (i) => (
      <div className="flex gap-1">
        <Button size="sm" variant="outline" onClick={async () => {
          setFlash(`Retrying payment for ${i.id}…`);
          try {
            const res = await apiPatch<{ message: string }>(`/api/invoices/${i.id}`, { action: "retry" });
            setFlash(res.message); refresh();
          } catch { setFlash(`Retry failed for ${i.id}`); }
        }}><RefreshCcw className="mr-1 h-3 w-3" />Retry</Button>
        <Button size="sm" variant="outline" onClick={async () => {
          try {
            const res = await apiPatch<{ message: string }>(`/api/invoices/${i.id}`, { action: "send_link" });
            setFlash(res.message);
          } catch { setFlash(`Failed to send link for ${i.id}`); }
        }}><Send className="mr-1 h-3 w-3" />Link</Button>
        <Button size="sm" variant="outline" onClick={() => exportInvoice(i)}>
          <Download className="mr-1 h-3 w-3" />Export
        </Button>
      </div>
    )},
  ];

  const totals = {
    outstanding: invoices.filter(i => i.payment !== "PAID").reduce((s,i) => s+i.amount, 0),
    overdue: invoices.filter(i => i.payment === "OVERDUE" || i.payment === "SUSPENDED_BILLING").reduce((s,i) => s+i.amount, 0),
    paidMTD: invoices.filter(i => i.payment === "PAID").reduce((s,i) => s+i.amount, 0),
  };

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Operations","Billing & Invoicing"]}
        title="Billing & Invoicing"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={exportCSV}><Download className="mr-1 h-3 w-3" /> Export CSV</Button>
            <Button size="sm" variant="brand" disabled={cycling} onClick={async () => {
              setCycling(true); setFlash("Invoice cycle started…");
              try {
                const res = await apiPost<{ message: string }>("/api/invoices", {});
                setFlash(res.message); refresh();
              } catch { setFlash("Invoice cycle failed"); }
              finally { setCycling(false); }
            }}><Receipt className="mr-1 h-3 w-3" /> {cycling ? "Running…" : "Run Invoice Cycle"}</Button>
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-4">
        <Tile label="Outstanding" value={`$${totals.outstanding.toLocaleString()}`} tone="warn" />
        <Tile label="Overdue"     value={`$${totals.overdue.toLocaleString()}`} tone="bad" />
        <Tile label="Paid MTD"    value={`$${totals.paidMTD.toLocaleString()}`} tone="good" />
        <Tile label="Invoice Jobs" value="RUNNING" tone="good" />
      </div>

      <Card>
        <CardHeader title="Invoices" right={<Badge tone="info">Source of truth — do not merge with Quick Actions</Badge>} />
        <CardBody>
          <DataGrid rows={invoices} columns={columns} />
        </CardBody>
      </Card>
    </div>
  );
}

function tone(p: string): "good"|"warn"|"bad" {
  if (p === "PAID") return "good";
  if (p === "DUE_SOON" || p === "GRACE") return "warn";
  return "bad";
}
function Tile({ label, value, tone }: { label: string; value: string; tone?: "good"|"warn"|"bad" }) {
  return (
    <Card>
      <CardBody className="flex items-center justify-between">
        <div>
          <div className="text-2xs uppercase tracking-wider text-fgdim">{label}</div>
          <div className="mono-tab text-xl">{value}</div>
        </div>
        {tone && <Badge tone={tone}>{tone.toUpperCase()}</Badge>}
      </CardBody>
    </Card>
  );
}
