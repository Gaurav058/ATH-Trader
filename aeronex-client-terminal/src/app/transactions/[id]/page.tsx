"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Tx = {
  id: string; accountId: string; kind: string; amount: number; balanceAfter: number;
  currency: string; description: string | null; createdAt: string;
  refType: string | null; refId: string | null;
};

export default function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [tx, setTx] = React.useState<Tx | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Tx>(`/api/transactions/${id}`)
      .then(setTx)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!tx) return <div className="p-4 text-fgdim">Loading…</div>;

  const refLink = tx.refType === "Trade" && tx.refId ? `/orders/${tx.refId}` : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Funds", "Transactions", tx.id]}
        title={`Ledger Entry`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <Card>
        <CardHeader title={`${tx.kind} · ${tx.currency} ${Number(tx.amount).toFixed(2)}`} />
        <CardBody className="text-xs">
          <Row k="Entry ID" v={tx.id} />
          <Row k="Kind" v={<Badge tone="neutral">{tx.kind}</Badge>} />
          <Row k="Amount" v={<span className={Number(tx.amount) >= 0 ? "text-good" : "text-bad"}>{Number(tx.amount) >= 0 ? "+" : ""}{Number(tx.amount).toFixed(2)} {tx.currency}</span>} />
          <Row k="Balance After" v={`${tx.currency} ${Number(tx.balanceAfter).toFixed(2)}`} />
          <Row k="Account" v={<Link className="text-brand-400 hover:underline" href={`/accounts/${tx.accountId}`}>{tx.accountId}</Link>} />
          <Row k="Ref" v={refLink ? <Link className="text-brand-400 hover:underline" href={refLink}>{tx.refType} · {tx.refId}</Link> : (tx.refType ? `${tx.refType} · ${tx.refId ?? ""}` : "—")} />
          <Row k="Description" v={tx.description ?? "—"} />
          <Row k="Created" v={new Date(tx.createdAt).toLocaleString()} />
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
