"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { firstValidAccountId, normalizeAccountRows, safeLabel } from "@/lib/account-options";
import { ShieldAlert, Landmark, CreditCard, Bitcoin } from "lucide-react";
import { cn } from "@/lib/cn";

const METHODS = [
  { id: "WIRE",   label: "Bank Wire",    icon: Landmark,   eta: "1–3 business days", fee: "No fee" },
  { id: "CARD",   label: "Back to Card", icon: CreditCard, eta: "Instant",           fee: "1.0%" },
  { id: "CRYPTO", label: "Crypto (USDT)", icon: Bitcoin,   eta: "~30 min",           fee: "Network only" },
] as const;

type AcctLite = { id: string; currency: string; balance: number; type?: string | null };

export default function Page() {
  const [method, setMethod] = React.useState<typeof METHODS[number]["id"]>("WIRE");
  const [amount, setAmount] = React.useState("500");
  const [destination, setDestination] = React.useState("");
  const [accts, setAccts] = React.useState<AcctLite[]>([]);
  const [accountId, setAccountId] = React.useState<string>("");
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
        setAccountId(firstValidAccountId(list, (x) => x.id));
      })
      .catch(() => {
        setAccts([]);
        setAccountId("");
      });
  }, []);

  async function submit() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      await apiPost("/api/money/withdrawals", {
        accountId,
        amount: Number(amount),
        method,
        destination: destination.trim(),
      });
      setMsg(`Withdrawal submitted · pending broker review`);
      setDestination("");
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  const acct = accts.find((a) => a.id === accountId);
  const m = METHODS.find((x) => x.id === method)!;
  const destHint =
    method === "WIRE"   ? "IBAN / SWIFT or bank account identifier" :
    method === "CARD"   ? "Card last 4 digits (funds return to source card)" :
                          "Crypto wallet address";

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Funds", "Withdraw"]} title="Withdraw" />
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Method" />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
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
                <span className="text-2xs uppercase tracking-wider text-fgdim">Source account</span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="mono-tab mt-1 h-7 w-full rounded border border-line bg-ink-700 px-2 text-xs focus:outline-none"
                >
                  {accountRows.map((row) => (
                    <option key={row.key} value={row.value} disabled={!row.hasValidId}>
                      {row.displayId} · {safeLabel(row.account.currency, "USD")} · Bal {Number(row.account.balance).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-2xs uppercase tracking-wider text-fgdim">Amount</span>
                <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="mono-tab mt-1" />
              </label>
            </div>

            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Destination</span>
              <Input value={destination} onChange={(e) => setDestination(e.target.value)} className="mono-tab mt-1" placeholder={destHint} />
            </label>

            <div className="rounded border border-warn/30 bg-warn/5 p-2 text-2xs text-warn">
              <ShieldAlert className="mr-1 inline h-3 w-3" />
              Withdrawals are subject to risk review and AML checks. First-time destinations may require verification.
            </div>

            {msg && <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2 text-2xs text-emerald-300">{msg}</div>}
            {err && <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-2xs text-rose-300">{err}</div>}

            <div className="flex justify-end">
              <Button variant="brand" size="md" onClick={submit} disabled={busy || !accountId || !Number(amount) || destination.trim().length < 4}>
                {busy ? "Submitting…" : "Request Withdrawal"}
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Summary" right={<Badge tone="brand">Preview</Badge>} />
          <CardBody className="space-y-2 text-xs">
            <Row k="Method" v={m.label} />
            <Row k="Account" v={accountId || "—"} />
            <Row k="Balance" v={acct ? Number(acct.balance).toLocaleString() : "—"} />
            <Row k="Amount" v={Number(amount || 0).toLocaleString()} />
            <Row k="ETA" v={m.eta} />
            <div className="border-t border-line pt-2 text-2xs text-fgdim">
              Broker approval required before settlement.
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
