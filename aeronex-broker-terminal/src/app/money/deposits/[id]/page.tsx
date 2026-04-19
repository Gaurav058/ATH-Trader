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

type Deposit = {
  id: string; tenantId: string; accountId: string;
  amount: number; currency: string; method: string;
  reference: string | null; status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELED" | "SETTLED" | "FAILED";
  submittedBy: string | null; reviewedBy: string | null; reviewedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  account?: { id: string; client: { id: string; code: string; name: string; email: string } | null };
};

export default function DepositDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = React.useState<Deposit | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const [bump, setBump] = React.useState(0);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    apiGet<Deposit>(`/api/money/deposits/${id}`).then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id, bump]);

  const act = async (action: "approve" | "reject" | "settle" | "fail" | "cancel") => {
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/money/deposits/${id}`, { action, reason: reason || undefined });
      setReason(""); setBump((b) => b + 1);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Patch failed"); }
    finally { setBusy(false); }
  };

  if (err && !d) return <div className="p-4 text-bad">{err}</div>;
  if (!d) return <div className="p-4 text-fgdim">Loading…</div>;

  const tone = d.status === "SETTLED" ? "good" : d.status === "PENDING" ? "warn" : d.status === "FAILED" || d.status === "REJECTED" ? "bad" : "neutral";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Money Ops", "Deposits", d.id]}
        title={`Deposit · ${d.currency} ${Number(d.amount).toFixed(2)}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={tone}>{d.status}</Badge>} />
        <Stat label="Amount" value={`${d.currency} ${Number(d.amount).toLocaleString()}`} />
        <Stat label="Method" value={<Badge tone="brand">{d.method}</Badge>} />
        <Stat label="Submitted" value={new Date(d.createdAt).toLocaleString()} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Deposit" />
          <CardBody className="text-xs">
            <Row k="ID" v={d.id} />
            <Row k="Reference" v={d.reference ?? "—"} />
            <Row k="Account" v={<Link className="text-brand-400 hover:underline" href={`/accounts/${d.accountId}`}>{d.accountId}</Link>} />
            <Row k="Client" v={d.account?.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${d.account.client.id}`}>{d.account.client.code} · {d.account.client.name}</Link> : "—"} />
            <Row k="Submitted by" v={d.submittedBy ?? "—"} />
            <Row k="Reviewed by" v={d.reviewedBy ?? "—"} />
            <Row k="Reviewed at" v={d.reviewedAt ? new Date(d.reviewedAt).toLocaleString() : "—"} />
            <Row k="Reject reason" v={d.rejectReason ?? "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Broker Actions" subtitle="All transitions are audited" />
          <CardBody className="space-y-2 text-xs">
            <Input placeholder="Reason (required for reject / fail)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {d.status === "PENDING" && <Button variant="brand" disabled={busy} onClick={() => act("approve")}>Approve</Button>}
              {d.status === "PENDING" && <Button variant="outline" disabled={busy || !reason} onClick={() => act("reject")}>Reject</Button>}
              {d.status === "PENDING" && <Button variant="outline" disabled={busy} onClick={() => act("cancel")}>Cancel</Button>}
              {d.status === "APPROVED" && <Button variant="brand" disabled={busy} onClick={() => act("settle")}>Mark Settled</Button>}
              {d.status === "APPROVED" && <Button variant="outline" disabled={busy || !reason} onClick={() => act("fail")}>Mark Failed</Button>}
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
