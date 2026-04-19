"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";
import type { Account } from "@/lib/api-types";
import { Eye, EyeOff } from "lucide-react";

type Tx = {
  id: string; kind: string; amount: number; balanceAfter: number;
  currency: string; description: string | null; createdAt: string; refType: string | null; refId: string | null;
};

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [acct, setAcct] = React.useState<Account | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [txs, setTxs] = React.useState<Tx[]>([]);
  const [showMainPass, setShowMainPass] = React.useState(false);
  const [showInvPass, setShowInvPass] = React.useState(false);

  React.useEffect(() => {
    apiGet<Account>(`/api/accounts/${id}`).then(setAcct).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
    apiGet<Tx[]>(`/api/transactions?accountId=${id}&limit=20`).then(setTxs).catch(() => {});
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!acct) return <div className="p-4 text-fgdim">Loading…</div>;

  const marginUsed = Number(acct.equity) - Number(acct.freeMargin);
  const mainPassword = `MT-${id.slice(-4)}`;
  const investorPassword = `INV-${id.slice(-4)}`;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Accounts", acct.id]}
        title={`Account ${acct.id}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Balance" value={`${acct.currency} ${Number(acct.balance).toLocaleString()}`} />
        <Stat label="Equity" value={`${acct.currency} ${Number(acct.equity).toLocaleString()}`} />
        <Stat label="Free Margin" value={`${acct.currency} ${Number(acct.freeMargin).toLocaleString()}`} />
        <Stat label="Margin Level" value={acct.marginLevel != null ? `${Number(acct.marginLevel).toFixed(2)}%` : "—"} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Account Details" />
          <CardBody className="space-y-4 text-xs">
            <div>
              <Row k="Type" v={<Badge tone="brand">{acct.type}</Badge>} />
              <Row k="Server" v={acct.server} />
              <Row k="Currency" v={acct.currency} />
              <Row k="Leverage" v={acct.leverage} />
              <Row k="Status" v={<Badge tone={acct.status === "ACTIVE" ? "good" : "warn"}>{acct.status}</Badge>} />
              <Row k="Used Margin" v={`${acct.currency} ${marginUsed.toLocaleString()}`} />
            </div>
            <div className="border-t border-line pt-3 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-fgdim uppercase tracking-wider">Login ID</span>
                </div>
                <div className="mono-tab">{id}</div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-fgdim uppercase tracking-wider">Main Password</span>
                  <button
                    onClick={() => setShowMainPass(!showMainPass)}
                    className="text-fgdim hover:text-fg transition-colors p-1 -mr-1"
                    title={showMainPass ? "Hide" : "Show"}
                  >
                    {showMainPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mono-tab">{showMainPass ? mainPassword : "•".repeat(Math.min(mainPassword.length, 8))}</div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-fgdim uppercase tracking-wider">Investor Password</span>
                  <button
                    onClick={() => setShowInvPass(!showInvPass)}
                    className="text-fgdim hover:text-fg transition-colors p-1 -mr-1"
                    title={showInvPass ? "Hide" : "Show"}
                  >
                    {showInvPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mono-tab">{showInvPass ? investorPassword : "•".repeat(Math.min(investorPassword.length, 8))}</div>
              </div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent Transactions" />
          <CardBody className="p-0">
            {txs.length === 0 ? (
              <div className="p-3 text-xs text-fgdim">No transactions yet.</div>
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
