"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const releases = [
  {
    version: "3.2.0", date: "2026-04-16", tag: "Latest",
    items: [
      "All InfraOS portal buttons wired to real API endpoints with database mutations",
      "Command Palette search now returns realm-specific navigation routes",
      "Environment Switcher (PROD / STAGE / DEV) filters data via X-Environment header",
      "Keyboard Shortcuts modal and Terminal Notes added to Tools menu",
      "Help pages created: Docs, Constitution, Release Notes, Contact Engineering",
      "Invoice Cycle, Feed Failover, Symbol/LP creation fully functional",
    ],
  },
  {
    version: "3.1.0", date: "2026-04-15", tag: "Stable",
    items: [
      "Seed data for all 18 database tables (Incidents, AuditEntries, SupportTickets, SecurityEvents, Trades)",
      "XAGUSD added to master symbol catalog",
      "Quick Actions Console with 15 real tenant mutations",
      "Billing page with Run Invoice Cycle, Retry, and Send Link actions",
      "Domain management with Add Domain dialog and Revalidate",
    ],
  },
  {
    version: "3.0.0", date: "2026-04-12", tag: "Major",
    items: [
      "Initial AVORA CAPITAL multi-portal architecture (InfraOS, Broker Terminal, Client Terminal)",
      "NextAuth v5 with 3-realm RBAC (INFRAOS, BROKER, CLIENT)",
      "Prisma schema with 18 models and 20+ enums",
      "Real-time service health dashboard from live infrastructure state",
      "useApi hook with mock-data fallback pattern",
    ],
  },
];

export default function Page() {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Help", "Release Notes"]} title="Release Notes" />
      {releases.map((r) => (
        <Card key={r.version}>
          <CardHeader
            title={`v${r.version}`}
            subtitle={r.date}
            right={<Badge tone={r.tag === "Latest" ? "good" : r.tag === "Major" ? "info" : "neutral"}>{r.tag}</Badge>}
          />
          <CardBody>
            <ul className="space-y-1 text-xs text-fgdim">
              {r.items.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-brand-400">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
