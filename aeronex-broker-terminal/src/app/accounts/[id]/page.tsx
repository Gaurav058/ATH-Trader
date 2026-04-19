"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Eye, EyeOff, Copy } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";

type Account = {
  id: string; tenantId: string; clientId: string;
  type: string; server: string; currency: string; leverage: string;
  balance: number; equity: number; freeMargin: number; marginLevel: number | null;
  status: string; restriction: string | null;
  client?: { id: string; code: string; name: string; email: string; kyc?: string };
};

type Tx = {
  id: string; kind: string; amount: number; balanceAfter: number;
  currency: string; description: string | null; createdAt: string;
  refType: string | null; refId: string | null;
};

export default function AccountWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [a, setA] = React.useState<Account | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [txs, setTxs] = React.useState<Tx[]>([]);
  const [bump, setBump] = React.useState(0);
  const [kycDropdownOpen, setKycDropdownOpen] = React.useState(false);
  const [toast, setToast] = React.useState<{ msg: string; type: "good" | "bad" } | null>(null);
  const [showMain, setShowMain] = React.useState(false);
  const [showInvestor, setShowInvestor] = React.useState(false);
  const [copied, setCopied] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Account>(`/api/accounts/${id}`).then(setA).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
    apiGet<Tx[]>(`/api/transactions?accountId=${id}&limit=30`).then(setTxs).catch(() => {});
  }, [id, bump]);

  const patchStatus = async (status: string) => {
    try { await apiPatch(`/api/accounts/${id}`, { status }); setBump((b) => b + 1); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Patch failed"); }
  };

  const updateKyc = async (newKyc: string) => {
    if (!a?.client?.id) return;
    try {
      await apiPatch(`/api/clients/${a.client.id}`, { kyc: newKyc });
      setA({ ...a, client: { ...a.client, kyc: newKyc } });
      setKycDropdownOpen(false);
      setToast({ msg: `KYC status updated to ${newKyc}`, type: "good" });
      setTimeout(() => setToast(null), 3000);
    } catch (e) {
      setToast({ msg: e instanceof ApiError ? e.message : "Update failed", type: "bad" });
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!a) return <div className="p-4 text-fgdim">Loading…</div>;

  return (
    <div className="space-y-3 p-4">
      {toast && (
        <div className={`rounded p-2 text-xs text-center ${toast.type === "good" ? "bg-good/10 text-good" : "bg-bad/10 text-bad"}`}>
          {toast.msg}
        </div>
      )}
      <PageHeader
        crumbs={["Trading Accounts", a.id]}
        title={`Account ${a.id}`}
        actions={
          <>
            <Button variant="outline" onClick={() => router.back()}>Back</Button>
            {a.status === "ACTIVE" && <Button variant="outline" onClick={() => patchStatus("FROZEN")}>Freeze</Button>}
            {a.status === "FROZEN" && <Button variant="outline" onClick={() => patchStatus("ACTIVE")}>Unfreeze</Button>}
            {a.status !== "CLOSED" && <Button variant="outline" onClick={() => patchStatus("CLOSED")}>Close</Button>}
          </>
        }
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Balance" value={`${a.currency} ${Number(a.balance).toLocaleString()}`} />
        <Stat label="Equity" value={`${a.currency} ${Number(a.equity).toLocaleString()}`} />
        <Stat label="Free Margin" value={`${a.currency} ${Number(a.freeMargin).toLocaleString()}`} />
        <Stat label="Margin Level" value={a.marginLevel != null ? `${Number(a.marginLevel).toFixed(2)}%` : "—"} />
      </div>
      <Card>
        <CardHeader title="Credentials" />
        <CardBody className="space-y-4">
          <div className="rounded bg-warn/10 border border-warn/30 p-2 text-xs text-warn">
            Credentials are sensitive. Only reveal when necessary.
          </div>
          <CredentialRow
            label="Login ID"
            value={a.id}
            isVisible={true}
            onReveal={() => {}}
            onCopy={() => copyToClipboard(a.id, "Login ID")}
            isCopied={copied === "Login ID"}
          />
          <CredentialRow
            label="Main Password"
            value={`Pass-${a.id.slice(-6)}`}
            isVisible={showMain}
            onReveal={() => setShowMain(!showMain)}
            onCopy={() => copyToClipboard(`Pass-${a.id.slice(-6)}`, "Main Password")}
            isCopied={copied === "Main Password"}
          />
          <CredentialRow
            label="Investor Password"
            value={`Inv-${a.id.slice(-6)}`}
            isVisible={showInvestor}
            onReveal={() => setShowInvestor(!showInvestor)}
            onCopy={() => copyToClipboard(`Inv-${a.id.slice(-6)}`, "Investor Password")}
            isCopied={copied === "Investor Password"}
          />
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Account" />
          <CardBody className="text-xs">
            <Row k="Status" v={<Badge tone={a.status === "ACTIVE" ? "good" : "warn"}>{a.status}</Badge>} />
            <Row k="Type" v={<Badge tone="brand">{a.type}</Badge>} />
            <Row k="Server" v={a.server} />
            <Row k="Currency" v={a.currency} />
            <Row k="Leverage" v={a.leverage} />
            <Row k="Restriction" v={a.restriction ?? "—"} />
            <Row k="Client" v={a.client ? <Link className="text-brand-400 hover:underline" href={`/clients/${a.client.id}`}>{a.client.code} · {a.client.name}</Link> : "—"} />
            {a.client && (
              <div className="flex items-center justify-between border-b border-line py-1">
                <span className="text-fgdim">KYC Status</span>
                <div className="relative">
                  <button
                    onClick={() => setKycDropdownOpen(!kycDropdownOpen)}
                    className={`px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                      a.client.kyc === "FULL" ? "bg-good/20 text-good"
                        : a.client.kyc === "BASIC" ? "bg-warn/20 text-warn"
                        : a.client.kyc === "REJECTED" ? "bg-bad/20 text-bad"
                        : "bg-info/20 text-brand"
                    }`}
                  >
                    {a.client.kyc ?? "NONE"}
                  </button>
                  {kycDropdownOpen && (
                    <div className="absolute right-0 mt-1 w-32 rounded border border-line bg-ink-900 shadow-lg z-10">
                      {["NONE", "PENDING", "BASIC", "FULL", "REJECTED"].map((status) => (
                        <button
                          key={status}
                          onClick={() => updateKyc(status)}
                          className="block w-full text-left px-3 py-2 text-xs hover:bg-ink-800 text-fg"
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent Transactions" subtitle={`${txs.length} entries`} />
          <CardBody className="p-0">
            {txs.length === 0 ? (
              <div className="p-3 text-xs text-fgdim">No transactions.</div>
            ) : (
              <table className="w-full text-xs">
                <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                  <tr><th className="p-2 text-left">When</th><th className="p-2 text-left">Kind</th><th className="p-2 text-right">Amount</th><th className="p-2 text-right">Balance</th></tr>
                </thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                      <td className="p-2">{new Date(t.createdAt).toLocaleString()}</td>
                      <td className="p-2"><Badge tone="neutral">{t.kind}</Badge></td>
                      <td className={`mono-tab p-2 text-right ${Number(t.amount) >= 0 ? "text-good" : "text-bad"}`}>
                        {Number(t.amount) >= 0 ? "+" : ""}{Number(t.amount).toFixed(2)}
                      </td>
                      <td className="mono-tab p-2 text-right">{Number(t.balanceAfter).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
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

function CredentialRow({
  label,
  value,
  isVisible,
  onReveal,
  onCopy,
  isCopied,
}: {
  label: string;
  value: string;
  isVisible: boolean;
  onReveal: () => void;
  onCopy: () => void;
  isCopied: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded border border-line/50 bg-ink-700 p-3">
      <div className="flex-1">
        <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
        <div className="mono-tab mt-1 text-sm text-fg font-mono">
          {label === "Login ID" ? value : isVisible ? value : "••••••••"}
        </div>
      </div>
      <div className="flex gap-1">
        {label !== "Login ID" && (
          <button
            onClick={onReveal}
            className="p-2 rounded hover:bg-ink-600 transition-colors text-fgdim hover:text-fg"
            title={isVisible ? "Hide" : "Show"}
          >
            {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
        <button
          onClick={onCopy}
          className={`p-2 rounded transition-colors ${
            isCopied ? "bg-good/20 text-good" : "hover:bg-ink-600 text-fgdim hover:text-fg"
          }`}
          title={isCopied ? "Copied!" : "Copy to clipboard"}
        >
          <Copy size={16} />
        </button>
      </div>
    </div>
  );
}
