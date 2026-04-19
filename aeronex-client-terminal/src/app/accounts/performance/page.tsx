"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Account = {
  id: string; client?: { id: string; name: string } | null;
  balance: number | string; equity: number | string;
  freeMargin: number | string | null; marginLevel: number | string | null;
  currency: string; leverage: string; status: string; environment: string;
};
type Trade = { id: string; pnl?: number | string | null; status: string; closedAt?: string | null };
type Tx = { id: string; kind: string; amount: number | string; currency: string; createdAt: string };
type FloatPayload = { totalPnl: number };

export default function Page() {
  const [accounts, setAccounts] = React.useState<Account[] | null>(null);
  const [closed, setClosed] = React.useState<Trade[] | null>(null);
  const [tx, setTx] = React.useState<Tx[] | null>(null);
  const [floating, setFloating] = React.useState<number | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Account[]>("/api/accounts").then(setAccounts).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
    apiGet<Trade[]>("/api/trades?status=CLOSED").then(setClosed).catch(() => {});
    apiGet<Tx[]>("/api/transactions").then(setTx).catch(() => {});
    apiGet<FloatPayload>("/api/trades/floating-pnl").then((r) => setFloating(r.totalPnl)).catch(() => {});
  }, []);

  const realised = closed?.reduce((s, t) => s + Number(t.pnl ?? 0), 0) ?? 0;
  const deposits = tx?.filter((t) => t.kind === "DEPOSIT").reduce((s, t) => s + Number(t.amount), 0) ?? 0;
  const withdrawals = tx?.filter((t) => t.kind === "WITHDRAWAL").reduce((s, t) => s + Number(t.amount), 0) ?? 0;
  const netDeposits = deposits + withdrawals; // withdrawals are negative in the ledger
  const wins = closed?.filter((t) => Number(t.pnl ?? 0) > 0).length ?? 0;
  const losses = closed?.filter((t) => Number(t.pnl ?? 0) < 0).length ?? 0;
  const totalClosed = wins + losses;
  const winRate = totalClosed > 0 ? Math.round((wins / totalClosed) * 100) : null;
  const totalEquity = accounts?.reduce((s, a) => s + Number(a.equity), 0) ?? 0;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Accounts", "Performance"]} title="Account Performance" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid grid-cols-4 gap-2">
        <Stat label="Total Equity" value={`$${totalEquity.toLocaleString()}`} />
        <Stat label="Realised P/L" value={<span className={realised >= 0 ? "text-good" : "text-bad"}>{realised >= 0 ? "+" : ""}${realised.toLocaleString()}</span>} />
        <Stat label="Floating P/L" value={floating == null ? "—" : <span className={floating >= 0 ? "text-good" : "text-bad"}>{floating >= 0 ? "+" : ""}${floating.toLocaleString()}</span>} />
        <Stat label="Net Deposits" value={`$${netDeposits.toLocaleString()}`} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Win / Loss" subtitle={totalClosed > 0 ? `${totalClosed} closed trades` : "No closed trades yet"} />
          <CardBody className="text-xs">
            <Row k="Closed trades" v={totalClosed} />
            <Row k="Winners" v={<span className="text-good">{wins}</span>} />
            <Row k="Losers" v={<span className="text-bad">{losses}</span>} />
            <Row k="Win rate" v={winRate == null ? "—" : `${winRate}%`} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Accounts" subtitle={accounts ? `${accounts.length} accounts` : "Loading…"} />
          <CardBody className="p-0">
            {accounts && accounts.length > 0 ? (
              <table className="w-full text-xs">
                <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                  <tr>
                    <th className="p-2 text-left">Account</th>
                    <th className="p-2 text-right">Balance</th>
                    <th className="p-2 text-right">Equity</th>
                    <th className="p-2 text-right">ML %</th>
                    <th className="p-2 text-left">Env</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-none hover:bg-ink-800">
                      <td className="p-2"><Link href={`/accounts/${a.id}`} className="text-brand-400 hover:underline">{a.id}</Link></td>
                      <td className="p-2 text-right mono-tab">{Number(a.balance).toLocaleString()}</td>
                      <td className="p-2 text-right mono-tab">{Number(a.equity).toLocaleString()}</td>
                      <td className="p-2 text-right mono-tab text-fgdim">{a.marginLevel == null ? "—" : `${Number(a.marginLevel).toFixed(0)}%`}</td>
                      <td className="p-2"><Badge tone={a.environment === "LIVE" ? "bad" : a.environment === "DEMO" ? "info" : "warn"}>{a.environment}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-4 text-xs text-fgdim">No accounts.</div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent Activity" subtitle={tx ? `Last ${Math.min(tx.length, 10)} ledger entries` : "Loading…"} />
        <CardBody className="p-0">
          {tx && tx.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">When</th>
                  <th className="p-2 text-left">Kind</th>
                  <th className="p-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {tx.slice(0, 10).map((t) => (
                  <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 text-fgdim">{new Date(t.createdAt).toLocaleString()}</td>
                    <td className="p-2"><Badge tone="neutral">{t.kind}</Badge></td>
                    <td className={"p-2 text-right mono-tab " + (Number(t.amount) >= 0 ? "text-good" : "text-bad")}>
                      {Number(t.amount) >= 0 ? "+" : ""}{Number(t.amount).toLocaleString()} {t.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">No recent activity.</div>
          )}
        </CardBody>
      </Card>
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
