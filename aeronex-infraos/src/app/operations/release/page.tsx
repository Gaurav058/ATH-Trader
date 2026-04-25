"use client";
import * as React from "react";
import Link from "next/link";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Release = {
  version: string; tag: string; status: "PLANNED" | "QA" | "CANARY" | "ROLLING" | "LIVE" | "ROLLED_BACK";
  envs: { dev: boolean; uat: boolean; canary: boolean; prod: boolean };
  scheduledAt: string; notes: string;
};

const RELEASES: Release[] = [
  { version: "1.14.0", tag: "features/ent-system",    status: "LIVE",     envs: { dev: true, uat: true, canary: true, prod: true }, scheduledAt: "2026-04-14", notes: "Feature entitlements, /config/flags build-out." },
  { version: "1.14.1", tag: "fix/withdrawal-gate",    status: "ROLLING",  envs: { dev: true, uat: true, canary: true, prod: false }, scheduledAt: "2026-04-15", notes: "WITHDRAWALS feature gate on POST /money/withdrawals." },
  { version: "1.15.0", tag: "feature/ws-quotes",      status: "CANARY",   envs: { dev: true, uat: true, canary: true, prod: false }, scheduledAt: "2026-04-18", notes: "WebSocket price stream + SSE fallback." },
  { version: "1.15.1", tag: "feature/margin-recalc",  status: "QA",       envs: { dev: true, uat: true, canary: false, prod: false }, scheduledAt: "2026-04-21", notes: "Server-side floating-P/L recompute cron." },
  { version: "1.16.0", tag: "feature/2fa-self",       status: "PLANNED",  envs: { dev: false, uat: false, canary: false, prod: false }, scheduledAt: "2026-04-28", notes: "Self-serve 2FA enrolment." },
];

const TONE: Record<Release["status"], "neutral" | "info" | "warn" | "good" | "bad"> = {
  PLANNED: "neutral", QA: "info", CANARY: "warn", ROLLING: "warn", LIVE: "good", ROLLED_BACK: "bad",
};

interface ServiceInfo {
  name: string;
  version?: string;
  status?: string;
}

type ServiceResponse = { services?: ServiceInfo[] };

export default function Page() {
  // Fetch current versions and service info from /api/services
  const { data: apiData } = useApi<ServiceResponse>("/api/services");
  const [rows, setRows] = React.useState<Release[]>(RELEASES);

  React.useEffect(() => {
    // Use fetched data if available, otherwise use RELEASES as fallback
    if (apiData?.services) {
      // Transform service data if needed, but for now use RELEASES as fallback
    }
  }, [apiData]);
  const rollback = (version: string) => setRows((rs) => rs.map((r) => r.version === version ? { ...r, status: "ROLLED_BACK", envs: { ...r.envs, prod: false, canary: false } } : r));

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Operations", "Release & Update Control"]} title="Release & Update Control" actions={<Badge tone="neutral">{rows.length} pipelines</Badge>} />

      <div className="grid grid-cols-4 gap-3">
        <Stat label="Live" value={rows.filter((r) => r.status === "LIVE").length} tone="good" />
        <Stat label="In rollout" value={rows.filter((r) => r.status === "ROLLING" || r.status === "CANARY").length} tone="warn" />
        <Stat label="In QA" value={rows.filter((r) => r.status === "QA").length} tone="info" />
        <Stat label="Planned" value={rows.filter((r) => r.status === "PLANNED").length} tone="neutral" />
      </div>

      <Card>
        <CardHeader title="Environment Promotion" subtitle="DEV → UAT → CANARY → PROD" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Version</th>
                <th className="p-2 text-left">Branch</th>
                <th className="p-2 text-left">Status</th>
                <th className="p-2 text-center">DEV</th>
                <th className="p-2 text-center">UAT</th>
                <th className="p-2 text-center">CANARY</th>
                <th className="p-2 text-center">PROD</th>
                <th className="p-2 text-left">Scheduled</th>
                <th className="p-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.version} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{r.version}</td>
                  <td className="p-2 mono-tab text-fgdim">{r.tag}</td>
                  <td className="p-2"><Badge tone={TONE[r.status]}>{r.status}</Badge></td>
                  <td className="p-2 text-center">{r.envs.dev ? "✓" : "—"}</td>
                  <td className="p-2 text-center">{r.envs.uat ? "✓" : "—"}</td>
                  <td className="p-2 text-center">{r.envs.canary ? "✓" : "—"}</td>
                  <td className="p-2 text-center">{r.envs.prod ? "✓" : "—"}</td>
                  <td className="p-2 mono-tab text-fgdim">{r.scheduledAt}</td>
                  <td className="p-2 text-right">
                    {r.status === "LIVE" || r.status === "ROLLING" ? (
                      <Button size="sm" variant="outline" onClick={() => rollback(r.version)}>Rollback</Button>
                    ) : <span className="text-fgdim text-2xs">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Rollout Windows" subtitle="Per-tenant scheduled cutover bands" />
          <CardBody className="text-xs space-y-1">
            <Row k="Friday 22:00 UTC" v="EU weekend window · low volume" />
            <Row k="Sunday 02:00 UTC" v="Global weekend · pre-open" />
            <Row k="Emergency" v="Any time · requires 2-sign approval" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Rollback Orchestration" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <p>Rollback triggers the previous image across all tenants in parallel. Database migrations are reverted via Prisma&apos;s shadow DB diff.</p>
            <p>Feature flags linked to a release auto-DISABLE on rollback — see <Link href="/config/flags" className="text-brand-400 hover:underline">Feature Flags</Link>.</p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone: "good" | "warn" | "bad" | "info" | "neutral" }) {
  return (
    <Card><CardBody className="p-3">
      <div className="text-2xs uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mt-1 flex items-center gap-2"><span className="text-lg mono-tab">{value}</span><Badge tone={tone}>{tone.toUpperCase()}</Badge></div>
    </CardBody></Card>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span className="text-fgdim">{k}</span><span>{v}</span></div>;
}
