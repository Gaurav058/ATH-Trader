// Patch 03b — INFRA-P2-01 — Replace SSL Calendar mock tenants
// Replaces: aeronex-infraos/src/app/security/ssl/page.tsx
//
// Removes the hardcoded CERTS array (formerly three demo hostnames) and
// reads from /api/ssl-calendar (see 03a-route.ts).
// Falls back to an empty state if the tenant list is empty.
"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { apiPost } from "@/lib/api-client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Cert = {
  host: string;
  issuer: string;
  tenantId: string | null;
  tenantName: string | null;
  env: "LIVE" | "STAGING" | "DEV";
  kind: "BROKER" | "CLIENT";
  status: "LIVE" | "PENDING_DNS" | "VERIFYING" | "FAILED";
  issued: string;
  expires: string;
  auto: boolean;
};

type CalResponse = {
  certs: Cert[];
  summary: { total: number; urgent: number; soon: number; ok: number; manual: number };
  asOf: string;
};

function daysLeft(iso: string) {
  return Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
}
function tone(d: number) {
  return d < 14 ? "bad" : d < 45 ? "warn" : "good";
}

export default function Page() {
  const { data, loading: isLoading, error, refresh: mutate } = useApi<CalResponse>("/api/ssl-calendar");
  const certs = data?.certs ?? [];
  const summary = data?.summary ?? { total: 0, urgent: 0, soon: 0, ok: 0, manual: 0 };

  const [filter, setFilter] = React.useState<"ALL" | "URGENT" | "MANUAL">("ALL");
  const [renewing, setRenewing] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);

  const displayed = React.useMemo(
    () =>
      certs
        .map((c) => ({ ...c, d: daysLeft(c.expires) }))
        .sort((a, b) => a.d - b.d)
        .filter((c) => {
          if (filter === "URGENT") return c.d < 30;
          if (filter === "MANUAL") return !c.auto;
          return true;
        }),
    [certs, filter],
  );

  async function renew(host: string, tenantId: string | null, kind: "BROKER" | "CLIENT") {
    if (!tenantId) {
      setFlash(`Cannot renew ${host}: no tenant binding`);
      return;
    }
    setRenewing(host);
    setFlash(null);
    try {
      // Re-trigger Vercel verify on the binding; the renewal happens via
      // Vercel-managed Let's Encrypt rotation behind the scenes.
      await apiPost(`/api/tenants/${tenantId}/domains`, { kind, action: "verify" });
      setFlash(`Renewal triggered for ${host}`);
      if (mutate) await mutate();
    } catch (e) {
      setFlash(`Renewal failed for ${host}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRenewing(null);
    }
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Security & Governance", "SSL / Certificate Calendar"]}
        title="SSL / Certificate Calendar"
      />

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3 text-center">
          <div className="text-2xs uppercase text-fgdim">Urgent (&lt;14d)</div>
          <div className="text-2xl font-bold text-red-300">{summary.urgent}</div>
        </CardBody></Card>
        <Card><CardBody className="p-3 text-center">
          <div className="text-2xs uppercase text-fgdim">Soon (14-45d)</div>
          <div className="text-2xl font-bold text-amber-300">{summary.soon}</div>
        </CardBody></Card>
        <Card><CardBody className="p-3 text-center">
          <div className="text-2xs uppercase text-fgdim">Healthy (&gt;45d)</div>
          <div className="text-2xl font-bold text-emerald-300">{summary.ok}</div>
        </CardBody></Card>
        <Card><CardBody className="p-3 text-center">
          <div className="text-2xs uppercase text-fgdim">Manual rotation</div>
          <div className="text-2xl font-bold">{summary.manual}</div>
        </CardBody></Card>
      </div>

      <Card>
        <CardHeader
          title="Upcoming renewals"
          right={
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setFilter("ALL")}
                variant={filter === "ALL" ? "default" : "ghost"}
              >All</Button>
              <Button
                onClick={() => setFilter("URGENT")}
                variant={filter === "URGENT" ? "default" : "ghost"}
              >Urgent</Button>
              <Button
                onClick={() => setFilter("MANUAL")}
                variant={filter === "MANUAL" ? "default" : "ghost"}
              >Manual only</Button>
            </div>
          }
        />
        <CardBody className="space-y-2">
          {flash && (
            <div className="rounded border border-fgdim/30 bg-bg/40 p-2 text-sm">{flash}</div>
          )}
          {error ? (
            <div className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              Failed to load SSL calendar: {String(error)}
            </div>
          ) : isLoading ? (
            <div className="p-6 text-center text-fgdim">Loading…</div>
          ) : displayed.length === 0 ? (
            <div className="rounded border border-fgdim/20 bg-bg/40 p-6 text-center text-fgdim">
              {certs.length === 0
                ? "No domain bindings yet. Attach a tenant domain to start tracking certificates."
                : "No certificates match the current filter."}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-2xs uppercase text-fgdim">
                <tr>
                  <th className="text-left p-2">Host</th>
                  <th className="text-left p-2">Tenant</th>
                  <th className="text-left p-2">Issuer</th>
                  <th className="text-left p-2">Env</th>
                  <th className="text-left p-2">Issued</th>
                  <th className="text-left p-2">Expires</th>
                  <th className="text-left p-2">Days</th>
                  <th className="text-left p-2">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {displayed.map((c) => (
                  <tr key={c.host} className="border-t border-fgdim/10">
                    <td className="p-2 mono-tab">{c.host}</td>
                    <td className="p-2">{c.tenantName ?? "—"}</td>
                    <td className="p-2 text-fgdim">{c.issuer}</td>
                    <td className="p-2"><Badge tone={c.env === "LIVE" ? "info" : "warn"}>{c.env}</Badge></td>
                    <td className="p-2 text-fgdim">{c.issued.slice(0, 10)}</td>
                    <td className="p-2">{c.expires.slice(0, 10)}</td>
                    <td className="p-2"><Badge tone={tone(c.d)}>{c.d}d</Badge></td>
                    <td className="p-2"><Badge tone={c.status === "LIVE" ? "good" : c.status === "FAILED" ? "bad" : "warn"}>{c.status}</Badge></td>
                    <td className="p-2">
                      <Button
                        onClick={() => renew(c.host, c.tenantId, c.kind)}
                        disabled={renewing === c.host}
                        variant="ghost"
                      >
                        {renewing === c.host ? "Renewing…" : "Renew"}
                      </Button>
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
