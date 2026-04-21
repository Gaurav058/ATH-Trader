"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, ApiError, getCsrfToken } from "@/lib/api-client";
import { firstValidAccountId, normalizeAccountRows, safeLabel } from "@/lib/account-options";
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
  const [proofFile, setProofFile] = React.useState<File | null>(null);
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
      const deposit = await apiPost<{ id: string }>("/api/money/deposits", {
        accountId,
        amount: Number(amount),
        method,
        reference: reference || undefined,
      });

      // Upload proof-of-payment if provided
      let proofWarning = "";
      if (proofFile && deposit?.id) {
        try {
          const formData = new FormData();
          formData.append("file", proofFile);
          formData.append("depositId", deposit.id);
          const uploadRes = await fetch("/api/uploads", {
            method: "POST",
            credentials: "include",
            headers: { "x-csrf-token": getCsrfToken() || "" },
            body: formData,
          });
          if (!uploadRes.ok) {
            proofWarning = " ⚠ Proof upload failed — please re-upload or contact support.";
          }
        } catch {
          proofWarning = " ⚠ Proof upload failed — please re-upload or contact support.";
        }
      }

      if (proofWarning) {
        setMsg(`Deposit request submitted · ${amount} to ${accountId}`);
        setErr(proofWarning.trim());
      } else {
        setMsg(`Deposit request submitted · ${amount} to ${accountId}`);
      }
      setReference("");
      setProofFile(null);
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
                  {accountRows.map((row) => (
                    <option key={row.key} value={row.value} disabled={!row.hasValidId}>
                      {row.displayId} · {safeLabel(row.account.type, "LIVE")} · {safeLabel(row.account.currency, "USD")}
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
              <span className="text-2xs uppercase tracking-wider text-fgdim">Reference (optional)</span>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} className="mono-tab mt-1" placeholder="Wire ref, card last-4, txn hash…" />
            </label>

            <div>
              <span className="text-2xs uppercase tracking-wider text-fgdim">Proof of Payment (optional)</span>
              <div className="mt-1 flex items-center gap-2">
                <label className="flex-1 cursor-pointer rounded border border-dashed border-line bg-ink-800 p-3 text-center text-xs text-fgdim hover:border-brand-400 hover:text-fg transition-colors">
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    className="hidden"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  />
                  {proofFile ? (
                    <span className="text-brand-400">{proofFile.name} ({(proofFile.size / 1024).toFixed(0)} KB)</span>
                  ) : (
                    <span>Click to upload bank receipt, screenshot, or transaction proof</span>
                  )}
                </label>
                {proofFile && (
                  <button onClick={() => setProofFile(null)} className="text-2xs text-fgdim hover:text-bad">Remove</button>
                )}
              </div>
              <div className="text-2xs text-fgdim mt-1">Accepted: JPG, PNG, WebP, PDF (max 10MB)</div>
            </div>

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
