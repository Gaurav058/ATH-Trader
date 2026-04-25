"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Account = {
  id: string;
  leverage: string; group?: string | null;
  status: string; environment: string;
  currency: string;
  balance: number | string; equity: number | string;
};

export default function Page() {
  const [rows, setRows] = React.useState<Account[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Account[]>("/api/accounts").then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Accounts", "Leverage & Settings"]} title="Leverage & Settings" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <Card>
        <CardHeader title="Change Policy" subtitle="Leverage and group changes must be requested through Support" />
        <CardBody className="text-xs text-fgdim">
          Clients cannot self-adjust leverage or trading group. Open a support ticket describing the change and the
          broker&apos;s risk team will review it against the tenant risk policy.
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="My Accounts" subtitle={rows ? `${rows.length} accounts` : "Loading…"} />
        <CardBody className="p-0">
          {rows && rows.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Account</th>
                  <th className="p-2 text-left">Leverage</th>
                  <th className="p-2 text-left">Group</th>
                  <th className="p-2 text-left">Currency</th>
                  <th className="p-2 text-right">Balance</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">Env</th>
                  <th className="p-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/accounts/${a.id}`} className="text-brand-400 hover:underline">{a.id}</Link></td>
                    <td className="p-2 mono-tab">{a.leverage}</td>
                    <td className="p-2 text-fgdim">{a.group ?? "—"}</td>
                    <td className="p-2 mono-tab">{a.currency}</td>
                    <td className="p-2 text-right mono-tab">{Number(a.balance).toLocaleString()}</td>
                    <td className="p-2"><Badge tone={a.status === "ACTIVE" || a.status === "ENABLED" ? "good" : a.status === "FROZEN" ? "bad" : "warn"}>{a.status}</Badge></td>
                    <td className="p-2"><Badge tone={a.environment === "LIVE" ? "bad" : a.environment === "DEMO" ? "info" : "warn"}>{a.environment}</Badge></td>
                    <td className="p-2 text-right">
                      <Link href="/support/tickets"><Button size="sm" variant="outline">Request Change</Button></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{rows ? "No accounts." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
