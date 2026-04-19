"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { ShieldCheck, CreditCard, Banknote, Landmark, Bitcoin } from "lucide-react";
import { cn } from "@/lib/cn";

const METHODS = [
  { id: "WIRE",   label: "Bank Wire",          icon: Landmark,   eta: "1–3 business days", fee: "No fee" },
  { id: "CARD",   label: "Debit / Credit Card", icon: CreditCard, eta: "Instant",           fee: "1.5%" },
  { id: "CRYPTO", label: "Crypto (USDT)",      icon: Bitcoin,    eta: "10–30 min",         fee: "Network only" },
  { id: "INTERNAL", label: "Internal Credit",  icon: Banknote,   eta: "Instant",           fee: "Free" },
] as const;

type AcctLite = { id: string; currency: string; type?: string | null };

export default function Page() {
  const [method, setMethod] = React.useState<typeof METHODS[number]["id"]>("WIRE");
  const [amount, setAmount] = React.useState("1000");
  const [reference, setReference] = React.useState("");
  const [accts, setAccts] = React.useState<AcctLite[]>([]);
  const [accountId, setAccountId] = React.useState<string>("");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<AcctLite[]>("/api/accounts")
      .then((rows) => {
        const list = rows ?? [];
        setAccts(list);
        setAccountId(list[0]?.id ?? "");
      })
      .catch(() => {
        setAccts([]);
        setAccountId("");
      });
  }, []);

  async function submit() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      await apiPost("/api/money/deposits", {
        accountId,
        amount: Number(amount),
        method,
        reference: reference || undefined,
      });
      setMsg(`Deposit request submitted · ${amount} to ${accountId}`);
      setReference("");
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  const m = METHODS.find((x) => x.id === method)!;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Funds", "Deposit"]} title="Deposit" />
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Method" />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((x) => {
                const Icon = x.icon;
                const on = method === x.id;
                return (
                  <button
                    key={x.id}
                    onClick={() => setMethod(x.id)}
                    className={cn(
                      "flex items-start gap-3 rounded border p-3 text-left transition-colors",
                      on ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700"
                    )}
                  >
                    <Icon className="mt-0.5 h-5 w-5 text-brand-400" />
                    <div>
                      <div className="text-xs font-semibold">{x.label}</div>
                      <div className="text-2xs text-fgdim">{x.eta} · {x.fee}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <label className="block">
                <span className="text-2xs uppercase tracking-wider text-fgdim">Destination account</span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="mono-tab mt-1 h-7 w-full rounded border border-line bg-ink-700 px-2 text-xs focus:outline-none"
                >
                  {accts.map((a) => (
                    <option key={a.id} value={a.id}>{a.id} · {a.type ?? "LIVE"} · {a.currency}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-2xs uppercase tracking-wider text-fgdim">Amount</span>
                <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="mono-tab mt-1" />
              </label>
            </div>

            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Reference (optional)</span>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} className="mono-tab mt-1" placeholder="Wire ref, card last-4, txn hash…" />
            </label>

            <div className="rounded border border-info/30 bg-info/5 p-2 text-2xs text-info">
              <ShieldCheck className="mr-1 inline h-3 w-3" />
              Funds are protected in segregated accounts where regulatory rules apply.
            </div>

            {msg && <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2 text-2xs text-emerald-300">{msg}</div>}
            {err && <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-2xs text-rose-300">{err}</div>}

            <div className="flex justify-end">
              <Button variant="brand" size="md" onClick={submit} disabled={busy || !accountId || !Number(amount)}>
                {busy ? "Submitting…" : "Submit Deposit Request"}
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Summary" right={<Badge tone="brand">Preview</Badge>} />
          <CardBody className="space-y-2 text-xs">
            <Row k="Method" v={m.label} />
            <Row k="ETA" v={m.eta} />
            <Row k="Fee" v={m.fee} />
            <Row k="Amount" v={`${Number(amount || 0).toLocaleString()}`} />
            <Row k="Account" v={accountId || "—"} />
            <div className="border-t border-line pt-2 text-2xs text-fgdim">
              After submission, track status in Funds → History.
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
