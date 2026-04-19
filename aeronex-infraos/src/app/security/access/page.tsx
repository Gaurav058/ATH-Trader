"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Settings2 } from "lucide-react";

type User = { id: string; email: string; role: string; realm: string; twoFactorEnabled: boolean; lastLoginAt: string | null; tenantId: string | null };

const ROLES = [
  { key: "PROVIDER_ADMIN",  realm: "INFRAOS", scope: "Cross-tenant", perms: ["Tenant CRUD","Feed/LP/Symbol writes","Billing","Incidents","Feature flags"] },
  { key: "PROVIDER_OPS",    realm: "INFRAOS", scope: "Cross-tenant", perms: ["Tenant reads","Incident acks","Notices publish"] },
  { key: "PROVIDER_SUPPORT",realm: "INFRAOS", scope: "Cross-tenant", perms: ["Ticket reads","Ticket replies"] },
  { key: "BROKER_ADMIN",    realm: "BROKER",  scope: "Tenant-scoped", perms: ["All broker writes","Role assignments","Risk policy"] },
  { key: "BROKER_MANAGER",  realm: "BROKER",  scope: "Tenant-scoped", perms: ["Client writes","Account writes","Money approvals"] },
  { key: "BROKER_DEALER",   realm: "BROKER",  scope: "Tenant-scoped", perms: ["Trade writes","Dealer queue actions"] },
  { key: "BROKER_SUPPORT",  realm: "BROKER",  scope: "Tenant-scoped", perms: ["Ticket CRUD","Client reads"] },
  { key: "BROKER_AUDIT",    realm: "BROKER",  scope: "Tenant-scoped", perms: ["Read-only across tenant"] },
  { key: "TRADER",          realm: "CLIENT",  scope: "Account-scoped", perms: ["Own trades","Own funds","Own profile"] },
];

const PRIVILEGED_ACTIONS = [
  { a: "Tenant SUSPEND",       approval: "2-sign · PROVIDER_ADMIN × 2", audit: "CRIT" },
  { a: "Feature ENABLE (dangerous)", approval: "2-sign · PROVIDER_ADMIN + PROVIDER_OPS", audit: "CRIT" },
  { a: "LP Bridge DELETE",     approval: "1-sign · PROVIDER_ADMIN",     audit: "WARN" },
  { a: "Rollback PROD",        approval: "2-sign · PROVIDER_ADMIN × 2", audit: "CRIT" },
  { a: "Incident OPEN",        approval: "1-sign · PROVIDER_OPS",       audit: "WARN" },
  { a: "Cross-tenant notice",  approval: "1-sign · PROVIDER_ADMIN",     audit: "INFO" },
];

const SESSION_POLICY = [
  { k: "Idle timeout", v: "30 min (INFRAOS) · 60 min (BROKER) · 120 min (CLIENT)" },
  { k: "Absolute timeout", v: "8 hours — re-auth required" },
  { k: "Concurrent sessions", v: "3 per user · oldest evicted" },
  { k: "IP binding", v: "Optional per-tenant · strict for INFRAOS" },
  { k: "Device fingerprint", v: "Required for INFRAOS · opt-in for BROKER/CLIENT" },
  { k: "Password policy", v: "12+ chars · mixed case · symbol · rotated 90d (INFRAOS)" },
];

