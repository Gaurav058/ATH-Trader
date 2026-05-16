"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid } from "@/components/data/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import { toClient, type ApiClient } from "@/lib/adapters";
import type { Client } from "@/types";
import * as React from "react";
import Link from "next/link";
import { FreezeClientDialog } from "@/components/dialogs/freeze-client-dialog";
import { BulkStatusDialog } from "@/components/dialogs/bulk-status-dialog";
import { NewClientDialog } from "@/components/dialogs/new-client-dialog";
import { Plus } from "lucide-react";

type RawStatus = "ACTIVE" | "FROZEN" | "CLOSED";

export default function ClientsPage() {
  const { setDrawerOpen, setDrawerEntity } = useShell();
  const [bump, setBump] = React.useState(0);
  const [editing, setEditing] = React.useState<{ id: string; status: RawStatus } | null>(null);
  const [selected, setSelected] = React.useState<Record<string, boolean>>({});
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [newOpen, setNewOpen] = React.useState(false);
  const [filterName, setFilterName] = React.useState("");
  const [filterCountry, setFilterCountry] = React.useState("");
  const [activeFilters, setActiveFilters] = React.useState<{ name: string; country: string }>({ name: "", country: "" });
  const toggleOne = (id: string) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const { data } = useApi<ApiClient[]>(`/api/clients?_=${bump}`);
  const allClients: Client[] = data ? data.map(toClient) : [];
  const clients = allClients.filter((c) => {
    if (activeFilters.name && !c.name.toLowerCase().includes(activeFilters.name.toLowerCase()) && !c.id.toLowerCase().includes(activeFilters.name.toLowerCase())) return false;
    if (activeFilters.country && !c.country?.toLowerCase().includes(activeFilters.country.toLowerCase())) return false;
    return true;
  });
  // Key by code since toClient maps c.code → r.id in the grid
  const rawById: Record<string, ApiClient> = {};
  (data ?? []).forEach((c) => { rawById[c.code] = c; });
  // Selected checkboxes track client codes (CL-XXXX from grid r.id).
  // Resolve to Prisma cuid IDs for API calls (bulk-status expects Prisma IDs).
  const selectedCodes = React.useMemo(() => Object.keys(selected).filter(k => selected[k]), [selected]);
  const selectedIds = React.useMemo(
    () => selectedCodes.map(code => rawById[code]?.id ?? code).filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedCodes, data]
  );
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); } }, [toast]);

  const exportCSV = () => {
    const headers = ["Client ID", "Name", "Email", "Country", "Status", "Owner", "Accounts", "KYC", "Restrictions", "Finance Warn", "Last Activity"];
    const rows = clients.map((c) => [
      c.id,
      c.name,
      rawById[c.id]?.email ?? "—",
      c.country ?? "—",
      c.status,
      c.owner ?? "—",
      c.accounts ?? 0,
      c.kyc,
      c.restrictions ?? 0,
      c.financeWarn ? "WARN" : "OK",
      c.lastActivity ?? "—",
    ]);
    const csvContent = [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `clients-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    setToast("Export complete");
  };

  return (
    <div className="space-y-3">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Clients", "All Clients"]}
        title="Clients"
        actions={
          <>
            {selectedIds.length > 0 && (
              <Button variant="outline" onClick={() => setBulkOpen(true)}>
                Bulk Status ({selectedIds.length})
              </Button>
            )}
            <Button variant="outline" onClick={exportCSV}>Export CSV</Button>
            <Button variant="brand" onClick={() => setNewOpen(true)}>
              <Plus className="mr-1 h-3 w-3" /> New Client
            </Button>
          </>
        }
      />
      <Card>
        <CardHeader
          title="Filter"
          right={
            <div className="flex items-center gap-2">
              <Input placeholder="Search name or ID…" className="w-56" value={filterName} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterName(e.target.value)} />
              <Input placeholder="Country" className="w-24" value={filterCountry} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilterCountry(e.target.value)} />
              <Button size="sm" onClick={() => setActiveFilters({ name: filterName, country: filterCountry })}>Apply</Button>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataGrid
            rows={clients}
            onRowClick={(r) =>
              (setDrawerEntity({ kind: "Client", id: r.id, title: r.name }), setDrawerOpen(true))
            }
            columns={[
              {
                key: "_sel", header: "", align: "left", render: (r) => (
                  <input
                    type="checkbox"
                    checked={!!selected[r.id]}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleOne(r.id)}
                  />
                ),
              },
              { key: "id", header: "Client ID", render: (r) => {
                const raw = rawById[r.id];
                return <Link href={`/clients/${raw?.id ?? r.id}`} className="text-brand-400 hover:underline font-mono" onClick={(e) => e.stopPropagation()}>{r.id}</Link>;
              } },
              { key: "name", header: "Name" },
              { key: "email", header: "Login Email", render: (r) => {
                return <span className="text-2xs text-fgdim">{rawById[r.id]?.email ?? "—"}</span>;
              } },
              { key: "country", header: "Country" },
              {
                key: "status", header: "Status", render: (r) => (
                  <Badge
                    tone={
                      r.status === "ACTIVE"
                        ? "good"
                        : r.status === "FROZEN"
                        ? "bad"
                        : r.status === "RESTRICTED"
                        ? "warn"
                        : "info"
                    }
                  >
                    {r.status}
                  </Badge>
                ),
              },
              { key: "owner", header: "Owner" },
              { key: "accounts", header: "Accounts", align: "right" },
              {
                key: "kyc", header: "KYC", render: (r) => (
                  <Badge
                    tone={r.kyc === "VERIFIED" ? "good" : r.kyc === "PENDING" ? "warn" : "bad"}
                  >
                    {r.kyc}
                  </Badge>
                ),
              },
              {
                key: "restrictions", header: "Restr.", align: "right", render: (r) =>
                  r.restrictions > 0 ? <Badge tone="warn">{r.restrictions}</Badge> : "—",
              },
              {
                key: "financeWarn", header: "Finance", render: (r) =>
                  r.financeWarn ? <Badge tone="warn">WARN</Badge> : <span className="text-fgdim">—</span>,
              },
              { key: "lastActivity", header: "Last Activity" },
              {
                key: "actions", header: "", align: "right", render: (r) => (
                  <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
                      onClick={() => {
                        const raw = rawById[r.id];
                        const s = (raw?.status ?? "ACTIVE") as RawStatus;
                        setEditing({ id: raw?.id ?? r.id, status: s });
                      }}
                    >
                      Status
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
      <BulkStatusDialog
        open={bulkOpen}
        ids={selectedIds}
        onClose={() => setBulkOpen(false)}
        onDone={() => { setSelected({}); setBump(b => b + 1); }}
      />
      <NewClientDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={() => { setBump(b => b + 1); setToast("Client onboarded"); }}
      />
      {editing && (
        <FreezeClientDialog
          open={!!editing}
          onClose={() => setEditing(null)}
          onSaved={() => setBump((b) => b + 1)}
          clientId={editing.id}
          currentStatus={editing.status}
        />
      )}
    </div>
  );
}
