"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const TIERS = [
  { level: 1, key: "GLOBAL",      name: "Global Defaults",     owner: "PROVIDER_ADMIN", desc: "Baseline values shipped with the platform" },
  { level: 2, key: "REGION",      name: "Region / Policy",     owner: "PROVIDER_ADMIN", desc: "Regulatory overrides keyed by region code" },
  { level: 3, key: "TENANT_TPL",  name: "Tenant Template",     owner: "PROVIDER_ADMIN", desc: "Reusable tenant archetypes (retail / pro / IB)" },
  { level: 4, key: "TENANT",      name: "Tenant Override",     owner: "PROVIDER_ADMIN", desc: "Per-tenant explicit overrides" },
  { level: 5, key: "ENVIRONMENT", name: "Environment Override",owner: "PROVIDER_OPS",   desc: "DEV / UAT / CANARY / PROD-scoped overrides" },
  { level: 6, key: "EMERGENCY",   name: "Emergency Override",  owner: "PROVIDER_ADMIN · 2-sign", desc: "Hot-patch values · auto-expires 24h" },
];

const SAMPLE = [
  { key: "risk.marginCallPct",        global: "80",     region: "80 (EU)", template: "—",     tenant: "75",   env: "—",   emergency: "—",   effective: "75" },
  { key: "risk.stopOutPct",           global: "40",     region: "40",      template: "—",     tenant: "—",    env: "—",   emergency: "—",   effective: "40" },
  { key: "money.maxDeposit",          global: "100k",   region: "50k (EU)",template: "—",     tenant: "—",    env: "—",   emergency: "—",   effective: "50k" },
  { key: "trading.maxLeverage",       global: "1:500",  region: "1:30 (EU)",template: "1:100",tenant: "—",    env: "—",   emergency: "—",   effective: "1:30" },
  { key: "notifications.emailQueue",  global: "256",    region: "—",       template: "—",     tenant: "—",    env: "512 (PROD)",emergency:"—",effective:"512" },
  { key: "feature.WITHDRAWALS",       global: "ENABLED",region: "—",       template: "—",     tenant: "—",    env: "—",   emergency: "DISABLED (24h)", effective: "DISABLED" },
];

export default function Page() {
  // Fetch service health and tenant tier data
  useApi("/api/services");
  useApi("/api/tenants");
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Platform Configuration", "Configuration System"]} title="Configuration System" actions={<Badge tone="neutral">{TIERS.length} tiers</Badge>} />

      <Card>
        <CardHeader title="Six-Tier Hierarchy" subtitle="Higher tier wins · full chain visible per key · every write audited" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Level</th><th className="p-2 text-left">Tier</th><th className="p-2 text-left">Name</th><th className="p-2 text-left">Owner</th><th className="p-2 text-left">Purpose</th></tr>
            </thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab text-fgdim">L{t.level}</td>
                  <td className="p-2"><Badge tone={t.key === "EMERGENCY" ? "bad" : t.key === "ENVIRONMENT" ? "warn" : "info"}>{t.key}</Badge></td>
                  <td className="p-2">{t.name}</td>
                  <td className="p-2 text-fgdim">{t.owner}</td>
                  <td className="p-2">{t.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Config Value Chain" subtitle="Canonical example — each row shows the cascade and effective value" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Key</th>
                <th className="p-2 text-left">Global</th>
                <th className="p-2 text-left">Region</th>
                <th className="p-2 text-left">Template</th>
                <th className="p-2 text-left">Tenant</th>
                <th className="p-2 text-left">Env</th>
                <th className="p-2 text-left">Emergency</th>
                <th className="p-2 text-left">Effective</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE.map((s) => (
                <tr key={s.key} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{s.key}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.global}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.region}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.template}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.tenant}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.env}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.emergency}</td>
                  <td className="p-2 mono-tab"><Badge tone="good">{s.effective}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Rollback Semantics" />
          <CardBody className="text-xs text-fgdim space-y-2">
            <p>Every override write is audited with before/after JSON and tagged with the resolving tier. Rollback re-applies the prior value and emits a CRIT audit if the original change was CRIT.</p>
            <p>Emergency-tier overrides are time-bounded: unless extended by 2-sign approval, they expire automatically at T+24h and the effective value falls back to the next-lower tier.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Change Windows" />
          <CardBody className="text-xs space-y-1">
            <Row k="GLOBAL / REGION / TEMPLATE" v="Only during scheduled release windows" />
            <Row k="TENANT" v="Any time · requires PROVIDER_ADMIN" />
            <Row k="ENVIRONMENT" v="Any time · PROVIDER_OPS sufficient" />
            <Row k="EMERGENCY" v="Any time · 2-sign · auto-expires" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span className="text-fgdim">{k}</span><span>{v}</span></div>;
}
