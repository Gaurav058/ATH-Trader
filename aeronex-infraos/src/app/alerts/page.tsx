"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useSSE } from "@/lib/use-sse";
import { useApi } from "@/lib/use-api";
import type { Tenant } from "@/lib/api-types";
import type { SecurityEvent } from "@/types";
import { SYNTHETIC_PANELS_HIDDEN, syntheticPanelNotice } from "@/lib/public-prod";

type LiveIncident = {
  id: string;
  title: string;
  service: string;
  severity: "SEV1" | "SEV2" | "SEV3" | "SEV4";
  status: "INVESTIGATING" | "IDENTIFIED" | "MITIGATED" | "RESOLVED";
  openedAt: string;
};

export default function Page() {
  const { data: apiTenants } = useApi<Tenant[]>("/api/tenants");
  const tenantAlerts = apiTenants
    ? apiTenants.filter(t => t.security === "HIGH_RISK" || t.lifecycle === "SUSPENDED" || t.lifecycle === "RESTRICTED")
    : [];

  const { data: liveIncidents, status: sseStatus, lastEventAt } = useSSE<LiveIncident[]>("/api/incidents/stream", "incident");
  const incidents = liveIncidents ?? [];
  const securityEvents: SecurityEvent[] = [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Command Center","Alerts"]}
        title="Alerts"
        actions={
          <div className="flex items-center gap-2">
            {sseStatus === "open"
              ? <Badge tone="brand">Live stream</Badge>
              : sseStatus === "connecting"
                ? <Badge tone="info">Connecting…</Badge>
                : <Badge tone="warn">Offline</Badge>}
            {lastEventAt && <span className="text-2xs text-fgdim">last {new Date(lastEventAt).toLocaleTimeString()}</span>}
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Tenant Alerts" right={<Badge tone="bad">{tenantAlerts.length}</Badge>} />
          <CardBody className="p-0">
            {tenantAlerts.length === 0 ? (
              <div className="p-4 text-xs text-fgdim">No tenant alerts.</div>
            ) : (
              <ul className="divide-y divide-line text-xs">
                {tenantAlerts.map(t => (
                  <li key={t.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <div className="font-medium">{t.name}</div>
                      <div className="text-2xs text-fgdim">{t.id} · {t.region}</div>
                    </div>
                    <Badge tone="bad">{t.security.replace("_", " ")}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Incidents" right={<Badge tone="warn">{incidents.filter(i => i.status !== "RESOLVED").length}</Badge>} />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {incidents.map(i => (
                <li key={i.id} className="flex items-center justify-between px-3 py-2 hover:bg-ink-800">
                  <Link href={`/alerts/${i.id}`} className="flex-1">
                    <div className="font-medium text-brand-400 hover:underline">{i.title}</div>
                    <div className="text-2xs text-fgdim">{i.service} · {i.status}</div>
                  </Link>
                  <Badge tone={i.severity === "SEV1" ? "bad" : i.severity === "SEV2" ? "warn" : "info"}>{i.severity}</Badge>
                </li>
              ))}
              {!incidents.length && (
                <li className="px-3 py-6 text-center text-2xs text-fgdim">No active incidents.</li>
              )}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Security" right={<Badge tone={SYNTHETIC_PANELS_HIDDEN ? "warn" : "bad"}>{SYNTHETIC_PANELS_HIDDEN ? "Disabled" : securityEvents.filter(e => !e.resolved).length}</Badge>} />
          <CardBody className="p-0">
            {SYNTHETIC_PANELS_HIDDEN ? (
              <div className="p-4 text-xs text-fgdim">{syntheticPanelNotice("Security events feed")}</div>
            ) : (
              <ul className="divide-y divide-line text-xs">
                {securityEvents.map(e => (
                  <li key={e.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <div className="font-medium">{e.type.replace(/_/g," ").toLowerCase()}</div>
                      <div className="text-2xs text-fgdim">{e.actor}</div>
                    </div>
                    <Badge tone={e.severity === "SAFE" ? "good" : e.severity === "GUARDED" || e.severity === "ELEVATED" ? "warn" : "bad"}>{e.severity.replace("_"," ")}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
