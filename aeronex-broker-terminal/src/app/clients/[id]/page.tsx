"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, apiPost, ApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { Plus, Copy, Eye, EyeOff, Key, ShieldOff, LogOut } from "lucide-react";

type Account = {
  id: string; type: string; currency: string; leverage: string;
  balance: number; equity: number; freeMargin: number; marginLevel: number | null;
  status: string;
};
type Client = {
  id: string; code: string; name: string; email: string; country: string | null;
  kyc: string; risk: string; status: string;
  maxAccounts?: number;
  createdAt: string;
  accounts: Account[];
};

export default function ClientWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [c, setC] = React.useState<Client | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [bump, setBump] = React.useState(0);
  const [newAccOpen, setNewAccOpen] = React.useState(false);
  const [newAccBusy, setNewAccBusy] = React.useState(false);
  const [newAccError, setNewAccError] = React.useState<string | null>(null);
  const [newAccType, setNewAccType] = React.useState<string>("LIVE");
  const [newAccCurrency, setNewAccCurrency] = React.useState("USD");
  const [newAccLeverage, setNewAccLeverage] = React.useState("1:100");
  const [newAccServer, setNewAccServer] = React.useState("PROD-01");
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  const loadClient = React.useCallback(() => {
    apiGet<Client>(`/api/clients/${id}`).then(setC).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  React.useEffect(() => { loadClient(); }, [loadClient, bump]);

  async function handleCreateAccount() {
    if (!c) return;
    setNewAccBusy(true); setNewAccError(null);
    try {
      const acc = await apiPost<Account>("/api/accounts", {
        clientId: c.id,
        type: newAccType,
        currency: newAccCurrency,
        leverage: newAccLeverage,
        server: newAccServer,
      });
      setToast(`Account ${acc.id} created successfully`);
      setNewAccOpen(false);
      setNewAccType("LIVE"); setNewAccCurrency("USD"); setNewAccLeverage("1:100"); setNewAccServer("PROD-01");
      setBump((b) => b + 1);
    } catch (e) {
      setNewAccError(e instanceof ApiError ? e.message : "Failed to create account");
    } finally { setNewAccBusy(false); }
  }

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!c) return <div className="p-4 text-fgdim">Loading…</div>;

  const statusTone = c.status === "ACTIVE" ? "good" : c.status === "FROZEN" ? "warn" : "bad";
  const kycTone = c.kyc === "FULL" ? "good" : c.kyc === "BASIC" ? "warn" : "bad";
  const riskTone = c.risk === "SAFE" ? "good" : c.risk === "GUARDED" ? "info" : "warn";
  const totalBal = c.accounts.reduce((a, x) => a + Number(x.balance), 0);
  const maxAcc = c.maxAccounts ?? 3;
  const canCreateAccount = c.accounts.length < maxAcc;

  return (
    <div className="space-y-3 p-4">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Clients", c.code]}
        title={`${c.name}`}
        actions={
          <div className="flex items-center gap-2">
            {canCreateAccount && (
              <Button variant="brand" onClick={() => setNewAccOpen(true)}>
                <Plus className="w-4 h-4 mr-1" />Open New Account
              </Button>
            )}
            <Button variant="outline" onClick={() => router.back()}>Back</Button>
          </div>
        }
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={statusTone}>{c.status}</Badge>} />
        <Stat label="KYC" value={<Badge tone={kycTone}>{c.kyc}</Badge>} />
        <Stat label="Risk" value={<Badge tone={riskTone}>{c.risk}</Badge>} />
        <Stat label="Total Balance" value={`$${totalBal.toLocaleString()}`} />
      </div>
      <KycCard clientId={c.id} />
      {/* Login Credentials Card */}
      <ClientCredentialsCard clientCode={c.code} email={c.email} clientId={c.id} />

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Client" />
          <CardBody className="text-xs">
            <Row k="Code" v={c.code} />
            <Row k="Name" v={c.name} />
            <Row k="Email" v={c.email} />
            <Row k="Country" v={c.country ?? "—"} />
            <Row k="Onboarded" v={new Date(c.createdAt).toLocaleString()} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Accounts"
            subtitle={`${c.accounts.length}/${maxAcc} account(s)`}
            right={
              <div className="flex items-center gap-2 text-xs">
                <label className="text-fgdim">Max: </label>
                <select
                  value={maxAcc}
                  onChange={async (e) => {
                    const newMax = Number(e.target.value);
                    try {
                      await apiPatch(`/api/clients/${c.id}`, { maxAccounts: newMax });
                      setBump((b) => b + 1);
                      setToast(`Max accounts updated to ${newMax}`);
                    } catch (err) {
                      setToast(err instanceof ApiError ? err.message : "Failed to update max accounts");
                    }
                  }}
                  className="rounded border border-line bg-ink-900 px-2 py-1 text-xs"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            }
          />
          <CardBody className="p-0">
            {c.accounts.length === 0 ? (
              <div className="p-3 text-xs text-fgdim">No accounts yet.</div>
            ) : (
              <table className="w-full text-xs">
                <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                  <tr>
                    <th className="p-2 text-left">Account</th>
                    <th className="p-2 text-left">Type</th>
                    <th className="p-2 text-left">Leverage</th>
                    <th className="p-2 text-right">Balance</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {c.accounts.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-none hover:bg-ink-800">
                      <td className="p-2"><Link className="text-brand-400 hover:underline" href={`/accounts/${a.id}`}>{a.id}</Link></td>
                      <td className="p-2"><Badge tone="brand">{a.type}</Badge></td>
                      <td className="p-2 mono-tab">{a.leverage}</td>
                      <td className="p-2 mono-tab text-right">{a.currency} {Number(a.balance).toLocaleString()}</td>
                      <td className="p-2"><Badge tone={a.status === "ACTIVE" ? "good" : "warn"}>{a.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!canCreateAccount && (
              <div className="border-t border-line bg-ink-900 p-3 text-xs text-warn">
                Max accounts ({maxAcc}) reached. Cannot create more.
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Open New Account Modal */}
      <Modal open={newAccOpen} onClose={() => { setNewAccOpen(false); setNewAccError(null); }} title={`Open New Account · ${c.name}`} width={520}>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-fgdim mb-1 block">Account Type</span>
              <select value={newAccType} onChange={(e) => setNewAccType(e.target.value)}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                <option value="LIVE">LIVE</option>
                <option value="DEMO">DEMO</option>
                <option value="IB">IB (Introducing Broker)</option>
                <option value="PAMM">PAMM</option>
                <option value="MAM">MAM</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-fgdim mb-1 block">Currency</span>
              <select value={newAccCurrency} onChange={(e) => setNewAccCurrency(e.target.value)}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="JPY">JPY</option>
                <option value="AUD">AUD</option>
                <option value="CHF">CHF</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-fgdim mb-1 block">Leverage</span>
              <select value={newAccLeverage} onChange={(e) => setNewAccLeverage(e.target.value)}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                <option value="1:50">1:50</option>
                <option value="1:100">1:100</option>
                <option value="1:200">1:200</option>
                <option value="1:300">1:300</option>
                <option value="1:400">1:400</option>
                <option value="1:500">1:500</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-fgdim mb-1 block">Server</span>
              <select value={newAccServer} onChange={(e) => setNewAccServer(e.target.value)}
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                <option value="PROD-01">PROD-01</option>
                <option value="PROD-02">PROD-02</option>
                <option value="DEMO-01">DEMO-01</option>
              </select>
            </label>
          </div>
          <div className="rounded border border-line bg-ink-900 p-2 text-xs text-fgdim">
            Client: <span className="text-fg font-medium">{c.name}</span> ({c.code}) · Current accounts: {c.accounts.length}/{maxAcc}
          </div>
          {newAccError && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{newAccError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => { setNewAccOpen(false); setNewAccError(null); }} disabled={newAccBusy}>Cancel</Button>
            <Button variant="brand" onClick={handleCreateAccount} disabled={newAccBusy}>
              {newAccBusy ? "Creating…" : "Open Account"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

type KycDoc = { kind: string; filename: string; sizeKb?: number; hash?: string };
type KycSub = {
  id: string; tierRequested: string; status: string;
  documents: KycDoc[]; reviewerNote?: string | null;
  reviewedAt?: string | null; reviewedBy?: string | null; createdAt: string;
};
type KycState = {
  clientId: string; tier: string; legacyKyc: string;
  note: string | null; reviewedAt: string | null; reviewedBy: string | null;
  submissions: KycSub[];
};

function KycCard({ clientId }: { clientId: string }) {
  const [state, setState] = React.useState<KycState | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(() => {
    apiGet<KycState>(`/api/clients/${clientId}/kyc`).then(setState).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [clientId]);
  React.useEffect(() => { load(); }, [load]);

  const pending = state?.submissions.find((s) => s.status === "PENDING");

  async function review(decision: "APPROVED" | "REJECTED") {
    if (!pending) return;
    if (!confirm(`${decision} the pending KYC submission for tier ${pending.tierRequested}?`)) return;
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/clients/${clientId}/kyc`, { decision, note: note || undefined });
      setNote("");
      load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Review failed"); }
    finally { setBusy(false); }
  }

  if (err) return <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">KYC: {err}</div>;
  if (!state) return null;

  return (
    <Card>
      <CardHeader title="KYC / Compliance" subtitle={`Current tier · ${state.tier}`} />
      <CardBody className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge tone={state.tier === "FULL" ? "good" : state.tier === "BASIC" ? "warn" : state.tier === "REJECTED" ? "bad" : "info"}>{state.tier}</Badge>
          {state.note && <span className="text-fgdim">Note: {state.note}</span>}
          {state.reviewedAt && <span className="text-fgdim">· Reviewed {new Date(state.reviewedAt).toLocaleString()}</span>}
        </div>

        {pending ? (
          <div className="rounded border border-line bg-ink-900 p-2">
            <div className="mb-1 flex items-center justify-between">
              <div><Badge tone="warn">PENDING</Badge> <span className="ml-2">→ {pending.tierRequested}</span></div>
              <span className="text-fgdim">{new Date(pending.createdAt).toLocaleString()}</span>
            </div>
            <ul className="mb-2 list-disc pl-5 text-fgdim">
              {pending.documents.map((d, i) => (
                <li key={i}>{d.kind} — <span className="mono-tab text-fg">{d.filename}</span>{d.sizeKb ? ` (${d.sizeKb}kb)` : ""}</li>
              ))}
            </ul>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reviewer note (optional)"
              className="mb-2 block w-full rounded border border-line bg-ink-900 p-1 text-xs"
              rows={2}
            />
            <div className="flex gap-2">
              <Button variant="brand" onClick={() => review("APPROVED")} disabled={busy}>Approve</Button>
              <Button variant="outline" onClick={() => review("REJECTED")} disabled={busy}>Reject</Button>
            </div>
          </div>
        ) : (
          <div className="text-fgdim">No pending KYC submission.</div>
        )}

        {state.submissions.length > 0 && (
          <details>
            <summary className="cursor-pointer text-fgdim">History ({state.submissions.length})</summary>
            <table className="mt-2 w-full text-2xs">
              <thead className="text-fgdim">
                <tr><th className="text-left p-1">When</th><th className="text-left p-1">Tier</th><th className="text-left p-1">Status</th><th className="text-left p-1">Docs</th><th className="text-left p-1">Note</th></tr>
              </thead>
              <tbody>
                {state.submissions.map((s) => (
                  <tr key={s.id} className="border-t border-line">
                    <td className="p-1">{new Date(s.createdAt).toLocaleString()}</td>
                    <td className="p-1">{s.tierRequested}</td>
                    <td className="p-1"><Badge tone={s.status === "APPROVED" ? "good" : s.status === "REJECTED" ? "bad" : "warn"}>{s.status}</Badge></td>
                    <td className="p-1">{s.documents.length}</td>
                    <td className="p-1 text-fgdim">{s.reviewerNote ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </CardBody>
    </Card>
  );
}

function ClientCredentialsCard({ clientCode, email, clientId }: { clientCode: string; email: string; clientId: string }) {
  const [showPw, setShowPw] = React.useState(false);
  const [resetBusy, setResetBusy] = React.useState(false);
  const [mfaBusy, setMfaBusy] = React.useState(false);
  const [revokeBusy, setRevokeBusy] = React.useState(false);
  const [newPw, setNewPw] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => setToast(`${label} copied!`)).catch(() => {});
  }

  async function resetPassword() {
    if (!confirm(`Reset password for ${clientCode}? A new password will be generated.`)) return;
    setResetBusy(true);
    try {
      const res = await apiPost<{ temporaryPassword: string }>(`/api/clients/${clientId}/reset-password`, {});
      setNewPw(res.temporaryPassword);
      setShowPw(true);
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : "Reset failed");
    } finally { setResetBusy(false); }
  }

  async function resetMfa() {
    const reason = prompt(`Reset MFA for ${clientCode}? This will disable 2FA and clear any enrolment. Enter reason (min 4 chars):`);
    if (!reason || reason.trim().length < 4) return;
    setMfaBusy(true);
    try {
      const res = await apiPost<{ wasEnabled: boolean }>(`/api/clients/${clientId}/reset-mfa`, { reason: reason.trim() });
      setToast(res.wasEnabled ? "MFA reset. Client will re-enrol on next login." : "MFA enrolment cleared (was not active).");
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : "MFA reset failed");
    } finally { setMfaBusy(false); }
  }

  async function revokeSessions() {
    const reason = prompt(`Revoke all active sessions for ${clientCode}? Client will be signed out on every device. Enter reason (min 4 chars):`);
    if (!reason || reason.trim().length < 4) return;
    setRevokeBusy(true);
    try {
      const res = await apiPost<{ revokedCount: number }>(`/api/clients/${clientId}/revoke-sessions`, { reason: reason.trim() });
      setToast(`Revoked ${res.revokedCount} session(s). Client must re-authenticate.`);
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : "Session revoke failed");
    } finally { setRevokeBusy(false); }
  }

  return (
    <Card>
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <CardHeader title="Login Credentials" subtitle="Client portal access details" />
      <CardBody className="text-xs">
        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-1">
            <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">Client ID</div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-medium text-fg">{clientCode}</span>
              <button onClick={() => copyToClipboard(clientCode, "Client ID")} className="text-fgdim hover:text-fg" title="Copy">
                <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">Email</div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-fg">{email}</span>
              <button onClick={() => copyToClipboard(email, "Email")} className="text-fgdim hover:text-fg" title="Copy">
                <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">Password</div>
            {newPw ? (
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-medium text-good">{showPw ? newPw : "••••••••"}</span>
                <button onClick={() => setShowPw(!showPw)} className="text-fgdim hover:text-fg" title={showPw ? "Hide" : "Show"}>
                  {showPw ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                </button>
                <button onClick={() => copyToClipboard(newPw, "Password")} className="text-fgdim hover:text-fg" title="Copy">
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-sm text-fgdim">••••••••</span>
                <button
                  onClick={resetPassword}
                  disabled={resetBusy}
                  className="flex items-center gap-1 rounded border border-warn/40 bg-warn/10 px-2 py-0.5 text-2xs text-warn hover:bg-warn/20 disabled:opacity-50"
                >
                  <Key className="h-3 w-3" />
                  {resetBusy ? "Resetting…" : "Reset Password"}
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="mt-3 rounded border border-line bg-ink-900 p-2 text-2xs text-fgdim">
          Client can login to the trading portal using either their <span className="text-fg font-medium">Client ID ({clientCode})</span> or <span className="text-fg font-medium">Email ({email})</span> with their password.
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim mr-2">Admin intervention</div>
          <button
            onClick={resetMfa}
            disabled={mfaBusy}
            className="flex items-center gap-1 rounded border border-warn/40 bg-warn/10 px-2 py-1 text-2xs text-warn hover:bg-warn/20 disabled:opacity-50"
            title="Disable 2FA and clear enrolment"
          >
            <ShieldOff className="h-3 w-3" />
            {mfaBusy ? "Resetting…" : "Reset MFA"}
          </button>
          <button
            onClick={revokeSessions}
            disabled={revokeBusy}
            className="flex items-center gap-1 rounded border border-bad/40 bg-bad/10 px-2 py-1 text-2xs text-bad hover:bg-bad/20 disabled:opacity-50"
            title="Kill all active sessions for this client"
          >
            <LogOut className="h-3 w-3" />
            {revokeBusy ? "Revoking…" : "Revoke Sessions"}
          </button>
          <span className="text-2xs text-fgdim">Reason required. Audited CRIT.</span>
        </div>
      </CardBody>
    </Card>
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
