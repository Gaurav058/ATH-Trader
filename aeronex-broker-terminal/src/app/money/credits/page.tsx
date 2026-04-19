"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";

type Tx = {
  id: string; accountId: string; kind: "CREDIT_ADJUSTMENT" | "BONUS";
  amount: number; balanceAfter: number; description: string | null; createdAt: string;
};

export default function Page() {
  const [txs, setTxs] = React.useState<Tx[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [accountId, setAccountId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [kind, setKind] = React.useState<"CREDIT_ADJUSTMENT" | "BONUS">("CREDIT_ADJUSTMENT");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);

  const load = React.useCallback(() => {
    apiGet<Tx[]>("/api/money/credits").then(setTxs).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      await apiPost("/api/money/credits", {
        accountId: accountId.trim(),
        amount: Number(amount),
        kind,
        reason: reason.trim(),
      });
      setAccountId(""); setAmount(""); setReason(""); setConfirming(false);
      load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Submit failed");
    } finally { setBusy(false); }
  };

  const canSubmit = accountId.trim() && amount && Number(amount) !== 0 && reason.trim().length >= 6;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Money", "Credit / Bonus"]} title="Credit / Bonus Adjustments" actions={<Badge tone="bad">CRIT audit · 2-sign policy</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <Card>
        <CardHeader title="New Adjustment" subtitle="Every write is CRIT-audited · reason must be ≥ 6 chars" />
        <CardBody className="p-3 grid grid-cols-4 gap-2">
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Account ID</div>
            <Input value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder="ACC-100045" />
          </div>
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Kind</div>
            <select className="h-8 w-full rounded border border-line bg-ink-900 px-2 text-xs" value={kind} onChange={(e) => setKind(e.target.value as "CREDIT_ADJUSTMENT" | "BONUS")}>
              <option value="CREDIT_ADJUSTMENT">CREDIT_ADJUSTMENT</option>
              <option value="BONUS">BONUS</option>
            </select>
          </div>
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Amount (signed USD)</div>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100 or -50" type="number" />
          </div>
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Reason</div>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Goodwill refund · promo credit · …" />
          </div>
          <div className="col-span-4 flex gap-2 justify-end">
            {!confirming ? (
              <Button onClick={() => setConfirming(true)} disabled={!canSubmit}>Review</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
                <Button onClick={submit} disabled={busy}>Confirm {kind === "BONUS" ? "BONUS" : "CREDIT"} · {amount} USD</Button>
              </>
            )}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent Adjustments" subtitle="Full credit + bonus ledger for this tenant" />
        <CardBody className="p-0">
          {txs === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : txs.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No adjustments yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">When</th><th className="p-2 text-left">Account</th><th className="p-2 text-left">Kind</th><th className="p-2 text-right">Amount</th><th className="p-2 text-right">Balance After</th><th className="p-2 text-left">Description</th></tr>
              </thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.id} className="border-b border-line last:border-none">
                    <td className="p-2 mono-tab text-fgdim">{new Date(t.createdAt).toLocaleString()}</td>
                    <td className="p-2 mono-tab"><Link href={`/accounts/${t.accountId}`} className="text-brand-400 hover:underline">{t.accountId}</Link></td>
                    <td className="p-2"><Badge tone={t.kind === "BONUS" ? "warn" : "info"}>{t.kind}</Badge></td>
                    <td className={`p-2 mono-tab text-right ${Number(t.amount) >= 0 ? "text-good" : "text-bad"}`}>{Number(t.amount).toFixed(2)}</td>
                    <td className="p-2 mono-tab text-right">{Number(t.balanceAfter).toFixed(2)}</td>
                    <td className="p-2 text-fgdim">{t.description ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
