"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";

type User = {
  id: string; email: string; name: string;
  realm: "INFRAOS" | "BROKER" | "CLIENT";
  role: string; tenantId: string | null;
  twoFactorEnabled: boolean; lastLoginAt: string | null; createdAt: string;
};

export default function Page() {
  const [users, setUsers] = React.useState<User[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [newUser, setNewUser] = React.useState({ email: "", name: "", password: "", role: "BROKER_SUPPORT" });
  const [creating, setCreating] = React.useState(false);
  const [createErr, setCreateErr] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    apiGet<User[]>("/api/users").then(setUsers).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  React.useEffect(() => { load(); }, [load]);

  async function handleCreate() {
    setCreating(true);
    setCreateErr(null);
    try {
      await apiPost("/api/users", {
        email: newUser.email,
        name: newUser.name,
        password: newUser.password,
        realm: "BROKER",
        role: newUser.role,
      });
      await load();
      setShowCreate(false);
      setNewUser({ email: "", name: "", password: "", role: "BROKER_SUPPORT" });
    } catch (e) {
      setCreateErr(e instanceof ApiError ? e.message : "Creation failed");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Users"]} title="Users" actions={<Button size="sm" onClick={() => setShowCreate(true)}>+ Create Staff User</Button>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      {showCreate && (
        <Card>
          <CardHeader title="Create Broker Staff User" />
          <CardBody className="space-y-3">
            {createErr && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{createErr}</div>}
            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Email</span>
              <Input value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="mt-1" placeholder="user@example.com" />
            </label>
            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Name</span>
              <Input value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="mt-1" placeholder="Full name" />
            </label>
            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Password</span>
              <Input type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="mt-1" placeholder="••••••••" />
            </label>
            <label className="block">
              <span className="text-2xs uppercase tracking-wider text-fgdim">Role</span>
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="mt-1 block w-full rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg">
                <option value="BROKER_ADMIN">BROKER_ADMIN</option>
                <option value="BROKER_MANAGER">BROKER_MANAGER</option>
                <option value="BROKER_SUPPORT">BROKER_SUPPORT</option>
                <option value="BROKER_RISK">BROKER_RISK</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => { setShowCreate(false); setCreateErr(null); }} disabled={creating}>Cancel</Button>
              <Button size="sm" variant="brand" onClick={handleCreate} disabled={creating || !newUser.email || !newUser.name || !newUser.password}>
                {creating ? "Creating…" : "Create"}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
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
