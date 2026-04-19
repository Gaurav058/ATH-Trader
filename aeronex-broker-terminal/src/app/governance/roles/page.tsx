"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";

type ApiUser = {
  id: string;
  email: string;
  role: string;
  name?: string;
};

const ROLES = [
  {
    key: "BROKER_ADMIN",
    desc: "Full broker tenant control",
    perms: [
      { p: "Tenant settings",   state: true  },
      { p: "Client CRUD",       state: true  },
      { p: "Account CRUD",      state: true  },
      { p: "Trade overrides",   state: true  },
      { p: "Money approvals",   state: true  },
      { p: "Credit / Bonus",    state: true  },
      { p: "Role management",   state: true  },
      { p: "Risk policy edit",  state: true  },
      { p: "Bulk operations",   state: true  },
      { p: "Audit read",        state: true  },
    ],
  },
  {
    key: "BROKER_MANAGER",
    desc: "Operations + money approvals",
    perms: [
      { p: "Tenant settings",   state: false },
      { p: "Client CRUD",       state: true  },
      { p: "Account CRUD",      state: true  },
      { p: "Trade overrides",   state: true  },
      { p: "Money approvals",   state: true  },
      { p: "Credit / Bonus",    state: false },
      { p: "Role management",   state: false },
      { p: "Risk policy edit",  state: false },
      { p: "Bulk operations",   state: true  },
      { p: "Audit read",        state: true  },
    ],
  },
  {
    key: "BROKER_SUPPORT",
    desc: "Ticket + client reads",
    perms: [
      { p: "Tenant settings",   state: false },
      { p: "Client CRUD",       state: "READ" as const },
      { p: "Account CRUD",      state: "READ" as const },
      { p: "Trade overrides",   state: false },
      { p: "Money approvals",   state: false },
      { p: "Credit / Bonus",    state: false },
      { p: "Role management",   state: false },
      { p: "Risk policy edit",  state: false },
      { p: "Bulk operations",   state: false },
      { p: "Audit read",        state: "READ" as const },
    ],
  },
  {
    key: "BROKER_RISK",
    desc: "Risk + dealer operations",
    perms: [
      { p: "Tenant settings",   state: false },
      { p: "Client CRUD",       state: "READ" as const },
      { p: "Account CRUD",      state: "READ" as const },
      { p: "Trade overrides",   state: true  },
      { p: "Money approvals",   state: false },
      { p: "Credit / Bonus",    state: false },
      { p: "Role management",   state: false },
      { p: "Risk policy edit",  state: true  },
      { p: "Bulk operations",   state: true  },
      { p: "Audit read",        state: true  },
    ],
  },
];

function cell(s: boolean | "READ") {
  if (s === true) return <Badge tone="good">✓</Badge>;
  if (s === "READ") return <Badge tone="info">R</Badge>;
  return <span className="text-fgdim">—</span>;
}

export default function Page() {
  // Fetch actual user counts per role
  const { data: usersData } = useApi<ApiUser[]>("/api/users");

  // Count users per role
  const userCountByRole = React.useMemo(() => {
    const counts: Record<string, number> = {};
    ROLES.forEach(r => counts[r.key] = 0);
    (usersData ?? []).forEach(u => {
      if (counts.hasOwnProperty(u.role)) {
        counts[u.role]++;
      }
    });
    return counts;
  }, [usersData]);

  const totalUsers = (usersData ?? []).length;
  const perms = ROLES[0].perms.map((p) => p.p);
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Roles & Permissions"]} title="Roles & Permissions" actions={<Badge tone="neutral">{totalUsers} users · {ROLES.length} roles</Badge>} />

      <Card>
        <CardHeader title="Broker-Scoped Role Matrix" subtitle="Permissions inherited from the InfraOS access-control catalog" />
        <CardBody className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Permission</th>
                {ROLES.map((r) => <th key={r.key} className="p-2 text-center mono-tab">{r.key}</th>)}
              </tr>
            </thead>
            <tbody>
              {perms.map((p, i) => (
                <tr key={p} className="border-b border-line last:border-none">
                  <td className="p-2 text-fgdim">{p}</td>
                  {ROLES.map((r) => <td key={r.key} className="p-2 text-center">{cell(r.perms[i].state)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        {ROLES.map((r) => (
          <Card key={r.key}>
            <CardHeader title={r.key} subtitle={`${r.desc} · ${userCountByRole[r.key] ?? 0} users`} />
            <CardBody className="text-xs text-fgdim space-y-1">
              {r.perms.filter((p) => p.state).map((p) => (
                <div key={p.p} className="flex justify-between border-b border-line py-1 last:border-none">
                  <span>{p.p}</span>
                  <span>{p.state === "READ" ? <Badge tone="info">READ</Badge> : <Badge tone="good">WRITE</Badge>}</span>
                </div>
              ))}
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="text-2xs text-fgdim">
        Role assignments to individual users live in <Link href="/governance/users" className="text-brand-400 hover:underline">Users</Link>. Role definitions are immutable at the broker tier; changes require a platform-level request to the provider.
      </div>
    </div>
  );
}
