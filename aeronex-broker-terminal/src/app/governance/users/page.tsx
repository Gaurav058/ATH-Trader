"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type User = {
  id: string; email: string; name: string;
  realm: "INFRAOS" | "BROKER" | "CLIENT";
  role: string; tenantId: string | null;
  twoFactorEnabled: boolean; lastLoginAt: string | null; createdAt: string;
};

export default function Page() {
  const [users, setUsers] = React.useState<User[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<User[]>("/api/users").then(setUsers).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Users"]} title="Users" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      <Card>
        <CardHeader title="Broker-Scope Users" subtitle={users ? `${users.length} users` : "Loading…"} />
        <CardBody className="p-0">
          {users && users.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Email</th>
                  <th className="p-2 text-left">Name</th>
                  <th className="p-2 text-left">Realm</th>
                  <th className="p-2 text-left">Role</th>
                  <th className="p-2 text-left">2FA</th>
                  <th className="p-2 text-left">Last Login</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/governance/users/${u.id}`} className="text-brand-400 hover:underline">{u.email}</Link></td>
                    <td className="p-2">{u.name}</td>
                    <td className="p-2"><Badge tone="brand">{u.realm}</Badge></td>
                    <td className="p-2"><Badge tone="neutral">{u.role}</Badge></td>
                    <td className="p-2"><Badge tone={u.twoFactorEnabled ? "good" : "warn"}>{u.twoFactorEnabled ? "ON" : "OFF"}</Badge></td>
                    <td className="p-2 text-fgdim">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{users ? "No users." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
