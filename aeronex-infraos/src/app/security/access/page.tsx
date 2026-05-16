"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Settings2, Plus } from "lucide-react";
import { NewInfraUserDialog } from "@/components/dialogs/new-infra-user-dialog";

type User = { id: string; email: string; name?: string | null; role: string; realm: string; twoFactorEnabled: boolean; lastLoginAt: string | null; tenantId: string | null };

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
  // `inlinePassword` is an OPTIONAL field — when empty we don't touch the
  // password. When the admin types a known value (e.g. provisioning their
  // own InfraOS account), we send it as `newPassword` and set
  // `mustChangePassword` from the checkbox (default off, since they just
  // typed it themselves and don't want to bounce through /change-password).
  const [userForm, setUserForm] = React.useState({
    email: "", name: "", role: "PROVIDER_ADMIN", twoFactorEnabled: true,
    inlinePassword: "", inlineMustChange: false,
  });
  const [showInlinePw, setShowInlinePw] = React.useState(false);
  const [editRole, setEditRole] = React.useState<typeof ROLES[0] | null>(null);
  const [newUserOpen, setNewUserOpen] = React.useState(false);
  const [resetForUser, setResetForUser] = React.useState<{ id: string; email: string; tempPassword: string } | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editUser) {
      setUserForm({
        email: editUser.email, name: editUser.name ?? "",
        role: editUser.role, twoFactorEnabled: editUser.twoFactorEnabled,
        inlinePassword: "", inlineMustChange: false,
      });
      setShowInlinePw(false);
    }
  }, [editUser]);

  /** Refresh user list after a mutation. */
  function reload() { apiGet<User[]>("/api/users").then(setUsers).catch(() => {}); }

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Security & Governance", "Access Control"]}
        title="Access Control"
        actions={
          <>
            <Badge tone="neutral">{ROLES.length} roles</Badge>
            <Button variant="brand" size="sm" onClick={() => setNewUserOpen(true)}>
              <Plus className="mr-1 h-3 w-3" /> Add InfraOS Admin
            </Button>
          </>
        }
      />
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

      <Modal open={!!editUser} onClose={() => setEditUser(null)} title={`User Settings — ${editUser?.email ?? ""}`} width={460}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editUser) return;
          try {
            // Build patch payload: only send fields that actually changed.
            // This avoids no-op WARN audit entries when the form is submitted unchanged.
            const patch: Record<string, unknown> = {};
            const nextEmail = userForm.email.trim().toLowerCase();
            if (nextEmail && nextEmail !== editUser.email.toLowerCase()) patch.email = nextEmail;
            if (userForm.name.trim() && userForm.name.trim() !== (editUser.name ?? "")) patch.name = userForm.name.trim();
            if (userForm.role !== editUser.role) patch.role = userForm.role;
            if (userForm.twoFactorEnabled !== editUser.twoFactorEnabled) patch.twoFactorEnabled = userForm.twoFactorEnabled;
            // Inline password set: only included when the admin actually typed
            // something. We send `mustChangePassword` explicitly so the API
            // doesn't unilaterally force a change (default is OFF — admin
            // typed the password themselves; they don't want to be bounced
            // through /change-password on their next login).
            const newPw = userForm.inlinePassword;
            if (newPw && newPw.length > 0) {
              if (newPw.length < 8) { setFlash("Password must be at least 8 characters"); return; }
              patch.newPassword = newPw;
              patch.mustChangePassword = userForm.inlineMustChange;
            }
            if (Object.keys(patch).length === 0) { setFlash("No changes to save"); return; }

            await apiPatch(`/api/users/${editUser.id}`, patch);
            setFlash(`Settings saved for ${editUser.email}${patch.email ? ` → ${patch.email}` : ""}${patch.newPassword ? " · password updated" : ""}`);
            setEditUser(null);
            reload();
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save user settings"); }
        }} className="space-y-3">
          <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
            Edit the user&apos;s identity, role, or MFA enforcement. Email
            changes take effect immediately and are audited as privileged.
          </div>

          <label className="block text-xs text-fgdim"><div className="mb-1">Name</div>
            <Input value={userForm.name} onChange={(e) => setUserForm(f => ({ ...f, name: e.target.value }))} placeholder="Display name" />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Login Email</div>
            <Input type="email" value={userForm.email} onChange={(e) => setUserForm(f => ({ ...f, email: e.target.value }))} placeholder="admin@aeronexsoftsolutions.com" />
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Role</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg font-mono" value={userForm.role} onChange={(e) => setUserForm(f => ({ ...f, role: e.target.value }))}>
              {ROLES.filter(r => r.realm === "INFRAOS").map(r => <option key={r.key} value={r.key}>{r.key}</option>)}
            </select>
          </label>
          <label className="block text-xs text-fgdim"><div className="mb-1">MFA Enforcement</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={String(userForm.twoFactorEnabled)} onChange={(e) => setUserForm(f => ({ ...f, twoFactorEnabled: e.target.value === "true" }))}>
              <option value="true">Enforced (ON)</option>
              <option value="false">Optional (OFF — clears existing enrollment)</option>
            </select>
          </label>

          <div className="rounded border border-line bg-ink-900/40 px-3 py-2 space-y-2">
            <div className="text-2xs uppercase tracking-wider text-fgdim">Set Password (optional)</div>
            <div className="text-2xs text-fgdim">
              Leave blank to keep the current password. Type a known value here only
              if you&apos;re setting your own account or onboarding an admin who is
              physically present. For help-desk style resets, use the Danger Zone
              below — it generates a one-time random temp password.
            </div>
            <div className="flex items-center gap-2">
              <Input
                type={showInlinePw ? "text" : "password"}
                value={userForm.inlinePassword}
                onChange={(e) => setUserForm(f => ({ ...f, inlinePassword: e.target.value }))}
                placeholder="New password (min 8 chars)"
                autoComplete="new-password"
                className="font-mono"
              />
              <button
                type="button"
                onClick={() => setShowInlinePw(s => !s)}
                className="shrink-0 rounded border border-line px-2 py-1 text-2xs text-fgdim hover:text-fg"
              >{showInlinePw ? "Hide" : "Show"}</button>
            </div>
            <label className="flex items-center gap-2 text-2xs text-fgdim cursor-pointer select-none">
              <input
                type="checkbox"
                checked={userForm.inlineMustChange}
                onChange={(e) => setUserForm(f => ({ ...f, inlineMustChange: e.target.checked }))}
                className="h-3 w-3"
              />
              Force user to change this password on next login
            </label>
          </div>

          <div className="border-t border-line pt-3">
            <div className="mb-2 text-2xs uppercase tracking-wider text-fgdim">Danger Zone</div>
            <div className="flex items-center justify-between rounded border border-bad/30 bg-bad/5 px-3 py-2">
              <div className="text-xs text-fgdim">Reset password → server mints a new temp password (one-time reveal). User will be forced to change it on next login.</div>
              <Button
                type="button" size="sm" variant="outline"
                onClick={async () => {
                  if (!editUser) return;
                  const ok = window.confirm(`Reset password for ${editUser.email}? They will be locked out until you share the new temp password with them.`);
                  if (!ok) return;
                  try {
                    // Generate a fresh 144-bit token client-side and POST it as newPassword.
                    // The API does NOT echo it back (PATCH path), so we keep it locally
                    // for the one-time reveal here.
                    const buf = new Uint8Array(18);
                    window.crypto.getRandomValues(buf);
                    const tempPassword = btoa(String.fromCharCode(...buf))
                      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
                    await apiPatch(`/api/users/${editUser.id}`, { newPassword: tempPassword, mustChangePassword: true });
                    setResetForUser({ id: editUser.id, email: editUser.email, tempPassword });
                    setEditUser(null);
                    reload();
                  } catch (err) {
                    setFlash(err instanceof ApiError ? err.message : "Password reset failed");
                  }
                }}
              >Reset Password</Button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
          </div>
        </form>
      </Modal>

      {/* Reveal modal for password reset — same one-time-display contract */}
      <Modal open={!!resetForUser} onClose={() => setResetForUser(null)} title={`Password reset — ${resetForUser?.email ?? ""}`} width={520}>
        {resetForUser && (
          <div className="space-y-3">
            <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
              <div className="font-semibold mb-1">Save this password now.</div>
              The new temporary password is shown only here. Share it with the user over a
              secure channel; they will be forced to change it on next login.
            </div>
            <div className="flex items-start gap-2">
              <div className="w-32 shrink-0 pt-1 text-2xs uppercase tracking-wider text-fgdim">Login Email</div>
              <div className="flex-1 rounded border border-line bg-ink-900 px-2 py-1 text-xs break-all">{resetForUser.email}</div>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-32 shrink-0 pt-1 text-2xs uppercase tracking-wider text-fgdim">Temp Password</div>
              <div className="flex-1 rounded border border-line bg-ink-900 px-2 py-1 text-xs font-mono break-all">{resetForUser.tempPassword}</div>
              <button type="button" onClick={() => navigator.clipboard?.writeText(resetForUser.tempPassword).catch(() => {})} className="shrink-0 rounded border border-line px-2 py-1 text-2xs text-fgdim hover:text-fg">Copy</button>
            </div>
            <div className="flex justify-end pt-1">
              <Button size="sm" variant="brand" onClick={() => setResetForUser(null)}>I&apos;ve saved it</Button>
            </div>
          </div>
        )}
      </Modal>

      <NewInfraUserDialog
        open={newUserOpen}
        onClose={() => setNewUserOpen(false)}
        onCreated={() => { setNewUserOpen(false); reload(); setFlash("InfraOS admin provisioned"); }}
      />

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
