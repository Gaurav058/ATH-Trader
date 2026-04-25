"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataGrid, type Column } from "@/components/data/data-grid";
import type { SecurityEvent } from "@/types";
import { ShieldAlert } from "lucide-react";
import { useApi } from "@/lib/use-api";
import type { Tenant } from "@/lib/api-types";
import { SYNTHETIC_PANELS_HIDDEN, syntheticPanelNotice } from "@/lib/public-prod";

export default function Page() {
  const { data: apiTenants } = useApi<Tenant[]>("/api/tenants");
  // Real security event pipeline TBD; render honest empty until wired.
  const securityEvents: SecurityEvent[] = [];

  // Compute tenant security posture from real data when available
  const tenantPosture = apiTenants ? {
    safe: apiTenants.filter(t => t.security === "SAFE").length,
    guarded: apiTenants.filter(t => t.security === "GUARDED").length,
    elevated: apiTenants.filter(t => t.security === "ELEVATED").length,
    highRisk: apiTenants.filter(t => t.security === "HIGH_RISK").length,
  } : { safe: 0, guarded: 0, elevated: 0, highRisk: 0 };

  const columns: Column<SecurityEvent>[] = [
    { key: "at", header: "When", render: (e) => <span className="mono-tab text-2xs">{e.at}</span> },
    { key: "type", header: "Event", render: (e) => <span className="font-medium">{e.type.replace(/_/g," ").toLowerCase()}</span> },
    { key: "actor", header: "Actor", render: (e) => <span className="mono-tab text-2xs">{e.actor}</span> },
    { key: "source", header: "Source", render: (e) => <span className="text-2xs text-fgdim">{e.source}</span> },
    { key: "severity", header: "Severity", render: (e) => <Badge tone={e.severity === "SAFE" ? "good" : e.severity === "GUARDED" || e.severity === "ELEVATED" ? "warn" : "bad"}>{e.severity.replace("_"," ")}</Badge> },
    { key: "resolved", header: "State", render: (e) => <Badge tone={e.resolved ? "good" : "warn"}>{e.resolved ? "Resolved" : "Open"}</Badge> },
  ];

  const posture = securityEvents.length
    ? Math.round((securityEvents.filter(e => e.resolved).length / securityEvents.length) * 100)
    : 0;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Security & Governance","Cybersecurity Layer"]}
        title="Cybersecurity Layer"
        actions={<Badge tone={posture >= 80 ? "good" : posture >= 50 ? "warn" : "bad"}>Posture {posture}%</Badge>}
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Threat Overview" right={<ShieldAlert className="h-4 w-4 text-bad" />} />
          <CardBody className="space-y-1.5 text-xs">
            <Row k="Admin login anomalies (24h)" v={securityEvents.filter(e => e.type === "ADMIN_LOGIN_ANOMALY").length} />
            <Row k="Brute force attempts (24h)"  v={securityEvents.filter(e => e.type === "BRUTE_FORCE").length} />
            <Row k="Expired / near-expiry certs" v={securityEvents.filter(e => e.type === "CERT_EXPIRY").length} />
            <Row k="Secret expiry warnings"      v={securityEvents.filter(e => e.type === "SECRET_EXPIRY").length} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Admin Access Security" />
          <CardBody className="space-y-1.5 text-xs">
            <Row k="MFA coverage"  v="94%" />
            <Row k="Failed login rate" v="0.8% (24h)" />
            <Row k="Privileged exposure" v="Low" />
            <Row k="Geo anomalies" v="2 flagged" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Tenant Security Posture" right={apiTenants ? <Badge tone="brand">Live</Badge> : <Badge tone="warn">Mock</Badge>} />
          <CardBody className="space-y-1.5 text-xs">
            <Row k="SAFE tenants" v={tenantPosture.safe} />
            <Row k="GUARDED"      v={tenantPosture.guarded} />
            <Row k="ELEVATED"     v={tenantPosture.elevated} />
            <Row k="HIGH_RISK"    v={tenantPosture.highRisk} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Security Events" right={SYNTHETIC_PANELS_HIDDEN ? <Badge tone="warn">Disabled</Badge> : null} />
        <CardBody>
          {SYNTHETIC_PANELS_HIDDEN ? (
            <div className="p-3 text-xs text-fgdim">{syntheticPanelNotice("Security events feed")}</div>
          ) : (
            <DataGrid rows={securityEvents} columns={columns} />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-center justify-between"><span className="text-fgdim">{k}</span><span className="mono-tab">{v}</span></div>;
}
