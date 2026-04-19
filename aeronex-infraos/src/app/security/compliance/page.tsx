"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const REGIONS = [
  { code: "EU",   name: "European Union",    regime: "MiFID II / ESMA",  leverageCap: "1:30",  negBalance: true,  retention: "5y" },
  { code: "UK",   name: "United Kingdom",    regime: "FCA",              leverageCap: "1:30",  negBalance: true,  retention: "5y" },
  { code: "AU",   name: "Australia",         regime: "ASIC",             leverageCap: "1:30",  negBalance: true,  retention: "7y" },
  { code: "CY",   name: "Cyprus",            regime: "CySEC",            leverageCap: "1:30",  negBalance: true,  retention: "5y" },
  { code: "GLOBAL",name:"Global / Offshore", regime: "Light-touch",      leverageCap: "1:500+",negBalance: false, retention: "3y" },
];

const KYC_TIERS = [
  { tier: "TIER_0", name: "Unverified",   deposit: "$0",      withdraw: "Blocked",   docs: "Email only" },
  { tier: "TIER_1", name: "Basic KYC",    deposit: "$2,500",  withdraw: "$1,000/mo", docs: "Gov ID + selfie" },
  { tier: "TIER_2", name: "Full KYC",     deposit: "$50,000", withdraw: "$25,000/mo",docs: "Gov ID + selfie + proof of address" },
  { tier: "TIER_3", name: "Enhanced DD",  deposit: "Unlimited",withdraw: "Unlimited",docs: "Full KYC + source-of-funds + PEP screening" },
];

const DISCLOSURES = [
  { k: "Risk Warning",          scope: "All regions",            trigger: "App boot · first login · quarterly" },
  { k: "Leverage Disclosure",   scope: "Retail · EU/UK/AU",      trigger: "Account open · leverage change" },
  { k: "Negative Balance",      scope: "Retail",                 trigger: "Account open" },
  { k: "Conflict of Interest",  scope: "All B-book flow",        trigger: "Account open · dealer policy update" },
  { k: "Best Execution",        scope: "All regions",            trigger: "Annual refresh" },
  { k: "Cookie / Privacy",      scope: "EU/UK/CA",               trigger: "First session · 12 months" },
];

const EVIDENCE_BUNDLES = [
  { name: "Daily audit export",     freq: "Daily",   format: "JSONL + SHA-256 manifest", to: "Cold storage (WORM)" },
  { name: "Trade reporting",        freq: "T+1",     format: "MiFIR transaction report", to: "Regional regulator" },
  { name: "Client money reconciliation", freq: "Daily", format: "CSV + ledger hash",     to: "Compliance officer" },
  { name: "Incident bundle",        freq: "Per event", format: "Runbook + audit slice + comms", to: "Compliance archive" },
  { name: "KYC evidence vault",     freq: "Per client", format: "Encrypted blob",        to: "Vault (7y retention)" },
];

export default function Page() {
  // Fetch tenant compliance status data from /api/tenants
  useApi("/api/tenants");
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Security & Governance", "Compliance Controls"]} title="Compliance Controls" actions={<Badge tone="neutral">{REGIONS.length} regions</Badge>} />

      <Card>
        <CardHeader title="Regional Compliance Templates" subtitle="Each tenant inherits a region template · tightened only, never loosened" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Code</th><th className="p-2 text-left">Region</th><th className="p-2 text-left">Regime</th><th className="p-2 text-right">Leverage Cap</th><th className="p-2 text-center">Neg-Bal Protection</th><th className="p-2 text-right">Retention</th></tr>
            </thead>
            <tbody>
              {REGIONS.map((r) => (
                <tr key={r.code} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{r.code}</td>
                  <td className="p-2">{r.name}</td>
                  <td className="p-2 text-fgdim">{r.regime}</td>
                  <td className="p-2 mono-tab text-right">{r.leverageCap}</td>
                  <td className="p-2 text-center">{r.negBalance ? <Badge tone="good">YES</Badge> : <Badge tone="warn">NO</Badge>}</td>
                  <td className="p-2 mono-tab text-right">{r.retention}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="KYC Tiers" subtitle="Four-step verification ladder · gates deposit & withdrawal ceilings" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Tier</th><th className="p-2 text-left">Name</th><th className="p-2 text-right">Deposit Cap</th><th className="p-2 text-right">Withdrawal Cap</th><th className="p-2 text-left">Required Docs</th></tr>
            </thead>
            <tbody>
              {KYC_TIERS.map((t) => (
                <tr key={t.tier} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{t.tier}</td>
                  <td className="p-2">{t.name}</td>
                  <td className="p-2 mono-tab text-right">{t.deposit}</td>
                  <td className="p-2 mono-tab text-right">{t.withdraw}</td>
                  <td className="p-2 text-fgdim">{t.docs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Disclosure Catalog" subtitle="Canonical disclosure triggers" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {DISCLOSURES.map((d) => (
                <li key={d.k} className="px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{d.k}</span>
                    <span className="text-2xs text-fgdim">{d.scope}</span>
                  </div>
                  <div className="text-2xs text-fgdim mt-1">Trigger: {d.trigger}</div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Retention Policy" />
          <CardBody className="text-xs space-y-1">
            {[
              { k: "Audit logs",          v: "7y · WORM · SHA-256 chain" },
              { k: "Trade records",       v: "7y · regulator queryable" },
              { k: "KYC evidence",        v: "7y after closure" },
              { k: "Session tokens",      v: "Current + 24h rolling" },
              { k: "Client comms",        v: "5y · message-level hash" },
              { k: "Anonymised metrics",  v: "Indefinite" },
            ].map((r) => (
              <div key={r.k} className="flex justify-between border-b border-line py-1 last:border-none">
                <span className="text-fgdim">{r.k}</span>
                <span className="text-right">{r.v}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Audit Evidence Bundles" subtitle="Scheduled compliance exports" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">Bundle</th><th className="p-2 text-left">Frequency</th><th className="p-2 text-left">Format</th><th className="p-2 text-left">Destination</th></tr>
            </thead>
            <tbody>
              {EVIDENCE_BUNDLES.map((b) => (
                <tr key={b.name} className="border-b border-line last:border-none">
                  <td className="p-2">{b.name}</td>
                  <td className="p-2 mono-tab text-fgdim">{b.freq}</td>
                  <td className="p-2 text-fgdim">{b.format}</td>
                  <td className="p-2">{b.to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
