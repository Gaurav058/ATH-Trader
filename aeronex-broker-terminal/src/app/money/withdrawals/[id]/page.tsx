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

type Withdrawal = {
  id: string; tenantId: string; accountId: string;
  amount: number; currency: string; method: string;
  destination: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELED" | "SETTLED" | "FAILED";
  submittedBy: string | null; reviewedBy: string | null; reviewedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  account?: { id: string; client: { id: string; code: string; name: string; email: string } | null };
};

export default function WithdrawalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [w, setW] = React.useState<Withdrawal | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const [bump, setBump] = React.useState(0);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    apiGet<Withdrawal>(`/api/money/withdrawals/${id}`).then(setW).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id, bump]);

  const act = async (action: "approve" | "reject" | "settle" | "fail" | "cancel") => {
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/money/withdrawals/${id}`, { action, reason: reason || undefined });
      setReason(""); setBump((b) => b + 1);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Patch failed"); }
    finally { setBusy(false); }
  };

  if (err && !w) return <div className="p-4 text-bad">{err}</div>;
  if (!w) return <div className="p-4 text-fgdim">Loading…</div>;

  const tone = w.status === "SETTLED" ? "good" : w.status === "PENDING" ? "warn" : w.status === "FAILED" || w.status === "REJECTED" ? "bad" : "neutral";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Money Ops", "Withdrawals", w.id]}
        title={`Withdrawal · ${w.currency} ${Number(w.amount).toFixed(2)}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={tone}>{w.status}</Badge>} />
        <Stat label="Amount" value={`${w.currency} ${Number(w.amount).toLocaleString()}`} />
        <Stat label="Method" value={<Badge tone="brand">{w.method}</Badge>} />
        <Stat label="Submitted" value={new Date(w.createdAt).toLocaleString()} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Withdrawal" />
          <CardBody className="text-xs">
            <Row k="ID" v={w.id} />
            <Row k="Destination" v={w.destination} />
            <Row k="Account" v={<Link className="text-brand-400 hover:underline" href={`/accounts/${w.accountId}`}>{w.accountId}</Link>} />
            <Row k="Client" v={w.account?.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${w.account.client.id}`}>{w.account.client.code} · {w.account.client.name}</Link> : "—"} />
            <Row k="Submitted by" v={w.submittedBy ?? "—"} />
            <Row k="Reviewed by" v={w.reviewedBy ?? "—"} />
            <Row k="Reviewed at" v={w.reviewedAt ? new Date(w.reviewedAt).toLocaleString() : "—"} />
            <Row k="Reject reason" v={w.rejectReason ?? "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Broker Actions" subtitle="All transitions are audited" />
          <CardBody className="space-y-2 text-xs">
            <Input placeholder="Reason (required for reject / fail)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {w.status === "PENDING" && <Button variant="brand" disabled={busy} onClick={() => act("approve")}>Approve</Button>}
              {w.status === "PENDING" && <Button variant="outline" disabled={busy || !reason} onClick={() => act("reject")}>Reject</Button>}
              {w.status === "PENDING" && <Button variant="outline" disabled={busy} onClick={() => act("cancel")}>Cancel</Button>}
              {w.status === "APPROVED" && <Button variant="brand" disabled={busy} onClick={() => act("settle")}>Mark Settled</Button>}
              {w.status === "APPROVED" && <Button variant="outline" disabled={busy || !reason} onClick={() => act("fail")}>Mark Failed</Button>}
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
