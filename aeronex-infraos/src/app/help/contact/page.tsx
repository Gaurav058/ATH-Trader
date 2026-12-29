"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Mail, MessageSquare, Phone, Clock } from "lucide-react";

const contacts = [
  { icon: Mail, label: "Engineering Support", value: "eng@avoracapital.co.in", desc: "Platform bugs, API issues, infrastructure incidents", badge: "Primary" },
  { icon: MessageSquare, label: "Slack Channel", value: "#infraos-support", desc: "Real-time support for provider admins and operations", badge: "Chat" },
  { icon: Phone, label: "On-Call Hotline", value: "+1 (555) 0199", desc: "Severity 1 incidents only — 24/7 coverage", badge: "Urgent" },
  { icon: Mail, label: "Security Team", value: "security@avoracapital.co.in", desc: "Vulnerability reports, compliance questions, audit requests", badge: "Security" },
  { icon: Mail, label: "Billing Disputes", value: "billing@avoracapital.co.in", desc: "Invoice disputes, payment issues, plan changes", badge: "FinOps" },
];

const escalation = [
  { level: "L1", team: "InfraOS Support", sla: "< 30 min", scope: "Configuration, access issues, feature questions" },
  { level: "L2", team: "Platform Engineering", sla: "< 2 hrs", scope: "Bug fixes, API errors, data inconsistencies" },
  { level: "L3", team: "Core Architecture", sla: "< 4 hrs", scope: "Infrastructure failures, security incidents, data loss" },
  { level: "Executive", team: "VP Engineering", sla: "Immediate", scope: "SEV1 incidents affecting multiple tenants" },
];

export default function Page() {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Help", "Contact Engineering"]} title="Contact Engineering" />

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {contacts.map((c) => (
          <Card key={c.label}>
            <CardBody>
              <div className="flex items-center gap-2">
                <c.icon className="h-4 w-4 text-brand-400" />
                <span className="text-sm font-semibold">{c.label}</span>
                <Badge tone="info">{c.badge}</Badge>
              </div>
              <div className="mono-tab mt-2 text-sm text-fg">{c.value}</div>
              <p className="mt-1 text-2xs text-fgdim">{c.desc}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Escalation Matrix" right={<Badge tone="warn"><Clock className="mr-1 inline h-3 w-3" />SLA Targets</Badge>} />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-ink-900 text-fgdim">
                <th className="px-3 py-2 text-left">Level</th>
                <th className="px-3 py-2 text-left">Team</th>
                <th className="px-3 py-2 text-left">SLA</th>
                <th className="px-3 py-2 text-left">Scope</th>
              </tr>
            </thead>
            <tbody>
              {escalation.map((e) => (
                <tr key={e.level} className="border-b border-line last:border-none">
                  <td className="px-3 py-2"><Badge tone={e.level === "Executive" ? "bad" : e.level === "L3" ? "warn" : "neutral"}>{e.level}</Badge></td>
                  <td className="px-3 py-2 font-medium">{e.team}</td>
                  <td className="px-3 py-2 mono-tab">{e.sla}</td>
                  <td className="px-3 py-2 text-fgdim">{e.scope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
