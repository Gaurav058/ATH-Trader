"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";

type HealthService = {
  name: string; group: string; state: string;
  uptime30: number; weight: number; incidents7: number;
};

type ServicesPayload = {
  services: HealthService[];
  feedProviders: Array<{ id: string; name: string; state: string; latencyMs: number; qualityScore: number }>;
  lpSummary: Array<{ id: string; name: string; state: string; region: string }>;
};

type Incident = {
  id: string; title: string; service: string; severity: string;
  status: string; startedAt: string; tenantsImpacted: number;
};

export default function Page() {
  const { data: svcData } = useApi<ServicesPayload>("/api/services");
  const { data: incData } = useApi<Incident[]>("/api/incidents");

  const services = svcData?.services ?? [];
  const incidents = incData ?? [];

  const byGroup: Record<string, HealthService[]> = {};
  services.forEach((s) => { (byGroup[s.group] ||= []).push(s); });

  const score = services.length
    ? Math.round(
        services.reduce((s, x) => s + x.uptime30 * x.weight, 0) /
        Math.max(1, services.reduce((s, x) => s + x.weight, 0))
      )
    : null;
  const band = score === null ? { tone: "info" as const, label: "Awaiting telemetry" } :
               score >= 99 ? { tone: "good" as const, label: "Healthy" } :
               score >= 97 ? { tone: "warn" as const, label: "Stable with Attention" } :
               score >= 90 ? { tone: "warn" as const, label: "Degraded" } :
                             { tone: "bad" as const,  label: "Critical" };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trading Infrastructure","System Health"]}
        title="System Health"
        actions={<Badge tone={band.tone}>{score === null ? band.label : `${band.label} · ${score}%`}</Badge>}
      />

      <Card>
        <CardHeader title="Global Health Ribbon" />
        <CardBody>
          <div className="grid grid-cols-4 gap-2 md:grid-cols-6">
            {services.map((s) => (
              <div key={s.name} className="rounded border border-line bg-ink-800 p-2">
                <div className="flex items-center justify-between">
                  <span className="text-2xs uppercase tracking-wider text-fgdim">{s.group}</span>
                  <Badge tone={s.state === "RUNNING" ? "good" : s.state === "DEGRADED" ? "warn" : "bad"}>{s.state.replace("_"," ")}</Badge>
                </div>
                <div className="mt-1 text-xs font-medium">{s.name}</div>
                <div className="mt-1 flex items-center justify-between text-2xs text-fgdim">
                  <span>w{s.weight}</span>
                  <span className="mono-tab">{s.uptime30}%</span>
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {svcData?.feedProviders && (
        <Card>
          <CardHeader title="Feed Provider Status" right={<Badge tone="info">{svcData.feedProviders.length} providers</Badge>} />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Provider</th>
                  <th className="p-2 text-left">State</th>
                  <th className="p-2 text-right">Latency</th>
                  <th className="p-2 text-right">Quality</th>
                </tr>
              </thead>
              <tbody>
                {svcData.feedProviders.map((f) => (
                  <tr key={f.id} className="border-b border-line last:border-none">
                    <td className="p-2 font-medium">{f.name}</td>
                    <td className="p-2"><Badge tone={f.state === "RUNNING" ? "good" : f.state === "DEGRADED" ? "warn" : "bad"}>{f.state}</Badge></td>
                    <td className="p-2 mono-tab text-right">{f.latencyMs} ms</td>
                    <td className="p-2 mono-tab text-right">{f.qualityScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Service Tiles by Group" />
          <CardBody className="space-y-2">
            {Object.entries(byGroup).map(([g, list]) => (
              <div key={g} className="rounded border border-line bg-ink-800 p-2">
                <div className="mb-1 text-2xs uppercase tracking-wider text-fgdim">{g}</div>
                <div className="flex flex-wrap gap-1">
                  {list.map((s) => (
                    <span key={s.name} className="rounded border border-line bg-ink-900 px-2 py-0.5 text-2xs">
                      {s.name} · <span className="mono-tab">{s.uptime30}%</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Incident Timeline" />
          <CardBody className="p-0">
            {incidents.length === 0 ? (
              <div className="p-4 text-xs text-fgdim">No incidents.</div>
            ) : (
              <ul className="divide-y divide-line text-xs">
                {incidents.map((i) => (
                  <li key={i.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-3 py-2">
                    <span className="mono-tab text-2xs text-fgdim">{typeof i.startedAt === "string" ? i.startedAt.replace("T", " ").slice(0, 16) : i.startedAt}</span>
                    <div>
                      <div className="font-medium">{i.title}</div>
                      <div className="text-2xs text-fgdim">{i.service} · {i.tenantsImpacted} tenants impacted · {i.status}</div>
                    </div>
                    <Badge tone={i.severity === "SEV1" ? "bad" : i.severity === "SEV2" ? "warn" : "info"}>{i.severity}</Badge>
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
