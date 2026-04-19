"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";

type ClientLite = { id: string; code: string; name: string } | null;
type Transfer = {
  id: string; tenantId: string;
  fromAccountId: string; toAccountId: string;
  amount: number; currency: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELED";
  reviewedBy: string | null; reviewedAt: string | null;
  rejectReason: string | null; createdAt: string;
  fromAccount?: { id: string; client: ClientLite } | null;
  toAccount?:   { id: string; client: ClientLite } | null;
};

export default function TransferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [x, setX] = React.useState<Transfer | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const [bump, setBump] = React.useState(0);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    apiGet<Transfer>(`/api/money/transfers/${id}`).then(setX).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id, bump]);

  const act = async (action: "approve" | "reject" | "cancel") => {
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/money/transfers/${id}`, { action, reason: reason || undefined });
      setReason(""); setBump((b) => b + 1);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Patch failed"); }
    finally { setBusy(false); }
  };

  if (err && !x) return <div className="p-4 text-bad">{err}</div>;
  if (!x) return <div className="p-4 text-fgdim">Loading…</div>;

  const tone = x.status === "APPROVED" ? "good" : x.status === "PENDING" ? "warn" : x.status === "REJECTED" ? "bad" : "neutral";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Money Ops", "Transfers", x.id]}
        title={`Transfer · ${x.currency} ${Number(x.amount).toFixed(2)}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={tone}>{x.status}</Badge>} />
        <Stat label="Amount" value={`${x.currency} ${Number(x.amount).toLocaleString()}`} />
        <Stat label="From" value={<Link className="text-brand-400 hover:underline" href={`/accounts/${x.fromAccountId}`}>{x.fromAccountId}</Link>} />
        <Stat label="To" value={<Link className="text-brand-400 hover:underline" href={`/accounts/${x.toAccountId}`}>{x.toAccountId}</Link>} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Transfer" />
          <CardBody className="text-xs">
            <Row k="ID" v={x.id} />
            <Row k="Created" v={new Date(x.createdAt).toLocaleString()} />
            <Row k="From client" v={x.fromAccount?.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${x.fromAccount.client.id}`}>{x.fromAccount.client.code} · {x.fromAccount.client.name}</Link> : "—"} />
            <Row k="To client" v={x.toAccount?.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${x.toAccount.client.id}`}>{x.toAccount.client.code} · {x.toAccount.client.name}</Link> : "—"} />
            <Row k="Reviewed by" v={x.reviewedBy ?? "—"} />
            <Row k="Reviewed at" v={x.reviewedAt ? new Date(x.reviewedAt).toLocaleString() : "—"} />
            <Row k="Reject reason" v={x.rejectReason ?? "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Broker Actions" subtitle="Cross-client transfers require admin approval" />
          <CardBody className="space-y-2 text-xs">
            <Input placeholder="Reason (required for reject)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {x.status === "PENDING" && <Button variant="brand" disabled={busy} onClick={() => act("approve")}>Approve</Button>}
              {x.status === "PENDING" && <Button variant="outline" disabled={busy || !reason} onClick={() => act("reject")}>Reject</Button>}
              {x.status === "PENDING" && <Button variant="outline" disabled={busy} onClick={() => act("cancel")}>Cancel</Button>}
            </div>
            {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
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
