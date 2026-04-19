"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";
import { NewTicketDialog } from "@/components/dialogs/new-ticket-dialog";
import { Plus } from "lucide-react";

type Ticket = {
  id: string; tenantId: string;
  category: string; module: string;
  subject?: string;
  priority: "P1" | "P2" | "P3" | "P4";
  severity: string;
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING" | "RESOLVED" | "APPROVED" | "DENIED";
  assignee: string | null;
  sla: "ON_TRACK" | "DUE_SOON" | "BREACHED";
  createdAt: string;
  requestPayload?: Record<string, string> | null;
  responsePayload?: { accountId?: string } | null;
};

const FILTERS = ["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "ALL"] as const;

export default function Page() {
  const [rows, setRows] = React.useState<Ticket[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<typeof FILTERS[number]>("ALL");
  const [bump, setBump] = React.useState(0);
  const [newTicketOpen, setNewTicketOpen] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  React.useEffect(() => {
    apiGet<Ticket[]>("/api/tickets")
      .then(setRows)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [bump]);

  const visible = rows
    ? (filter === "ALL"
        ? rows
        : filter === "OPEN"
          ? rows.filter((t) => t.status === "OPEN" || t.status === "ASSIGNED")
          : rows.filter((t) => t.status === filter))
    : null;

  const prTone = (p: string) => p === "P1" ? "bad" : p === "P2" ? "warn" : "info";
  const slaTone = (s: string) => s === "BREACHED" ? "bad" : s === "DUE_SOON" ? "warn" : "good";
  const statusTone = (s: string) => {
    if (s === "APPROVED") return "good";
    if (s === "DENIED") return "bad";
    if (s === "RESOLVED") return "good";
    if (s === "IN_PROGRESS") return "brand";
    if (s === "WAITING") return "warn";
    return "neutral";
  };

  return (
    <div className="space-y-3 p-4">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Support", "Tickets"]}
        title="Support Tickets"
        actions={
          <Button variant="brand" onClick={() => setNewTicketOpen(true)}>
            <Plus className="w-4 h-4 mr-1" />New Ticket
          </Button>
        }
      />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      <Card>
        <CardHeader
          title="My Tickets"
          subtitle={visible ? `${visible.length} tickets` : "Loading…"}
          right={
            <div className="flex gap-1 text-2xs">
              {FILTERS.map((f) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={"rounded border px-2 py-0.5 " + (filter === f ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
                  {f.replace("_", " ")}
                </button>
              ))}
            </div>
          }
        />
        <CardBody className="p-0">
          {visible && visible.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Ticket</th>
                  <th className="p-2 text-left">Subject</th>
                  <th className="p-2 text-left">Category</th>
                  <th className="p-2 text-left">Account Type</th>
                  <th className="p-2 text-left">Priority</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">SLA</th>
                  <th className="p-2 text-left">Created</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/support/tickets/${t.id}`} className="text-brand-400 hover:underline">{t.id.slice(0, 8)}</Link></td>
                    <td className="p-2">
                      <span className="text-fg">{t.subject || t.category}</span>
                      {t.status === "APPROVED" && t.responsePayload?.accountId && (
                        <span className="ml-2 text-2xs text-good">→ {t.responsePayload.accountId}</span>
                      )}
                    </td>
                    <td className="p-2"><Badge tone={t.category === "ACCOUNT_OPEN" ? "brand" : "neutral"}>{t.category.replace("_", " ")}</Badge></td>
                    <td className="p-2">
                      {t.category === "ACCOUNT_OPEN" ? (
                        <Badge tone={t.requestPayload?.type === "DEMO" ? "warn" : t.requestPayload?.type === "LIVE" ? "good" : "info"}>
                          {t.requestPayload?.type || "LIVE"}
                        </Badge>
                      ) : (
                        <span className="text-fgdim">—</span>
                      )}
                    </td>
                    <td className="p-2"><Badge tone={prTone(t.priority)}>{t.priority}</Badge></td>
                    <td className="p-2"><Badge tone={statusTone(t.status)}>{t.status.replace("_", " ")}</Badge></td>
                    <td className="p-2"><Badge tone={slaTone(t.sla)}>{t.sla.replace("_", " ")}</Badge></td>
                    <td className="p-2 text-fgdim">{new Date(t.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{visible ? "No tickets in this view." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>

      <NewTicketDialog
        open={newTicketOpen}
        onClose={() => setNewTicketOpen(false)}
        onCreated={() => { setToast("Ticket submitted successfully"); setBump((b) => b + 1); }}
      />
    </div>
  );
}
