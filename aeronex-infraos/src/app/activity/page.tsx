"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";
import { audit as mockAudit } from "@/lib/mock-data";
import type { AuditEntry as ApiAuditEntry } from "@/lib/api-types";

/* Unified entry shape — works with both API and mock data */
type AuditEntry = {
  id: string; at: string; actor: string; role: string;
  action: string;
  targetType?: string; targetId?: string | null;
  target?: string;
  tenantId?: string | null; severity?: "INFO" | "WARN" | "CRIT";
};
import { Users, ArrowRightLeft, Shield, Wallet, Settings2, Activity, Landmark, Layers } from "lucide-react";

/* ── Category definitions ──────────────────────────────────── */
type Category = {
  key: string;
  label: string;
  icon: React.ElementType;
  tone: "brand" | "good" | "warn" | "bad" | "info" | "neutral";
  match: (a: AuditEntry) => boolean;
};

const CATEGORIES: Category[] = [
  {
    key: "tenant",
    label: "Tenant Operations",
    icon: Landmark,
    tone: "brand",
    match: (a) =>
      a.targetType === "TENANT" ||
      a.action.toLowerCase().includes("tenant") ||
      a.action.toLowerCase().includes("lifecycle"),
  },
  {
    key: "client",
    label: "Client & KYC",
    icon: Users,
    tone: "info",
    match: (a) =>
      a.targetType === "CLIENT" ||
      a.targetType === "KYC" ||
      a.action.toLowerCase().includes("client") ||
      a.action.toLowerCase().includes("kyc"),
  },
  {
    key: "trade",
    label: "Trade & Execution",
    icon: ArrowRightLeft,
    tone: "good",
    match: (a) =>
      a.targetType === "TRADE" ||
      a.targetType === "ORDER" ||
      a.action.toLowerCase().includes("trade") ||
      a.action.toLowerCase().includes("position") ||
      a.action.toLowerCase().includes("close"),
  },
  {
    key: "money",
    label: "Money & Transactions",
    icon: Wallet,
    tone: "warn",
    match: (a) =>
      a.targetType === "DEPOSIT" ||
      a.targetType === "WITHDRAWAL" ||
      a.targetType === "TRANSFER" ||
      a.targetType === "CREDIT" ||
      a.action.toLowerCase().includes("deposit") ||
      a.action.toLowerCase().includes("withdraw") ||
      a.action.toLowerCase().includes("transfer") ||
      a.action.toLowerCase().includes("credit") ||
      a.action.toLowerCase().includes("billing") ||
      a.action.toLowerCase().includes("grace"),
  },
  {
    key: "security",
    label: "Security & Access",
    icon: Shield,
    tone: "bad",
    match: (a) =>
      a.targetType === "USER" ||
      a.targetType === "SESSION" ||
      a.targetType === "2FA" ||
      a.action.toLowerCase().includes("login") ||
      a.action.toLowerCase().includes("password") ||
      a.action.toLowerCase().includes("2fa") ||
      a.action.toLowerCase().includes("session"),
  },
  {
    key: "config",
    label: "Configuration & Features",
    icon: Settings2,
    tone: "neutral",
    match: (a) =>
      a.targetType === "FEATURE" ||
      a.targetType === "CONFIG" ||
      a.targetType === "RISK_POLICY" ||
      a.action.toLowerCase().includes("feature") ||
      a.action.toLowerCase().includes("config") ||
      a.action.toLowerCase().includes("flag") ||
      a.action.toLowerCase().includes("compliance") ||
      a.action.toLowerCase().includes("white label"),
  },
  {
    key: "infra",
    label: "Infrastructure & Feeds",
    icon: Layers,
    tone: "info",
    match: (a) =>
      a.targetType === "FEED" ||
      a.targetType === "LP" ||
      a.targetType === "SYMBOL" ||
      a.targetType === "SERVICE" ||
      a.targetType === "INCIDENT" ||
      a.action.toLowerCase().includes("feed") ||
      a.action.toLowerCase().includes("failover") ||
      a.action.toLowerCase().includes("lp") ||
      a.action.toLowerCase().includes("symbol"),
  },
];

function categorize(entries: AuditEntry[]): { category: Category; entries: AuditEntry[] }[] {
  const used = new Set<string>();
  const groups: { category: Category; entries: AuditEntry[] }[] = [];

  for (const cat of CATEGORIES) {
    const matched = entries.filter((a) => {
      if (used.has(a.id)) return false;
      return cat.match(a);
    });
    if (matched.length > 0) {
      matched.forEach((a) => used.add(a.id));
      groups.push({ category: cat, entries: matched });
    }
  }

  // Catch-all for uncategorized
  const remaining = entries.filter((a) => !used.has(a.id));
  if (remaining.length > 0) {
    groups.push({
      category: { key: "other", label: "Other Activity", icon: Activity, tone: "neutral", match: () => true },
      entries: remaining,
    });
  }

  return groups;
}

export default function Page() {
  const { data, loading } = useApi<ApiAuditEntry[]>("/api/audit?limit=100");
  const entries: AuditEntry[] = data ?? mockAudit;
  const groups = categorize(entries);

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Command Center", "Activity Feed"]}
        title="Activity Feed"
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="info">{loading ? "Loading…" : `${entries.length} events`}</Badge>
            <Badge tone="neutral">{groups.length} categories</Badge>
          </div>
        }
      />

      {/* Category summary strip */}
      <div className="flex flex-wrap gap-2">
        {groups.map(({ category, entries: catEntries }) => {
          const Icon = category.icon;
          return (
            <a
              key={category.key}
              href={`#cat-${category.key}`}
              className="flex items-center gap-1.5 rounded border border-line bg-ink-800 px-2.5 py-1.5 text-2xs transition-colors hover:border-brand-500/40 hover:bg-brand-500/5"
            >
              <Icon className="h-3 w-3 text-fgdim" />
              <span className="text-fg">{category.label}</span>
              <Badge tone={category.tone}>{catEntries.length}</Badge>
            </a>
          );
        })}
      </div>

      {/* Category-grouped events */}
      {groups.map(({ category, entries: catEntries }) => {
        const Icon = category.icon;
        return (
          <div key={category.key} id={`cat-${category.key}`}>
          <Card>
            <CardHeader
              title={
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4" />
                  <span>{category.label}</span>
                </div>
              }
              right={<Badge tone={category.tone}>{catEntries.length} events</Badge>}
            />
            <CardBody className="p-0">
              <ul className="divide-y divide-line text-xs">
                {catEntries.map((a) => {
                  const at = a.at.replace("T", " ").slice(0, 16);
                  const target = a.targetType ? `${a.targetType}${a.targetId ? `:${a.targetId}` : ""}` : (a.target ?? "—");
                  const severity = a.severity ?? "INFO";
                  return (
                    <li key={a.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-3 py-2">
                      <span className="mono-tab text-2xs text-fgdim">{at}</span>
                      <div>
                        <div>{a.action}</div>
                        <div className="text-2xs text-fgdim">
                          {a.actor} · {a.role} → {target}
                        </div>
                      </div>
                      <Badge tone={severity === "CRIT" ? "bad" : severity === "WARN" ? "warn" : "info"}>
                        {severity}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
          </div>
        );
      })}

      {entries.length === 0 && !loading && (
        <Card>
          <CardBody className="py-8 text-center text-xs text-fgdim">No audit events found.</CardBody>
        </Card>
      )}
    </div>
  );
}
