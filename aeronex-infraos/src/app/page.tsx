"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { SummaryCard } from "@/components/data/summary-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useShell } from "@/components/shell/shell-context";
import { Activity, AlertOctagon, Building2, HeartPulse, ShieldAlert, Receipt, Bell } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { SYNTHETIC_PANELS_HIDDEN, syntheticPanelNotice } from "@/lib/public-prod";

const EMPTY_SUMMARY = {
  totalTenants: 0,
  liveTenants: 0,
  restricted: 0,
  overduePayments: 0,
  openIncidents: 0,
  criticalAlerts: 0,
};

type DashboardData = {
  summary: {
    totalTenants: number;
    liveTenants: number;
    restricted: number;
    overduePayments: number;
    openIncidents: number;
    criticalAlerts: number;
  };
  tenants: Array<{
    id: string; name: string; region: string; lifecycle: string;
    environment: string; security: string; payment: string;
  }>;
  incidents: Array<{
    id: string; title: string; service: string; severity: string;
    status: string; startedAt: string; tenantsImpacted: number;
  }>;
  audit: Array<{
    id: string; at: string; actor: string; role: string;
    action: string; targetType: string; targetId: string | null;
    severity: string;
  }>;
};

type ServiceData = {
  services: Array<{
    name: string; group: string; state: string;
    uptime30: number; weight: number; incidents7: number;
  }>;
};

export default function Page() {
  const { openEntity } = useShell();
  const { data: dashData } = useApi<DashboardData>("/api/dashboard");
  const { data: svcData } = useApi<ServiceData>("/api/services");

  // No mock fallback: render truthful empty state when API is unavailable
  const summary = dashData?.summary ?? EMPTY_SUMMARY;
  const tenants = dashData?.tenants ?? [];
  const incidents = dashData?.incidents ?? [];
  const auditEntries = dashData?.audit ?? [];
  // Service health: only render live data; no hardcoded uptime % placeholders.
  const services = svcData?.services ?? [];
  const hasServiceData = services.length > 0;

  const avgHealth = hasServiceData
    ? Math.round(
        services.reduce((s, x) => s + x.uptime30 * x.weight, 0) /
        Math.max(1, services.reduce((s, x) => s + x.weight, 0))
      )
    : null;
  const healthBand = avgHealth === null
    ? "Awaiting telemetry"
    : avgHealth >= 99 ? "Healthy" : avgHealth >= 97 ? "Stable" : "Degraded";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Command Center", "Dashboard"]}
        title="Provider Control Dashboard"
        actions={<Badge tone={avgHealth === null ? "info" : avgHealth >= 99 ? "good" : avgHealth >= 97 ? "warn" : "bad"}>
          {avgHealth === null ? "Platform — Awaiting telemetry" : `Platform ${healthBand} · ${avgHealth}%`}
        </Badge>}
      />

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        <SummaryCard label="Total Tenants"   value={summary.totalTenants} icon={Building2} />
        <SummaryCard label="Live"            value={summary.liveTenants}  tone="good"  icon={Activity} />
        <SummaryCard label="Restricted"      value={summary.restricted}    tone="bad"   icon={AlertOctagon} />
        <SummaryCard label="Overdue"         value={summary.overduePayments} tone="warn" icon={Receipt} />
        <SummaryCard label="Open Incidents"  value={summary.openIncidents} tone="warn"  icon={HeartPulse} />
        <SummaryCard label="Critical Alerts" value={summary.criticalAlerts} tone="bad"  icon={Bell} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Tenant Health Leaderboard" right={<Badge tone="info">Top 5 by risk</Badge>} />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {tenants
                .slice(0, 5)
                .map((t) => (
                <li key={t.id}
                    onClick={() => openEntity({ kind: "tenant", id: t.id })}
                    className="flex cursor-pointer items-center justify-between px-3 py-2 hover:bg-ink-800">
                  <div>
                    <div className="font-medium">{t.name}</div>
                    <div className="text-2xs text-fgdim">{t.id} · {t.region} · {t.environment}</div>
                  </div>
                  <div className="flex items-center gap-2 text-2xs">
                    <Badge tone={t.lifecycle === "LIVE" ? "good" : t.lifecycle === "SUSPENDED" ? "bad" : "warn"}>{t.lifecycle}</Badge>
                    <Badge tone={t.security === "SAFE" ? "good" : t.security === "HIGH_RISK" || t.security === "CRITICAL" ? "bad" : "warn"}>{t.security.replace("_", " ")}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Open Incidents" right={<Badge tone="warn">{incidents.filter(i => i.status !== "RESOLVED").length}</Badge>} />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {incidents.map((i) => (
                <li key={i.id}
                    onClick={() => openEntity({ kind: "incident", id: i.id })}
                    className="flex cursor-pointer items-start justify-between gap-2 px-3 py-2 hover:bg-ink-800">
                  <div>
                    <div className="font-medium">{i.title}</div>
                    <div className="text-2xs text-fgdim">{i.service} · {typeof i.startedAt === "string" ? i.startedAt.replace("T", " ").slice(0, 16) : i.startedAt}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={i.severity === "SEV1" ? "bad" : i.severity === "SEV2" ? "warn" : "info"}>{i.severity}</Badge>
                    <span className="text-2xs text-fgdim">{i.status}</span>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Security Events" right={<ShieldAlert className="h-4 w-4 text-bad" />} />
          <CardBody className="p-0">
            <div className="p-3 text-xs text-fgdim">{SYNTHETIC_PANELS_HIDDEN ? syntheticPanelNotice("Security events feed") : "Awaiting security events feed."}</div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Service Health" />
          <CardBody className="p-0">
            {hasServiceData ? (
              <div className="grid grid-cols-2 gap-0.5 p-0.5">
                {services.map((s) => (
                  <div key={s.name} className="rounded bg-ink-800 p-2 text-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{s.name}</span>
                      <Badge tone={s.state === "RUNNING" ? "good" : s.state === "DEGRADED" ? "warn" : "bad"}>{s.state.replace("_"," ")}</Badge>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-fgdim">
                      <span>{s.group}</span>
                      <span className="mono-tab">{s.uptime30}% · {s.incidents7} inc</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 text-xs text-fgdim">
                Awaiting service telemetry. Hardcoded uptime placeholders have been removed;
                this widget will populate once the live /api/services telemetry stream is connected.
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent Audit Trail" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {auditEntries.map((a) => {
                const at = typeof a.at === "string" ? a.at.replace("T", " ").slice(0, 16) : String(a.at);
                const actor = String(a.actor ?? "");
                const role = String(a.role ?? "");
                const action = String(a.action ?? "");
                const target = `${a.targetType ?? ""}${a.targetId ? `:${a.targetId}` : ""}`;
                const severity = String(a.severity ?? "INFO");
                return (
                  <li key={String(a.id)} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-3 py-2">
                    <span className="mono-tab text-2xs text-fgdim">{at}</span>
                    <div>
                      <div>{action}</div>
                      <div className="text-2xs text-fgdim">{actor} · {role} → {target}</div>
                    </div>
                    <Badge tone={severity === "CRIT" ? "bad" : severity === "WARN" ? "warn" : "info"}>{severity}</Badge>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
