"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { normalizeAccountRows, safeLabel } from "@/lib/account-options";
import { ArrowRightLeft } from "lucide-react";

type AcctLite = { id: string; currency: string; balance: number; type?: string | null };

export default function Page() {
  const [accts, setAccts] = React.useState<AcctLite[]>([]);
  const [fromId, setFromId] = React.useState("");
  const [toId, setToId] = React.useState("");
  const [amount, setAmount] = React.useState("250");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const accountRows = React.useMemo(
    () => normalizeAccountRows(accts, (a) => a.id, (a) => [a.currency, a.type]),
    [accts]
  );

  React.useEffect(() => {
    apiGet<AcctLite[]>("/api/accounts")
      .then((rows) => {
        const list = rows ?? [];
        setAccts(list);
        const validIds = normalizeAccountRows(list, (x) => x.id, (x) => [x.currency, x.type])
          .filter((x) => x.hasValidId)
          .map((x) => x.value);
        setFromId(validIds[0] ?? "");
        setToId(validIds[1] ?? "");
      })
      .catch(() => {
        setAccts([]);
      });
  }, []);

  const from = accts.find((a) => a.id === fromId);
  const to = accts.find((a) => a.id === toId);

  async function submit() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const res = await apiPost<{ status: string }>("/api/money/transfers", {
        fromAccountId: fromId,
        toAccountId: toId,
        amount: Number(amount),
      });
      setMsg(res.status === "APPROVED"
        ? "Transfer settled instantly (same-owner transfer)"
        : "Transfer submitted · pending broker review");
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  const sameCcy = from && to && from.currency === to.currency;
  const different = fromId && toId && fromId !== toId;
  const enoughBal = from ? Number(from.balance) >= Number(amount || 0) : false;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Funds", "Transfer"]} title="Internal Transfer" />
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Accounts" right={<Badge tone={sameCcy ? "brand" : "warn"}>{sameCcy ? "Same currency" : "FX not supported"}</Badge>} />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-[1fr,auto,1fr] items-end gap-2">
              <label className="block">
                <span className="text-2xs uppercase tracking-wider text-fgdim">From</span>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="mono-tab mt-1 h-8 w-full rounded border border-line bg-ink-700 px-2 text-xs focus:outline-none"
                >
                  {accountRows.map((row) => (
                    <option key={`from:${row.key}`} value={row.value} disabled={!row.hasValidId}>
                      {row.displayId} · {safeLabel(row.account.currency, "USD")} · {Number(row.account.balance).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              <div className="mb-2 flex items-center justify-center"><ArrowRightLeft className="h-4 w-4 text-fgdim" /></div>
              <label className="block">
                <span className="text-2xs uppercase tracking-wider text-fgdim">To</span>
                <select
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="mono-tab mt-1 h-8 w-full rounded border border-line bg-ink-700 px-2 text-xs focus:outline-none"
                >
                  {accountRows.map((row) => (
                    <option key={`to:${row.key}`} value={row.value} disabled={!row.hasValidId}>
                      {row.displayId} · {safeLabel(row.account.currency, "USD")}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Amount</span>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="mono-tab mt-1" />
            </label>

            {msg && <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2 text-2xs text-emerald-300">{msg}</div>}
            {err && <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-2xs text-rose-300">{err}</div>}

            <div className="flex justify-end">
              <Button variant="brand" size="md" onClick={submit} disabled={busy || !different || !sameCcy || !enoughBal}>
                {busy ? "Submitting…" : "Submit Transfer"}
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Summary" />
          <CardBody className="space-y-2 text-xs">
            <Row k="From" v={fromId || "—"} />
            <Row k="To"   v={toId || "—"} />
            <Row k="Amount" v={Number(amount || 0).toLocaleString()} />
            <Row k="Currency" v={from?.currency ?? "—"} />
            <div className="border-t border-line pt-2 text-2xs text-fgdim">
              Same-owner transfers settle instantly. Transfers to other clients require broker approval.
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
