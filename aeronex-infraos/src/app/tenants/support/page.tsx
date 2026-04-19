"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { tickets as mockTickets } from "@/lib/mock-data";
import { useApi } from "@/lib/use-api";
import type { SupportTicket as ApiTicket } from "@/lib/api-types";
import type { SupportTicket } from "@/types";
import { NewTicketDialog } from "@/components/dialogs/new-ticket-dialog";
import { AssignTicketDialog } from "@/components/dialogs/assign-ticket-dialog";

function toUITicket(t: ApiTicket): SupportTicket {
  const severityMap: Record<string, SupportTicket["severity"]> = { P1: "CRIT", P2: "HIGH", P3: "MED", P4: "LOW" };
  return {
    id: t.id,
    tenantId: t.tenantId,
    broker: t.tenant?.name ?? t.tenantId,
    category: t.category as SupportTicket["category"],
    module: t.module,
    priority: t.priority,
    severity: severityMap[t.priority] ?? "MED",
    status: t.status,
    assignee: t.assignee ?? "—",
    sla: t.sla,
    createdAt: t.createdAt ? t.createdAt.replace("T", " ").slice(0, 16) : "—",
    firstResponseDue: "—",
  };
}

export default function Page() {
  const [bump, setBump] = React.useState(0);
  const [newOpen, setNewOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ApiTicket | null>(null);
  const [tenantForNew, setTenantForNew] = React.useState<string>("");

  const { data } = useApi<ApiTicket[]>(`/api/tickets?_=${bump}`);
  const liveTickets = data ?? [];
  const rows: SupportTicket[] = data ? liveTickets.map(toUITicket) : mockTickets;
  const rawById: Record<string, ApiTicket> = {};
  liveTickets.forEach((t) => { rawById[t.id] = t; });

  const columns: Column<SupportTicket>[] = [
    { key: "id", header: "Ticket", render: (t) => <span className="mono-tab">{t.id.slice(0, 8)}</span> },
    { key: "broker", header: "Broker", render: (t) => <div><div className="font-medium">{t.broker}</div><div className="text-2xs text-fgdim">{t.tenantId}</div></div> },
    { key: "category", header: "Category", render: (t) => <Badge tone="info">{t.category}</Badge> },
    { key: "module", header: "Module", render: (t) => <span className="text-2xs">{t.module}</span> },
    { key: "priority", header: "Prio", render: (t) => <Badge tone={t.priority === "P1" ? "bad" : t.priority === "P2" ? "warn" : "info"}>{t.priority}</Badge> },
    { key: "sla", header: "SLA", render: (t) => <Badge tone={t.sla === "BREACHED" ? "bad" : t.sla === "DUE_SOON" ? "warn" : "good"}>{String(t.sla).replace("_"," ")}</Badge> },
    { key: "status", header: "Status", render: (t) => <span className="text-2xs">{String(t.status).replace("_"," ")}</span> },
    { key: "assignee", header: "Assignee", render: (t) => <span className="text-2xs">{t.assignee}</span> },
    { key: "createdAt", header: "Created", render: (t) => <span className="mono-tab text-2xs">{t.createdAt}</span> },
    {
      key: "actions", header: "", align: "right", render: (t) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          <button className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
            onClick={() => {
              const raw = rawById[t.id];
              if (raw) setEditing(raw);
            }}>Assign</button>
        </div>
      ),
    },
  ];

  const open = liveTickets.filter(t => t.status === "OPEN").length || mockTickets.filter(t => t.status === "OPEN").length;
  const inProgress = liveTickets.filter(t => t.status === "IN_PROGRESS").length || mockTickets.filter(t => t.status === "IN_PROGRESS").length;
  const breached = liveTickets.filter(t => t.sla === "BREACHED").length || mockTickets.filter(t => t.sla === "BREACHED").length;
  const dueSoon = liveTickets.filter(t => t.sla === "DUE_SOON").length || mockTickets.filter(t => t.sla === "DUE_SOON").length;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Tenants","Tenant Support"]} title="Tenant Support"
        actions={
          <div className="flex items-center gap-2">
            <input
              className="rounded border border-line bg-ink-900 px-2 py-1 text-xs text-fg"
              placeholder="Tenant ID for new ticket…"
              value={tenantForNew}
              onChange={(e) => setTenantForNew(e.target.value)}
            />
            <Button variant="brand" onClick={() => tenantForNew && setNewOpen(true)} disabled={!tenantForNew}>New Ticket</Button>
          </div>
        }
      />
      <div className="grid gap-3 lg:grid-cols-4">
        <Tile label="Open"      value={open} />
        <Tile label="In Progress" value={inProgress} />
        <Tile label="SLA Breached" value={breached} tone="bad" />
        <Tile label="Due Soon"  value={dueSoon} tone="warn" />
      </div>
      <Card>
        <CardHeader title="Broker Tickets" right={<Badge tone="info">Tenant support only — not engineering issues</Badge>} />
        <CardBody>
          <DataGrid rows={rows} columns={columns} />
        </CardBody>
      </Card>

      {tenantForNew && (
        <NewTicketDialog
          open={newOpen}
          onClose={() => setNewOpen(false)}
          onCreated={() => setBump((b) => b + 1)}
          tenantId={tenantForNew}
        />
      )}
      {editing && (
        <AssignTicketDialog
          open={!!editing}
          onClose={() => setEditing(null)}
          onSaved={() => setBump((b) => b + 1)}
          ticketId={editing.id}
          currentStatus={editing.status}
          currentAssignee={editing.assignee}
          currentSla={editing.sla}
        />
      )}
    </div>
  );
}
function Tile({ label, value, tone }: { label: string; value: number; tone?: "good"|"warn"|"bad" }) {
  return (
    <Card>
      <CardBody className="flex items-center justify-between">
        <div>
          <div className="text-2xs uppercase tracking-wider text-fgdim">{label}</div>
          <div className="mono-tab text-xl">{value}</div>
        </div>
        {tone && <Badge tone={tone}>{tone.toUpperCase()}</Badge>}
      </CardBody>
    </Card>
  );
}
