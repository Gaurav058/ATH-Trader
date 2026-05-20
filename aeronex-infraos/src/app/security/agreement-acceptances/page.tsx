"use client";
/**
 * /security/agreement-acceptances — Patch 11 (M2)
 *
 * InfraOS-facing read-only view of the immutable TraderAgreementAcceptance
 * log. Each row is a receipt proving "user X clicked accept on agreement
 * version V at timestamp T from IP A with user-agent UA". This is what
 * compliance (ZS) audits when a regulator subpoenas consent evidence.
 *
 * Read-only by design: the records here cannot be edited or deleted from
 * any UI. Mutations only happen via POST /api/agreement during the trader
 * sign-in flow.
 */
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

type Row = {
  id: string;
  userId: string;
  tenantId: string;
  version: number;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
  agreementHash: string | null;
  user?: { email: string | null; name: string | null } | null;
  tenant?: { name: string | null } | null;
};

type ApiPayload = { items: Row[]; nextCursor: string | null };

export default function Page() {
  const [userIdFilter, setUserIdFilter] = React.useState("");
  const qs = userIdFilter.trim() ? `?userId=${encodeURIComponent(userIdFilter.trim())}` : "";
  const { data, error, loading } = useApi<ApiPayload>(`/api/agreement-acceptances${qs}`);

  const rows = data?.items ?? [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Security & Governance", "Agreement Acceptances"]}
        title="Trader Agreement Acceptance Log"
        actions={<Badge tone="neutral">{rows.length} row{rows.length === 1 ? "" : "s"}</Badge>}
      />
      <p className="text-xs text-fgdim">
        Immutable per-version acceptance receipts. Read-only — sourced from POST /api/agreement.
      </p>

      <Card>
        <CardHeader
          title="Filter"
          subtitle="Filter by traderId (User.id) to show that user's acceptance history. Empty = recent across all users."
        />
        <CardBody>
          <Input
            placeholder="user id (e.g. usr_abc123)"
            value={userIdFilter}
            onChange={(e) => setUserIdFilter(e.target.value)}
            className="mono-tab max-w-md"
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Acceptance receipts" subtitle="Newest first · up to 100 rows" />
        <CardBody className="p-0">
          {loading && <div className="p-4 text-xs text-fgdim">Loading…</div>}
          {error && <div className="p-4 text-xs text-bad">Failed to load acceptances</div>}
          {!loading && !error && rows.length === 0 && (
            <div className="p-4 text-xs text-fgdim">No acceptance records found for the current filter.</div>
          )}
          {rows.length > 0 && (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr>
                  <th className="p-2 text-left">Accepted at</th>
                  <th className="p-2 text-left">Trader</th>
                  <th className="p-2 text-left">Tenant</th>
                  <th className="p-2 text-right">Version</th>
                  <th className="p-2 text-left">IP</th>
                  <th className="p-2 text-left">User agent</th>
                  <th className="p-2 text-left">Agreement hash</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line align-top last:border-none">
                    <td className="p-2 mono-tab whitespace-nowrap">
                      {new Date(r.acceptedAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="p-2">
                      <div>{r.user?.name ?? "—"}</div>
                      <div className="text-2xs text-fgdim mono-tab">{r.user?.email ?? r.userId}</div>
                    </td>
                    <td className="p-2">
                      <div>{r.tenant?.name ?? "—"}</div>
                      <div className="text-2xs text-fgdim mono-tab">{r.tenantId}</div>
                    </td>
                    <td className="p-2 mono-tab text-right">
                      <Badge tone="info">v{r.version}</Badge>
                    </td>
                    <td className="p-2 mono-tab">{r.ip ?? "—"}</td>
                    <td className="p-2 text-2xs text-fgdim break-all max-w-xs">{r.userAgent ?? "—"}</td>
                    <td className="p-2 mono-tab text-2xs break-all">
                      {r.agreementHash ? r.agreementHash.slice(0, 12) + "…" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
