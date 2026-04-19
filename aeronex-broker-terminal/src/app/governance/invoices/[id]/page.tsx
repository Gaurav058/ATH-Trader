"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Invoice = {
  id: string; tenantId: string; period: string;
  amount: number; currency: string; status: string;
  issuedAt: string; dueDate: string; paidAt: string | null;
};

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [inv, setInv] = React.useState<Invoice | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Invoice>(`/api/invoices/${id}`).then(setInv).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!inv) return <div className="p-4 text-fgdim">Loading\u2026</div>;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Governance", "Invoices", inv.id.slice(0, 12)]}
        title={`Invoice ${inv.id.slice(0, 12)}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <Card>
        <CardHeader title="Invoice Details" right={<Badge tone={inv.status === "PAID" ? "good" : inv.status === "OVERDUE" ? "bad" : "warn"}>{inv.status}</Badge>} />
        <CardBody className="text-xs">
          <Row k="Invoice ID" v={inv.id} />
          <Row k="Tenant" v={inv.tenantId} />
          <Row k="Period" v={inv.period} />
          <Row k="Amount" v={`${inv.currency} ${inv.amount.toLocaleString()}`} />
          <Row k="Issued" v={inv.issuedAt?.replace("T", " ").slice(0, 16)} />
          <Row k="Due" v={inv.dueDate?.replace("T", " ").slice(0, 10)} />
          <Row k="Paid" v={inv.paidAt ? inv.paidAt.replace("T", " ").slice(0, 16) : "\u2014"} />
        </CardBody>
      </Card>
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
