"use client";
/**
 * Email Drafts — InfraOS operator dashboard for R5.
 *
 * The portal NEVER sends transactional email. Every notification (welcome,
 * renewal, password reset…) is materialised as an EmailDraft row. An InfraOS
 * operator opens this page, previews the rendered HTML, copies the subject
 * and body into their own mail client (Gmail, Outlook, etc.), sends it, then
 * comes back here and clicks "Mark sent". Archive = discard without sending.
 *
 * UI shape:
 *   - Left list pane: filterable (status / kind), shows pending first.
 *   - Right preview pane: subject, recipient, rendered HTML iframe, copy
 *     buttons, send/archive/reopen actions.
 */
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";

type DraftStatus = "PENDING" | "SENT" | "ARCHIVED";
type DraftKind =
  | "WELCOME_BROKER_ADMIN"
  | "PASSWORD_RESET"
  | "RENEWAL_REMINDER"
  | "KYC_UPDATE"
  | "GENERIC";

type Draft = {
  id: string;
  tenantId: string | null;
  kind: DraftKind;
  status: DraftStatus;
  toEmail: string;
  toName: string | null;
  subject: string;
  htmlBody: string;
  textBody: string | null;
  context: unknown;
  createdAt: string;
  createdBy: string | null;
  sentAt: string | null;
  sentBy: string | null;
};

const KIND_LABEL: Record<string, string> = {
  WELCOME_BROKER_ADMIN: "Welcome — Broker Admin",
  PASSWORD_RESET:       "Password reset",
  RENEWAL_REMINDER:     "Renewal reminder",
  KYC_UPDATE:           "KYC update",
  GENERIC:              "Generic",
};

const KIND_TONE: Record<string, "good" | "warn" | "info" | "neutral"> = {
  WELCOME_BROKER_ADMIN: "good",
  PASSWORD_RESET:       "warn",
  RENEWAL_REMINDER:     "warn",
  KYC_UPDATE:           "info",
  GENERIC:              "neutral",
};

