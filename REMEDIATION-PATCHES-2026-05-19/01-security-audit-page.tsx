// Patch 01 — INFRA-P1-01
// Replaces: aeronex-infraos/src/app/security/audit/page.tsx
//
// Fixes the "Application error: a client-side exception" that was triggering
// when the audit grid was empty or any row had null actor/role/action/target.
// The root cause: the search filter called .toLowerCase() on potentially
// non-string values without coercion. We:
//   1. Coerce each filter field to string with a null-safe helper.
//   2. Memoise the lowercased query so we don't re-lowercase per row.
//   3. Show an empty-state message instead of an empty grid when there
//      are no rows (better UX for new tenants with no audit history).
"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DataGrid, type Column } from "@/components/data/data-grid";
import type { AuditEntry } from "@/types";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { toAudit } from "@/lib/adapters";
import type { AuditEntry as ApiAudit } from "@/lib/api-types";

// Null-safe string coercion — protects against any nullable field on
// the wire (actorLabel can be empty if the audit() caller passed
// undefined; targetId is genuinely optional in the schema).
const s = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

export default function Page() {
  const [q, setQ] = React.useState("");
  const { data, loading: isLoading, error } = useApi<ApiAudit[]>("/api/audit?limit=200");
  const audit: AuditEntry[] = React.useMemo(
    () => (data ? data.map(toAudit) : []),
    [data],
  );

  const needle = q.trim().toLowerCase();
  const rows = React.useMemo(() => {
    if (!needle) return audit;
    return audit.filter((a) =>
      [a.actor, a.action, a.target, a.role].some((v) =>
        s(v).toLowerCase().includes(needle),
      ),
    );
  }, [audit, needle]);

  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "When", render: (a) => <span className="mono-tab text-2xs">{a.at}</span> },
    { key: "actor", header: "Actor", render: (a) => (
        <div><div>{s(a.actor) || "—"}</div><div className="text-2xs text-fgdim">{s(a.role) || "system"}</div></div>
      ) },
    { key: "action", header: "Action", render: (a) => s(a.action) || "—" },
    { key: "target", header: "Target", render: (a) => <span className="mono-tab">{s(a.target) || "—"}</span> },
    { key: "severity", header: "Severity", render: (a) => (
        <Badge tone={a.severity === "CRIT" ? "bad" : a.severity === "WARN" ? "warn" : "info"}>
          {s(a.severity) || "INFO"}
        </Badge>
      ) },
  ];

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Security & Governance", "Audit Logs"]} title="Audit Logs" />
      <Card>
        <CardHeader
          title="Event Stream"
          right={<Badge tone="info">Immutable · append-only</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search actor, action, target…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-[320px]"
            />
            <span className="text-2xs text-fgdim">
              {isLoading ? "Loading…" : `${rows.length} of ${audit.length} entries`}
            </span>
          </div>
          {error ? (
            <div className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              Failed to load audit log: {String(error)}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded border border-fgdim/20 bg-bg/40 p-6 text-center text-fgdim">
              {audit.length === 0
                ? "No audit entries yet. Operator actions will appear here as they happen."
                : "No entries match your search."}
            </div>
          ) : (
            <DataGrid rows={rows} columns={columns} />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
