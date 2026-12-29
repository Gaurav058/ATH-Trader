"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const principles = [
  { n: 1, title: "Tenant Sovereignty", body: "Each broker tenant operates in full isolation. No data, configuration, or operational state leaks between tenants. The provider may observe but never mutate tenant-side data without explicit lifecycle controls." },
  { n: 2, title: "Environment Integrity", body: "PROD, STAGE, and DEV environments are logically separated. Seed data and test operations in non-production environments must never affect production tenants or live trading infrastructure." },
  { n: 3, title: "Audit Everything", body: "Every mutation — tenant state change, invoice action, feed failover, security event — must produce a timestamped audit entry traceable to the acting user, role, and IP address." },
  { n: 4, title: "Least Privilege", body: "RBAC roles (PROVIDER_ADMIN, SUPPORT, SECURITY, BILLING, READ_ONLY) enforce minimum-necessary access. Role escalation requires multi-party approval." },
  { n: 5, title: "Graceful Degradation", body: "Trading infrastructure (feeds, bridges, LPs) must support automatic failover. Manual intervention is the last resort, not the first response." },
  { n: 6, title: "Financial Transparency", body: "Billing cycles, invoice states, and payment flows are fully visible. No hidden fees, no silent state transitions, no opaque collection actions." },
  { n: 7, title: "Regulatory Alignment", body: "KYC tiers, compliance states, and security events are first-class entities. The platform supports multi-jurisdictional regulatory frameworks (EU, APAC, MEA)." },
];

export default function Page() {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Help", "Ecosystem Constitution"]} title="Ecosystem Constitution" />
      <Card>
        <CardHeader title="AVORA CAPITAL Ecosystem Constitution" subtitle="Governing principles for the multi-tenant broker platform" />
        <CardBody className="space-y-4">
          {principles.map((p) => (
            <div key={p.n} className="flex gap-3">
              <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-sm font-bold text-brand-400">
                {p.n}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-fg text-sm">{p.title}</span>
                  <Badge tone="info">Principle {p.n}</Badge>
                </div>
                <p className="mt-1 text-xs text-fgdim leading-relaxed">{p.body}</p>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
