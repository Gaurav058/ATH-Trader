"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid } from "@/components/data/data-grid";
import { Badge } from "@/components/ui/badge";
import { marginAlerts as mockMarginAlerts } from "@/lib/mock-data";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

export default function MarginAlertsPage() {
  const { data: accountsData } = useApi<(ApiAccount & { client?: { code: string; name: string } | null })[]>("/api/accounts");

  // Compute margin alerts from accounts with low margin levels (< 200%)
  const marginAlerts = (accountsData ?? [])
    .filter((a) => a.marginLevel < 200)
    .map((a) => ({
      accountId: a.id,
      client: a.client?.name ?? "—",
      equity: a.equity,
      usedMargin: a.balance - a.freeMargin,
      marginLevel: a.marginLevel,
      threshold: a.marginLevel < 50 ? "STOP_OUT" as const : a.marginLevel < 100 ? "CALL" as const : "WARN" as const,
      urgency: a.marginLevel < 50 ? "HIGH" as const : a.marginLevel < 100 ? "MED" as const : "LOW" as const,
    })) ?? mockMarginAlerts;

  return (
    <div className="space-y-3">
      <PageHeader crumbs={["Risk & Monitoring", "Margin Alerts"]} title="Margin Alerts" />
      <Card>
        <CardHeader title={`${marginAlerts.length} active alerts`} />
        <CardBody className="p-0">
          <DataGrid
            rows={marginAlerts}
            columns={[
              { key: "accountId", header: "Account" },
              { key: "client", header: "Client" },
              { key: "equity", header: "Equity", align: "right", render: (r) => `$${r.equity.toLocaleString()}` },
              { key: "usedMargin", header: "Used Margin", align: "right", render: (r) => `$${r.usedMargin.toLocaleString()}` },
              { key: "marginLevel", header: "Margin Level", align: "right", render: (r) => `${r.marginLevel}%` },
              {
                key: "threshold", header: "Threshold", render: (r) => (
                  <Badge tone={r.threshold === "STOP_OUT" ? "bad" : r.threshold === "CALL" ? "warn" : "info"}>
                    {r.threshold}
                  </Badge>
                ),
              },
              {
                key: "urgency", header: "Urgency", render: (r) => (
                  <Badge tone={r.urgency === "HIGH" ? "bad" : r.urgency === "MED" ? "warn" : "neutral"}>
                    {r.urgency}
                  </Badge>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
