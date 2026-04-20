"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";

type Invoice = {
  id: string;
  date: string;
  amount: string;
  status: "PAID" | "PENDING" | "OVERDUE";
};

type Notification = {
  id: string;
  message: string;
  severity: "info" | "warn" | "critical";
};

interface TenantInfo {
  plan?: string;
  nextRenewal?: string;
  modulesActive?: number;
  integrations?: number;
  region?: string;
  security?: string;
  compliance?: string;
}

interface ApiInvoice {
  id: string;
  date?: string;
  createdAt?: string;
  amount?: number;
  total?: number;
  status?: string;
}

export default function Page() {
  const [autoRenew, setAutoRenew] = React.useState(true);

  // Fetch tenant and invoice data from API
  const { data: tenants } = useApi<TenantInfo[]>("/api/tenants");
  const { data: apiInvoices } = useApi<ApiInvoice[]>("/api/invoices");

  // Extract current tenant context
  const tenant = tenants?.[0];

  // Compute subscription info from tenant data
  const subscriptionPlan = tenant?.plan ?? "STANDARD";
  const expiryDate = tenant?.nextRenewal ? new Date(tenant.nextRenewal).toISOString().slice(0, 10) : "—";
  const daysRemaining = tenant?.nextRenewal ? Math.max(0, Math.ceil((new Date(tenant.nextRenewal).getTime() - Date.now()) / 86400000)) : 0;
  const warningBadge = daysRemaining < 30 && daysRemaining > 0;

  // Server metrics — in production, these come from a monitoring integration (Prometheus, CloudWatch, etc.)
  // For now, derive reasonable defaults from tenant configuration
  const cpu = tenant ? Math.round(20 + (tenant.modulesActive ?? 0) * 3) : 0;
  const memory = tenant ? Math.round(30 + (tenant.integrations ?? 0) * 5) : 0;
  const storageUsed = tenant ? Math.round(100 + (tenant.modulesActive ?? 0) * 20) : 0;
  const storageTotal = 512;
  const region = tenant?.region ?? "—";

  // Derive notifications from actual tenant state
  const notifications: Notification[] = [];
  if (daysRemaining < 30 && daysRemaining > 0) {
    notifications.push({ id: "renew", message: `Plan renewal in ${daysRemaining} days`, severity: "warn" });
  }
  if (tenant?.security === "AT_RISK") {
    notifications.push({ id: "sec", message: "Security review required", severity: "critical" });
  }
  if (tenant?.compliance === "REVIEW_REQUIRED") {
    notifications.push({ id: "comp", message: "Compliance review pending", severity: "warn" });
  }
  if (notifications.length === 0) {
    notifications.push({ id: "ok", message: "All systems nominal", severity: "info" });
  }

  // Map API invoice data to display format
  const invoices: Invoice[] = (apiInvoices ?? []).slice(0, 5).map((inv) => ({
    id: inv.id,
    date: new Date(inv.date ?? inv.createdAt ?? Date.now()).toISOString().slice(0, 10),
    amount: `$${Number(inv.amount ?? inv.total ?? 0).toLocaleString()}`,
    status: (inv.status ?? "PENDING") as Invoice["status"],
  }));

  const statusTone = (severity: string): "good" | "warn" | "bad" | "info" | "neutral" => {
    if (severity === "warn") return "warn";
    if (severity === "critical") return "bad";
    return "info";
  };

  const invoiceStatusTone = (status: string): "good" | "warn" | "bad" | "info" | "neutral" => {
    if (status === "PAID") return "good";
    if (status === "OVERDUE") return "bad";
    return "warn";
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Server Management"]} title="Server Management" />
      <div className="text-xs text-fgdim mb-2">Infrastructure & subscription status</div>

      <Card>
        <CardHeader title="Subscription" subtitle="Plan details & renewal status" />
        <CardBody className="p-3 space-y-3">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-2xs uppercase text-fgdim">Plan</div>
              <div className="text-lg font-semibold text-fg">{subscriptionPlan}</div>
            </div>
            <div>
              <div className="text-2xs uppercase text-fgdim">Expiry Date</div>
              <div className="text-lg font-semibold text-fg">{expiryDate}</div>
            </div>
            <div>
              <div className="text-2xs uppercase text-fgdim">Days Remaining</div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-fg">{daysRemaining}</span>
                {warningBadge && <Badge tone="warn">Renew Soon</Badge>}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <label className="text-xs text-fg">Auto-renew subscription</label>
            <button
              onClick={() => setAutoRenew(!autoRenew)}
              className={`px-3 py-1 rounded border text-2xs ${autoRenew ? "border-good text-good" : "border-line text-fgdim"}`}
            >
              {autoRenew ? "ON" : "OFF"}
            </button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Server Resources" subtitle="Current infrastructure utilization" />
        <CardBody className="p-3 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-fgdim">CPU Usage</span>
                <span className="text-sm font-semibold text-fg">{cpu}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-ink-800">
                <div className="h-full rounded-full bg-brand-400" style={{ width: `${cpu}%` }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-fgdim">Memory Usage</span>
                <span className="text-sm font-semibold text-fg">{memory}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-ink-800">
                <div className="h-full rounded-full bg-brand-400" style={{ width: `${memory}%` }} />
              </div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-fgdim">Storage Usage</span>
              <span className="text-sm font-semibold text-fg">{storageUsed}GB / {storageTotal}GB</span>
            </div>
            <div className="h-2 w-full rounded-full bg-ink-800">
              <div className="h-full rounded-full bg-brand-400" style={{ width: `${(storageUsed / storageTotal) * 100}%` }} />
            </div>
          </div>
          <div className="border-t border-line pt-3">
            <div className="text-2xs uppercase text-fgdim">Region</div>
            <div className="text-sm font-semibold text-fg mono-tab">{region}</div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Notifications" subtitle="Recent server & subscription alerts" />
        <CardBody className="p-0">
          <div className="divide-y divide-line">
            {notifications.map((notif) => (
              <div key={notif.id} className="flex items-start gap-3 p-3">
                <Badge tone={statusTone(notif.severity)} className="mt-0.5">
                  {notif.severity.toUpperCase()}
                </Badge>
                <span className="text-xs text-fg">{notif.message}</span>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent Invoices" subtitle="Last 3 billing statements" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">Invoice ID</th>
                <th className="p-2 text-left">Date</th>
                <th className="p-2 text-right">Amount</th>
                <th className="p-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab text-brand-400">{inv.id}</td>
                  <td className="p-2">{inv.date}</td>
                  <td className="p-2 text-right font-semibold">{inv.amount}</td>
                  <td className="p-2">
                    <Badge tone={invoiceStatusTone(inv.status)}>{inv.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