export default function Page() {
  const [users, setUsers] = React.useState<User[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<User[]>("/api/users").then(setUsers).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const infraosUsers = users?.filter((u) => u.realm === "INFRAOS") ?? [];
  const mfaCount = infraosUsers.filter((u) => u.twoFactorEnabled).length;
  const coveragePct = infraosUsers.length ? Math.round((mfaCount / infraosUsers.length) * 100) : 0;

  const [editUser, setEditUser] = React.useState<User | null>(null);
  const [userForm, setUserForm] = React.useState({ role: "PROVIDER_ADMIN", twoFactorEnabled: true });
  const [editRole, setEditRole] = React.useState<typeof ROLES[0] | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editUser) setUserForm({ role: editUser.role, twoFactorEnabled: editUser.twoFactorEnabled });
  }, [editUser]);

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader crumbs={["Security & Governance", "Access Control"]} title="Access Control" actions={<Badge tone="neutral">{ROLES.length} roles</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">InfraOS Admins</div><div className="text-lg mono-tab">{infraosUsers.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">MFA Enrolled</div><div className="text-lg mono-tab">{mfaCount}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">MFA Coverage</div><div className="text-lg mono-tab">{coveragePct}%</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Total Roles</div><div className="text-lg mono-tab">{ROLES.length}</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Role & Permission Catalog" subtitle="Canonical roles across the three realms" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Role</th><th className="p-2 text-left">Realm</th><th className="p-2 text-left">Scope</th><th className="p-2 text-left">Permissions</th><th className="p-2 text-right"></th></tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{r.key}</td>
                  <td className="p-2"><Badge tone={r.realm === "INFRAOS" ? "warn" : r.realm === "BROKER" ? "info" : "neutral"}>{r.realm}</Badge></td>
                  <td className="p-2 text-fgdim">{r.scope}</td>
                  <td className="p-2">{r.perms.join(" · ")}</td>
                  <td className="p-2 text-right">
                    <button onClick={() => setEditRole(r)} className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Role Settings">
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Privileged Action Matrix" subtitle="Actions requiring multi-sign + audit severity" />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Action</th><th className="p-2 text-left">Approval</th><th className="p-2 text-left">Audit</th></tr>
              </thead>
              <tbody>
                {PRIVILEGED_ACTIONS.map((p) => (
                  <tr key={p.a} className="border-b border-line last:border-none">
                    <td className="p-2">{p.a}</td>
                    <td className="p-2 text-fgdim">{p.approval}</td>
                    <td className="p-2"><Badge tone={p.audit === "CRIT" ? "bad" : p.audit === "WARN" ? "warn" : "info"}>{p.audit}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Session Policy" />
          <CardBody className="text-xs space-y-1">
            {SESSION_POLICY.map((s) => (
              <div key={s.k} className="flex justify-between border-b border-line py-1 last:border-none">
                <span className="text-fgdim">{s.k}</span>
                <span className="text-right">{s.v}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="InfraOS Admin Accounts" subtitle="Cross-tenant provider staff" />
        <CardBody className="p-0">
          {users === null ? (
            <div className="p-4 text-xs text-fgdim">Loading…</div>
          ) : infraosUsers.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No InfraOS accounts.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Email</th><th className="p-2 text-left">Role</th><th className="p-2 text-center">MFA</th><th className="p-2 text-left">Last Login</th><th className="p-2 text-right"></th></tr>
              </thead>
              <tbody>
                {infraosUsers.map((u) => (
                  <tr key={u.id} className="border-b border-line last:border-none">
                    <td className="p-2">{u.email}</td>
                    <td className="p-2 mono-tab">{u.role}</td>
                    <td className="p-2 text-center">{u.twoFactorEnabled ? <Badge tone="good">ON</Badge> : <Badge tone="bad">OFF</Badge>}</td>
                    <td className="p-2 mono-tab text-fgdim">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "—"}</td>
                    <td className="p-2 text-right">
                      <button onClick={() => setEditUser(u)} className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="User Settings">
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Modal open={!!editUser} onClose={() => setEditUser(null)} title={`User Settings — ${editUser?.email ?? ""}`} width={420}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editUser) return;
          try {
            await apiPatch(`/api/users/${editUser.id}`, userForm);
            setFlash(`Settings saved for ${editUser.email}`);
            setEditUser(null);
            apiGet<User[]>("/api/users").then(setUsers).catch(() => {});
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save user settings"); }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Email</div><Input value={editUser?.email ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Role</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={userForm.role} onChange={(e) => setUserForm(f => ({ ...f, role: e.target.value }))}>
              {ROLES.filter(r => r.realm === "INFRAOS").map(r => <option key={r.key} value={r.key}>{r.key}</option>)}
            </select>
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">MFA Enforcement</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={String(userForm.twoFactorEnabled)} onChange={(e) => setUserForm(f => ({ ...f, twoFactorEnabled: e.target.value === "true" }))}>
              <option value="true">Enforced (ON)</option>
              <option value="false">Optional (OFF)</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editRole} onClose={() => setEditRole(null)} title={`Role — ${editRole?.key ?? ""}`} width={460}>
        <div className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Role Key</div><Input value={editRole?.key ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Realm</div><Input value={editRole?.realm ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Scope</div><Input value={editRole?.scope ?? ""} disabled className="opacity-60" /></label>
          <div className="text-xs text-fgdim">
            <div className="mb-1">Permissions</div>
            <div className="space-y-1">
              {editRole?.perms.map((p, i) => (
                <div key={i} className="flex items-center gap-2 rounded border border-line bg-ink-900 px-2 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-good" />
                  <span>{p}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button size="sm" variant="outline" onClick={() => setEditRole(null)}>Close</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
