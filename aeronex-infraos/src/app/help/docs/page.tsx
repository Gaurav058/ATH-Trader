"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Server, Shield, Zap, Users, DollarSign } from "lucide-react";

const sections = [
  { icon: Server, title: "Platform Architecture", desc: "Multi-tenant isolation model, service mesh topology, and environment management (PROD / STAGE / DEV).", badge: "Core" },
  { icon: Users, title: "Tenant Lifecycle", desc: "Onboarding → Live → Restricted → Suspended flow. How to provision, configure, and decommission broker tenants.", badge: "Tenants" },
  { icon: Zap, title: "Trading Infrastructure", desc: "Feed providers, liquidity bridges, symbol catalog, and failover procedures.", badge: "Trading" },
  { icon: DollarSign, title: "Billing & Invoicing", desc: "Invoice cycle automation, payment states, grace periods, and collections workflow.", badge: "FinOps" },
  { icon: Shield, title: "Security & Compliance", desc: "RBAC roles, audit trail, 2FA enforcement, cybersecurity events, and incident response.", badge: "Security" },
  { icon: BookOpen, title: "API Reference", desc: "REST endpoints for tenants, invoices, incidents, symbols, LPs, feed providers, and search.", badge: "API" },
];

export default function Page() {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Help", "Documentation"]} title="InfraOS Documentation" />
      <Card>
        <CardHeader title="Documentation Hub" subtitle="Reference guides for provider administrators" />
        <CardBody className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {sections.map((s) => (
            <div key={s.title} className="rounded border border-line bg-ink-900 p-4">
              <div className="flex items-center gap-2">
                <s.icon className="h-5 w-5 text-brand-400" />
                <span className="font-semibold text-fg">{s.title}</span>
                <Badge tone="info">{s.badge}</Badge>
              </div>
              <p className="mt-2 text-xs text-fgdim leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Quick Links" />
        <CardBody className="space-y-1 text-xs">
          <Row k="API Base URL" v="http://localhost:4103" />
          <Row k="InfraOS Portal" v="http://localhost:4102" />
          <Row k="Broker Terminal" v="http://localhost:4100" />
          <Row k="Client Terminal" v="http://localhost:4101" />
          <Row k="Default Admin" v="admin@avoracapital.co.in" />
        </CardBody>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1.5 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
