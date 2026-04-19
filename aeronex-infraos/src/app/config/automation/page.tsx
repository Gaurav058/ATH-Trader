"use client";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiPost, ApiError } from "@/lib/api-client";

type Rule = {
  id: string; name: string; domain: "LIFECYCLE" | "BILLING" | "SUPPORT" | "FEED" | "SECURITY";
  trigger: string; action: string; enabled: boolean; runs24h: number;
};

const SEED: Rule[] = [
  { id: "r1",  name: "Auto-suspend unpaid tenant",       domain: "BILLING",   trigger: "Invoice OVERDUE > 14d",         action: "Tenant.lifecycle → SUSPEND · CRIT audit · notify owner", enabled: true, runs24h: 0 },
  { id: "r2",  name: "Reactivate on settlement",         domain: "BILLING",   trigger: "Invoice PAID & tenant SUSPENDED",action: "Tenant.lifecycle → ACTIVE · INFO audit",                 enabled: true, runs24h: 1 },
  { id: "r3",  name: "Onboarding checklist",             domain: "LIFECYCLE", trigger: "Tenant.lifecycle → ACTIVE",      action: "Seed default feature flags · send WELCOME email",        enabled: true, runs24h: 0 },
  { id: "r4",  name: "Escalate stuck tickets",           domain: "SUPPORT",   trigger: "Ticket OPEN > 4h · priority ≥ HIGH", action: "Re-assign to L2 · notify manager",                   enabled: true, runs24h: 3 },
  { id: "r5",  name: "Feed failover",                    domain: "FEED",      trigger: "Provider state DEGRADED > 60s",  action: "Switch all tenants to standby provider · WARN audit",   enabled: true, runs24h: 0 },
  { id: "r6",  name: "Feed recovery",                    domain: "FEED",      trigger: "Provider state HEALTHY > 5m",    action: "Restore original binding · INFO audit",                 enabled: true, runs24h: 0 },
  { id: "r7",  name: "Suspicious login lockout",         domain: "SECURITY",  trigger: "5 failed logins / 10 min",       action: "Lock account 30m · CRIT audit · notify user",           enabled: true, runs24h: 2 },
  { id: "r8",  name: "Force 2FA for new admin",          domain: "SECURITY",  trigger: "User.role → PROVIDER_ADMIN",     action: "Require TOTP enrolment on next login",                   enabled: true, runs24h: 0 },
  { id: "r9",  name: "Weekend maintenance window",       domain: "LIFECYCLE", trigger: "Cron · Sat 02:00 UTC",           action: "Run vacuum + prisma migrate deploy",                    enabled: true, runs24h: 0 },
];

const TONE: Record<Rule["domain"], "good" | "warn" | "bad" | "info" | "neutral"> = {
  LIFECYCLE: "info", BILLING: "warn", SUPPORT: "info", FEED: "neutral", SECURITY: "bad",
};

type PolicyResponse = { rules?: Rule[] };

export default function Page() {
  const { data: apiData } = useApi<PolicyResponse>("/api/risk/policy");
  const [rules, setRules] = React.useState<Rule[]>(SEED);

  React.useEffect(() => {
    const data = apiData ?? { rules: SEED };
    setRules(data.rules ?? SEED);
  }, [apiData]);

  const [toggling, setToggling] = React.useState<string | null>(null);

  const toggle = async (id: string) => {
    const rule = rules.find((r) => r.id === id);
    if (!rule) return;
    const newEnabled = !rule.enabled;

    // Optimistic UI update
    setRules((rs) => rs.map((r) => r.id === id ? { ...r, enabled: newEnabled } : r));
    setToggling(id);

    try {
      await apiPost("/api/config/system", {
        tier: "GLOBAL",
        key: `automation.rule.${id}.enabled`,
        value: String(newEnabled),
      });
    } catch (err) {
      // Revert on failure
      setRules((rs) => rs.map((r) => r.id === id ? { ...r, enabled: !newEnabled } : r));
      console.error("Toggle failed:", err instanceof ApiError ? err.message : err);
    } finally {
      setToggling(null);
    }
  };
  const enabled = rules.filter((r) => r.enabled).length;
  const runs = rules.reduce((s, r) => s + r.runs24h, 0);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Platform Configuration", "Automation Rules"]} title="Automation Rules" actions={<Badge tone="neutral">{rules.length} rules</Badge>} />

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Rules</div><div className="text-lg mono-tab">{rules.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Enabled</div><div className="text-lg mono-tab">{enabled}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Fired 24h</div><div className="text-lg mono-tab">{runs}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Domains</div><div className="text-lg mono-tab">5</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Automation Rules" subtitle="Trigger → Action · fired by the scheduler or event bus" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Rule</th>
                <th className="p-2 text-left">Domain</th>
                <th className="p-2 text-left">Trigger</th>
                <th className="p-2 text-left">Action</th>
                <th className="p-2 text-right">Runs 24h</th>
                <th className="p-2 text-center">State</th>
                <th className="p-2 text-right">Toggle</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-none">
                  <td className="p-2">{r.name}</td>
                  <td className="p-2"><Badge tone={TONE[r.domain]}>{r.domain}</Badge></td>
                  <td className="p-2 text-fgdim">{r.trigger}</td>
                  <td className="p-2 text-fgdim">{r.action}</td>
                  <td className="p-2 mono-tab text-right">{r.runs24h}</td>
                  <td className="p-2 text-center"><Badge tone={r.enabled ? "good" : "neutral"}>{r.enabled ? "ON" : "OFF"}</Badge></td>
                  <td className="p-2 text-right"><Button size="sm" variant="outline" onClick={() => toggle(r.id)} disabled={toggling === r.id}>{toggling === r.id ? "…" : r.enabled ? "Disable" : "Enable"}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Execution Model" subtitle="Event bus + cron scheduler · idempotent + auditable" />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>Rules subscribe to either the event bus (<span className="mono-tab">trade.*</span>, <span className="mono-tab">tenant.*</span>, <span className="mono-tab">money.*</span>, <span className="mono-tab">auth.*</span>) or a cron schedule. Each firing writes an audit row with the source event ID, the rule ID, and the resulting action payload.</p>
          <p>Retries use exponential backoff up to 5 attempts. After 5 failures the rule is auto-disabled and an INCIDENT is opened.</p>
        </CardBody>
      </Card>
    </div>
  );
}
