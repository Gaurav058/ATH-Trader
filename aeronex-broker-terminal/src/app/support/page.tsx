"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { useApi } from "@/lib/use-api";
import { apiPatch, ApiError } from "@/lib/api-client";
import type { SupportTicket as ApiTicket } from "@/lib/api-types";
import { NewTicketDialog } from "@/components/dialogs/new-ticket-dialog";
import { AssignTicketDialog } from "@/components/dialogs/assign-ticket-dialog";
import { CheckCircle, XCircle } from "lucide-react";

const FILTERS = ["ALL", "OPEN", "ACCOUNT_OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "APPROVED", "DENIED"] as const;

export default function Page() {
  const [bump, setBump] = React.useState(0);
  const [newOpen, setNewOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ApiTicket | null>(null);
  const [reviewing, setReviewing] = React.useState<ApiTicket | null>(null);
  const [filter, setFilter] = React.useState<typeof FILTERS[number]>("ALL");
  const { data } = useApi<ApiTicket[]>(`/api/tickets?_=${bump}`);
  const tickets = data ?? [];
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  const filtered = filter === "ALL"
    ? tickets
    : filter === "ACCOUNT_OPEN"
      ? tickets.filter(t => t.category === "ACCOUNT_OPEN")
      : tickets.filter(t => t.status === filter);

  // Count pending account requests for the badge
  const pendingAccountRequests = tickets.filter(t => t.category === "ACCOUNT_OPEN" && t.status === "OPEN").length;

  const statusTone = (s: string) => {
    if (s === "APPROVED") return "good";
    if (s === "DENIED") return "bad";
    if (s === "RESOLVED") return "good";
    if (s === "IN_PROGRESS") return "brand";
    if (s === "WAITING") return "warn";
    return "neutral";
  };

  const columns: Column<ApiTicket>[] = [
    { key: "id", header: "Ticket", render: (t) => <span className="mono-tab">{t.id.slice(0, 8)}</span> },
    {
      key: "category", header: "Category", render: (t) => (
        <Badge tone={t.category === "ACCOUNT_OPEN" ? "brand" : "info"}>
          {t.category.replace("_", " ")}
        </Badge>
      ),
    },
    { key: "subject", header: "Subject", render: (t) => (
      <div className="max-w-[200px] truncate text-2xs">
        {t.subject || t.module}
        {t.submitterEmail && <span className="text-fgdim ml-1">({t.submitterEmail})</span>}
      </div>
    ) },
    {
      key: "accountType", header: "Account Type", render: (t) => {
        if (t.category !== "ACCOUNT_OPEN") return <span className="text-2xs text-fgdim">—</span>;
        const p = (t.requestPayload ?? {}) as Record<string, string>;
        const acType = p.type || "LIVE";
        return <Badge tone={acType === "DEMO" ? "warn" : acType === "LIVE" ? "good" : "info"}>{acType}</Badge>;
      },
    },
    {
      key: "requestPayload", header: "Details", render: (t) => {
        if (t.category !== "ACCOUNT_OPEN" || !t.requestPayload) return <span className="text-2xs text-fgdim">{t.module}</span>;
        const p = t.requestPayload as Record<string, string>;
        return (
          <div className="flex gap-1">
            <span className="text-2xs text-fgdim">{p.currency} · {p.leverage} · {p.server || "PROD-01"}</span>
          </div>
        );
      },
    },
    { key: "priority", header: "Prio", render: (t) => <Badge tone={t.priority === "P1" ? "bad" : t.priority === "P2" ? "warn" : "info"}>{t.priority}</Badge> },
    { key: "status", header: "Status", render: (t) => <Badge tone={statusTone(t.status)}>{t.status.replace("_", " ")}</Badge> },
    { key: "sla", header: "SLA", render: (t) => <Badge tone={t.sla === "BREACHED" ? "bad" : t.sla === "DUE_SOON" ? "warn" : "good"}>{t.sla.replace("_", " ")}</Badge> },
    { key: "createdAt", header: "Created", render: (t) => <span className="mono-tab text-2xs">{t.createdAt?.replace("T", " ").slice(0, 16)}</span> },
    {
      key: "actions", header: "", align: "right", render: (t) => (
        <div className="flex items-center gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
          {/* Show Approve/Deny for ACCOUNT_OPEN tickets that are still OPEN */}
          {t.category === "ACCOUNT_OPEN" && (t.status === "OPEN" || t.status === "ASSIGNED" || t.status === "IN_PROGRESS") && (
            <button
              className="rounded border border-good/40 bg-good/10 px-2 py-0.5 text-2xs text-good hover:bg-good/20"
              onClick={() => setReviewing(t)}
            >
              Review
            </button>
          )}
          {t.status === "APPROVED" && t.responsePayload && (
            <span className="text-2xs text-good font-medium">{(t.responsePayload as Record<string, string>).accountId}</span>
          )}
          {t.status === "DENIED" && (
            <span className="text-2xs text-bad">Denied</span>
          )}
          <button className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
            onClick={() => setEditing(t)}>Manage</button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader crumbs={["Support", "Support Tickets"]} title="Support Tickets"
        actions={
          <div className="flex items-center gap-2">
            {pendingAccountRequests > 0 && (
              <Badge tone="warn">{pendingAccountRequests} pending account request{pendingAccountRequests > 1 ? "s" : ""}</Badge>
            )}
            <Button variant="brand" onClick={() => setNewOpen(true)}>New Ticket</Button>
          </div>
        }
      />

      {/* Filter bar */}
      <div className="flex gap-1 text-2xs">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={"rounded border px-2 py-1 " + (filter === f ? "border-brand-500/40 bg-brand-500/10 text-fg" : "border-line bg-ink-800 text-fgdim hover:bg-ink-700")}>
            {f.replace("_", " ")}
            {f === "ACCOUNT_OPEN" && pendingAccountRequests > 0 && (
              <span className="ml-1 rounded-full bg-warn/20 px-1.5 text-warn">{pendingAccountRequests}</span>
            )}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader title={`${filtered.length} tickets`} />
        <CardBody className="p-0">
          <DataGrid rows={filtered} columns={columns} />
        </CardBody>
      </Card>

      <NewTicketDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={() => setBump((b) => b + 1)} />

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

      {reviewing && (
        <AccountRequestReviewModal
          ticket={reviewing}
          onClose={() => setReviewing(null)}
          onDone={(msg) => { setReviewing(null); setToast(msg); setBump((b) => b + 1); }}
        />
      )}
    </div>
  );
}

/* ─── Account Request Review Modal ─── */

function AccountRequestReviewModal({
  ticket, onClose, onDone,
}: {
  ticket: ApiTicket;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [denyReason, setDenyReason] = React.useState("");
  const [showDeny, setShowDeny] = React.useState(false);

  const payload = (ticket.requestPayload ?? {}) as Record<string, string>;

  async function handleApprove() {
    setBusy(true); setErr(null);
    try {
      const result = await apiPatch<ApiTicket>(`/api/tickets/${ticket.id}`, { status: "APPROVED" });
      const accId = (result.responsePayload as Record<string, string>)?.accountId ?? "new account";
      onDone(`Approved — Account ${accId} created for ${ticket.submitterEmail || "client"}`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Approval failed");
    } finally { setBusy(false); }
  }

  async function handleDeny() {
    if (!denyReason.trim()) { setErr("Please provide a reason for denial"); return; }
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/tickets/${ticket.id}`, { status: "DENIED", denyReason: denyReason.trim() });
      onDone(`Ticket denied — ${ticket.submitterEmail || "client"} will be notified`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Denial failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title="Review Account Request" width={520}>
      <div className="space-y-3">
        {/* Requestor info */}
        <div className="rounded border border-line bg-ink-900 p-3 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-fgdim">Submitted by</span>
            <span className="text-fg font-medium">{ticket.submitterEmail || "Unknown"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-fgdim">Date</span>
            <span className="mono-tab">{new Date(ticket.createdAt).toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-fgdim">Ticket ID</span>
            <span className="mono-tab">{ticket.id.slice(0, 12)}</span>
          </div>
        </div>

        {/* Requested account details */}
        <div className="rounded border border-brand-500/30 bg-brand-500/5 p-3">
          <div className="text-xs font-medium text-fg mb-2">Requested Account Configuration</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-fgdim">Type:</span> <span className="font-medium text-fg">{payload.type || "LIVE"}</span></div>
            <div><span className="text-fgdim">Currency:</span> <span className="font-medium text-fg">{payload.currency || "USD"}</span></div>
            <div><span className="text-fgdim">Leverage:</span> <span className="font-medium text-fg">{payload.leverage || "1:100"}</span></div>
            <div><span className="text-fgdim">Server:</span> <span className="font-medium text-fg">{payload.server || "PROD-01"}</span></div>
          </div>
        </div>

        {/* Client notes */}
        {ticket.description && (
          <div className="rounded border border-line bg-ink-900 p-2 text-xs">
            <span className="text-fgdim">Client notes:</span> <span className="text-fg">{ticket.description}</span>
          </div>
        )}

        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}

        {!showDeny ? (
          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setShowDeny(true)} disabled={busy}>
              <XCircle className="w-4 h-4 mr-1" />Deny Request
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button variant="brand" onClick={handleApprove} disabled={busy}>
                <CheckCircle className="w-4 h-4 mr-1" />{busy ? "Approving…" : "Approve & Create Account"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 border-t border-line pt-3">
            <label className="block text-xs">
              <span className="text-fgdim mb-1 block">Reason for denial *</span>
              <textarea
                value={denyReason}
                onChange={(e) => setDenyReason(e.target.value)}
                placeholder="e.g. KYC not completed, max accounts reached, insufficient documentation..."
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs min-h-[60px]"
                rows={2}
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowDeny(false)} disabled={busy}>Back</Button>
              <Button variant="danger" onClick={handleDeny} disabled={busy}>
                {busy ? "Denying…" : "Confirm Deny"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
