"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid } from "@/components/data/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { accounts as mockAccounts } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import { apiGet, apiPost, apiDelete, ApiError } from "@/lib/api-client";
import type { Account as ApiAccount } from "@/lib/api-types";
import type { Account } from "@/types";
import * as React from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { ChangeLeverageDialog } from "@/components/dialogs/change-leverage-dialog";

type RawStatus = "ACTIVE" | "READ_ONLY" | "FROZEN" | "CLOSED";

type ClientOption = { id: string; code: string; name: string };

export default function AccountsPage() {
  const { setDrawerOpen, setDrawerEntity } = useShell();
  const [bump, setBump] = React.useState(0);
  const [editing, setEditing] = React.useState<{ id: string; leverage: string; status: RawStatus } | null>(null);
  const { data } = useApi<(ApiAccount & { client?: { code: string; name: string } | null })[]>(`/api/accounts?_=${bump}`);
  const accounts: Account[] = data ? data.map(toAccount) : mockAccounts;
  const rawById: Record<string, ApiAccount> = {};
  (data ?? []).forEach((a) => { rawById[a.id] = a; });
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); } }, [toast]);

  // New Account modal state
  const [newAccOpen, setNewAccOpen] = React.useState(false);
  const [newAccBusy, setNewAccBusy] = React.useState(false);
  const [newAccError, setNewAccError] = React.useState<string | null>(null);
  const [clients, setClients] = React.useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = React.useState("");
  const [newAccType, setNewAccType] = React.useState("LIVE");
  const [newAccCurrency, setNewAccCurrency] = React.useState("USD");
  const [newAccLeverage, setNewAccLeverage] = React.useState("1:100");
  const [newAccServer, setNewAccServer] = React.useState("PROD-01");

  // Load clients when modal opens
  React.useEffect(() => {
    if (newAccOpen && clients.length === 0) {
      apiGet<ClientOption[]>("/api/clients").then((list) => {
        setClients(list);
        if (list.length > 0) setSelectedClientId(list[0].id);
      }).catch(() => {});
    }
  }, [newAccOpen, clients.length]);

  async function handleDeleteAccount(accountId: string) {
    if (!confirm(`Delete account ${accountId}? This cannot be undone.`)) return;
    try {
      await apiDelete(`/api/accounts?id=${accountId}`);
      setToast(`Account ${accountId} deleted`);
      setBump((b) => b + 1);
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : "Failed to delete account");
    }
  }

  async function handleCreateAccount() {
    if (!selectedClientId) return;
    setNewAccBusy(true); setNewAccError(null);
    try {
      const acc = await apiPost<{ id: string }>("/api/accounts", {
        clientId: selectedClientId,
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
  return (
    <div className="space-y-3">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Accounts", "Trading Accounts"]}
        title="Trading Accounts"
        actions={
          <>
            <Button variant="brand" onClick={() => setNewAccOpen(true)}>
              <Plus className="w-4 h-4 mr-1" />Open New Account
            </Button>
            <Button variant="outline" disabled title="Bulk account group changes require multi-select (not yet implemented)">Change Group</Button>
            <Button variant="outline" onClick={() => { const first = accounts[0]; if (first) { const raw = rawById[first.id]; setEditing({ id: first.id, leverage: raw?.leverage ?? "1:100", status: (raw?.status ?? "ACTIVE") as RawStatus }); } else setToast("No accounts"); }}>Change Leverage</Button>
            <Button variant="danger" disabled title="Use row Status action to freeze/unfreeze individual accounts">Freeze</Button>
          </>
        }
      />
      <Card>
        <CardHeader title="Accounts" right={<span className="text-2xs text-fgdim">{accounts.length} rows</span>} />
        <CardBody className="p-0">
          <DataGrid
            rows={accounts}
            onRowClick={(r) =>
              (setDrawerEntity({ kind: "Account", id: r.id, title: `${r.client} · ${r.id}` }), setDrawerOpen(true))
            }
            columns={[
              { key: "id", header: "Account", render: (r) => <Link href={`/accounts/${r.id}`} className="text-brand-400 hover:underline" onClick={(e) => e.stopPropagation()}>{r.id}</Link> },
              { key: "client", header: "Client" },
              { key: "group", header: "Group" },
              { key: "leverage", header: "Leverage" },
              {
                key: "status", header: "Status", render: (r) => (
                  <Badge
                    tone={
                      r.status === "ENABLED"
                        ? "good"
                        : r.status === "FROZEN"
                        ? "bad"
                        : r.status === "DISABLED"
                        ? "neutral"
                        : "warn"
                    }
                  >
                    {r.status}
                  </Badge>
                ),
              },
              {
                key: "balance", header: "Balance", align: "right",
                render: (r) => `$${r.balance.toLocaleString()}`,
              },
              {
                key: "equity", header: "Equity", align: "right",
                render: (r) => `$${r.equity.toLocaleString()}`,
              },
              {
                key: "marginLevel", header: "ML %", align: "right",
                render: (r) => r.marginLevel == null ? "—" : `${r.marginLevel}%`,
              },
              { key: "lastTrade", header: "Last Trade" },
              {
                key: "environment", header: "Env", render: (r) => (
                  <Badge tone={r.environment === "LIVE" ? "bad" : r.environment === "DEMO" ? "info" : "warn"}>
                    {r.environment}
                  </Badge>
                ),
              },
              {
                key: "warning", header: "Warn", render: (r) =>
                  r.warning === "NONE" ? <span className="text-fgdim">—</span> :
                  <Badge tone={r.warning === "HIGH" ? "bad" : r.warning === "MED" ? "warn" : "info"}>
                    {r.warning}
                  </Badge>,
              },
              {
                key: "actions", header: "", align: "right", render: (r) => (
                  <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <button className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
                      onClick={() => {
                        const raw = rawById[r.id];
                        setEditing({
                          id: r.id,
                          leverage: raw?.leverage ?? r.leverage,
                          status: (raw?.status ?? "ACTIVE") as RawStatus,
                        });
                      }}>Edit</button>
                    <button className="rounded border border-bad/30 px-1.5 py-0.5 text-2xs text-bad hover:bg-bad/10"
                      onClick={() => handleDeleteAccount(r.id)}
                      title="Delete account">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
      {editing && (
        <ChangeLeverageDialog
          open={!!editing}
          onClose={() => setEditing(null)}
          onSaved={() => setBump((b) => b + 1)}
          accountId={editing.id}
          currentLeverage={editing.leverage}
          currentStatus={editing.status}
        />
      )}

      {/* Open New Account Modal */}
      <Modal open={newAccOpen} onClose={() => { setNewAccOpen(false); setNewAccError(null); }} title="Open New Trading Account" width={540}>
        <div className="space-y-3 text-sm">
          <label className="block">
            <span className="text-xs text-fgdim mb-1 block">Select Client</span>
            <select value={selectedClientId} onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
              {clients.length === 0 && <option value="">Loading clients…</option>}
              {clients.map((cl) => (
                <option key={cl.id} value={cl.id}>{cl.code} — {cl.name}</option>
              ))}
            </select>
          </label>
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
          {newAccError && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{newAccError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => { setNewAccOpen(false); setNewAccError(null); }} disabled={newAccBusy}>Cancel</Button>
            <Button variant="brand" onClick={handleCreateAccount} disabled={newAccBusy || !selectedClientId}>
              {newAccBusy ? "Creating…" : "Open Account"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