export default function Page() {
  const [statusFilter, setStatusFilter] = React.useState<DraftStatus>("PENDING");
  const [kindFilter, setKindFilter] = React.useState<DraftKind | "">("");
  const [tenantFilter, setTenantFilter] = React.useState("");
  const [drafts, setDrafts] = React.useState<Draft[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [bump, setBump] = React.useState(0);

  // ── load list ───────────────────────────────────────────
  React.useEffect(() => {
    setDrafts(null);
    const qs = new URLSearchParams();
    qs.set("status", statusFilter);
    if (kindFilter) qs.set("kind", kindFilter);
    if (tenantFilter.trim()) qs.set("tenantId", tenantFilter.trim());
    apiGet<Draft[]>(`/api/email-drafts?${qs.toString()}&_=${bump}`)
      .then((rows) => {
        setDrafts(rows);
        // Auto-select first row when the previously-selected row is gone.
        if (!rows.some((r) => r.id === selectedId)) {
          setSelectedId(rows[0]?.id ?? null);
        }
      })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, kindFilter, tenantFilter, bump]);

  const selected = React.useMemo(
    () => drafts?.find((d) => d.id === selectedId) ?? null,
    [drafts, selectedId],
  );

  // ── actions ─────────────────────────────────────────────
  // Map each action to the status filter it should land on.
    const FILTER_AFTER: Record<"send" | "archive" | "reopen", "PENDING" | "SENT" | "ARCHIVED"> = {
      send: "SENT",
      archive: "ARCHIVED",
      reopen: "PENDING",
    };

    async function act(action: "send" | "archive" | "reopen") {
      if (!selected) return;
      setBusy(action);
      setErr(null);
      try {
        await apiPatch(`/api/email-drafts/${selected.id}`, { action });
        // Follow the row to its new bucket so the operator can confirm it moved.
        setStatusFilter(FILTER_AFTER[action]);
        setSelectedId(null);
        setBump((b) => b + 1);
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : "Action failed");
      } finally {
        setBusy(null);
      }
    }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setBusy(`copied-${label}`);
      setTimeout(() => setBusy(null), 1200);
    } catch {
      setErr("Clipboard copy failed");
    }
  }

  // ── render ──────────────────────────────────────────────
  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "Email Drafts"]}
        title="Email Drafts"
        actions={
          <Badge tone="info">
            {drafts ? `${drafts.length} ${statusFilter.toLowerCase()}` : "…"}
          </Badge>
        }
      />

      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-xs text-bad">{err}</div>}

      {/* Filters */}
      <Card>
        <CardBody className="grid grid-cols-12 gap-2 text-xs">
          <div className="col-span-3">
            <label className="text-2xs uppercase text-fgdim">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DraftStatus)}
              className="mt-1 w-full rounded border border-line bg-ink-900 p-1"
            >
              <option value="PENDING">Pending</option>
              <option value="SENT">Sent</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <div className="col-span-4">
            <label className="text-2xs uppercase text-fgdim">Kind</label>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as DraftKind | "")}
              className="mt-1 w-full rounded border border-line bg-ink-900 p-1"
            >
              <option value="">Any</option>
              <option value="WELCOME_BROKER_ADMIN">Welcome — Broker Admin</option>
              <option value="PASSWORD_RESET">Password reset</option>
              <option value="RENEWAL_REMINDER">Renewal reminder</option>
              <option value="KYC_UPDATE">KYC update</option>
              <option value="GENERIC">Generic</option>
            </select>
          </div>
          <div className="col-span-5">
            <label className="text-2xs uppercase text-fgdim">Tenant ID</label>
            <input
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              placeholder="BRK-…"
              className="mt-1 w-full rounded border border-line bg-ink-900 p-1 mono-tab"
            />
          </div>
        </CardBody>
      </Card>

      {/* Two-pane layout */}
      <div className="grid grid-cols-12 gap-3">
        {/* List */}
        <Card className="col-span-5">
          <CardHeader title="Drafts" subtitle="Newest first" />
          <CardBody className="p-0 max-h-[70vh] overflow-y-auto">
            {drafts === null ? (
              <div className="p-3 text-xs text-fgdim">Loading…</div>
            ) : drafts.length === 0 ? (
              <div className="p-3 text-xs text-fgdim">No drafts in this filter.</div>
            ) : (
              <ul className="divide-y divide-line">
                {drafts.map((d) => {
                  const active = d.id === selectedId;
                  return (
                    <li key={d.id}>
                      <button
                        onClick={() => setSelectedId(d.id)}
                        className={`block w-full px-3 py-2 text-left text-xs transition-colors ${
                          active ? "bg-brand-500/10 border-l-2 border-brand-500" : "hover:bg-ink-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate flex-1">{d.subject}</span>
                          <Badge tone={KIND_TONE[d.kind] ?? "neutral"}>{d.kind}</Badge>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-2xs text-fgdim">
                          <span className="truncate">→ {d.toEmail}</span>
                          <span className="mono-tab whitespace-nowrap">
                            {new Date(d.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {d.tenantId && (
                          <div className="mt-0.5 text-2xs text-fgdim">tenant: <span className="mono-tab">{d.tenantId}</span></div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Preview */}
        <Card className="col-span-7">
          <CardHeader
            title={selected ? selected.subject : "Preview"}
            subtitle={selected ? `${KIND_LABEL[selected.kind] ?? selected.kind} · ${selected.toEmail}` : "Select a draft to preview"}
            right={
              selected ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => copy(selected.subject, "subject")}
                  >
                    {busy === "copied-subject" ? "Copied" : "Copy subject"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => copy(selected.textBody ?? selected.htmlBody, "text")}
                  >
                    {busy === "copied-text" ? "Copied" : "Copy text body"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => copy(selected.htmlBody, "html")}
                  >
                    {busy === "copied-html" ? "Copied" : "Copy HTML"}
                  </Button>
                </div>
              ) : null
            }
          />
          <CardBody className="space-y-3">
            {!selected ? (
              <div className="py-12 text-center text-xs text-fgdim">No draft selected.</div>
            ) : (
              <>
                {/* Envelope */}
                <div className="rounded border border-line bg-ink-900 p-3 text-xs">
                  <div className="grid grid-cols-12 gap-1">
                    <span className="col-span-2 text-fgdim">To</span>
                    <span className="col-span-10 mono-tab">
                      {selected.toName ? `${selected.toName} <${selected.toEmail}>` : selected.toEmail}
                    </span>
                    <span className="col-span-2 text-fgdim">Subject</span>
                    <span className="col-span-10 font-medium">{selected.subject}</span>
                    <span className="col-span-2 text-fgdim">Status</span>
                    <span className="col-span-10">
                      <Badge tone={selected.status === "PENDING" ? "warn" : selected.status === "SENT" ? "good" : "neutral"}>
                        {selected.status}
                      </Badge>
                      {selected.sentAt && (
                        <span className="ml-2 text-2xs text-fgdim">
                          sent {new Date(selected.sentAt).toLocaleString()}
                        </span>
                      )}
                    </span>
                    {selected.tenantId && (
                      <>
                        <span className="col-span-2 text-fgdim">Tenant</span>
                        <span className="col-span-10 mono-tab">{selected.tenantId}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* HTML preview in iframe (sandboxed, no scripts) */}
                <div className="rounded border border-line overflow-hidden bg-white">
                  <iframe
                    title="Draft preview"
                    sandbox=""
                    srcDoc={selected.htmlBody}
                    className="w-full"
                    style={{ height: "520px", border: 0 }}
                  />
                </div>

                {/* Action bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-2xs text-fgdim">
                    Created {new Date(selected.createdAt).toLocaleString()}
                    {selected.createdBy && (
                      <> · by <span className="mono-tab">{selected.createdBy}</span></>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {selected.status === "PENDING" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-warn/40 text-warn hover:bg-warn/10"
                          onClick={() => act("archive")}
                          disabled={!!busy}
                        >
                          {busy === "archive" ? "…" : "Archive"}
                        </Button>
                        <Button
                          size="sm"
                          variant="brand"
                          onClick={() => act("send")}
                          disabled={!!busy}
                        >
                          {busy === "send" ? "…" : "Mark sent"}
                        </Button>
                      </>
                    )}
                    {selected.status === "SENT" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act("reopen")}
                        disabled={!!busy}
                      >
                        {busy === "reopen" ? "…" : "Reopen → Pending"}
                      </Button>
                    )}
                    {selected.status === "ARCHIVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act("reopen")}
                        disabled={!!busy}
                      >
                        {busy === "reopen" ? "…" : "Restore → Pending"}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="text-2xs text-fgdim">
        Email drafts are operator-sent. Copy subject + body, paste into your own mail client (Gmail, Outlook, etc.),
        send it, then come back here and click <strong>Mark sent</strong>. AVORA CAPITAL itself does not deliver transactional mail.
      </div>
    </div>
  );
}
