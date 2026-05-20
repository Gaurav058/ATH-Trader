"use client";
import { useRouter } from "next/navigation";
import { useSlugPath } from "@/lib/tenant-path";
import { PageHeader } from "@/components/shell/page-header";
import { SummaryCard } from "@/components/data/summary-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid } from "@/components/data/data-grid";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import { toAudit } from "@/lib/adapters";
import type { Account as ApiAccount, LiquidityProvider, AuditEntry as ApiAudit } from "@/lib/api-types";

type ApiTrade = { id: string; status: string; volume: number; pnl: number | null };

export default function Dashboard() {
  const router = useRouter();
  const slugPath = useSlugPath();
  const { setDrawerOpen, setDrawerEntity } = useShell();

  const { data: tradesData } = useApi<ApiTrade[]>("/api/trades?status=OPEN");
  const { data: accountsData } = useApi<(ApiAccount & { client?: { code: string; name: string } | null })[]>("/api/accounts");
  const { data: lpData } = useApi<LiquidityProvider[]>("/api/lps");
  const { data: auditData } = useApi<(ApiAudit & { actor: string })[]>("/api/audit?limit=50");

  // Compute broker summary from live data; fall back to zeroed honest empty state
  const openTrades = tradesData ?? [];
  const accounts = accountsData ?? [];
  const lps = lpData ?? [];
  const summary = (tradesData && accountsData && lpData) ? {
    openTrades: openTrades.length,
    openVolume: openTrades.reduce((s, t) => s + (Number(t.volume) || 0), 0),
    floatingPnl: openTrades.reduce((s, t) => s + (Number(t.pnl) || 0), 0),
    marginCalls: accounts.filter((a) => a.marginLevel < 100).length,
    activeClients: new Set(accounts.filter((a) => a.status === "ACTIVE").map((a) => a.clientId)).size,
    frozenAccounts: accounts.filter((a) => a.status === "LOCKED" || a.status === "CLOSED").length,
    lpLive: lps.filter((l) => l.state === "RUNNING").length,
    lpTotal: lps.length,
  } : {
    openTrades: 0, openVolume: 0, floatingPnl: 0, marginCalls: 0,
    activeClients: 0, frozenAccounts: 0, lpLive: 0, lpTotal: 0,
  };

  // Compute margin alerts from accounts with low margin levels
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
    }));

  // Map LP providers to bridge format
  const lpBridges = (lpData ?? []).map((lp) => ({
    id: lp.id,
    provider: lp.name,
    type: lp.bridge === "FIX_4_4" || lp.bridge === "FIX_5_0" ? "STP" : lp.bridge === "PROPRIETARY" ? "Hybrid" : "B-Book" as const,
    connection: lp.state === "RUNNING" ? "LIVE" as const : lp.state === "DEGRADED" ? "DEGRADED" as const : "DOWN" as const,
    volume24h: 0, // Not available in API
    fx: 1.0,
    status: lp.state === "RUNNING" ? "NORMAL" as const : lp.state === "DEGRADED" ? "WARN" as const : "CRIT" as const,
  }));

  const auditEntries = (auditData ?? []).map(toAudit);
  return (
    <div className="space-y-4">
      <PageHeader
        crumbs={["Command Center", "Dashboard"]}
        title="Operations Dashboard"
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()} title="Prints current dashboard view">Export</Button>
            <Button variant="brand" onClick={() => router.push(slugPath("/ai-console"))}>Open AI Console</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        <SummaryCard label="Open Trades" value={summary.openTrades} sub="live book" />
        <SummaryCard label="Open Volume" value={(Number(summary.openVolume) || 0).toFixed(1)} sub="lots" tone="brand" />
        <SummaryCard label="Floating P/L" value={`${(Number(summary.floatingPnl) || 0) >= 0 ? "+" : ""}$${(Number(summary.floatingPnl) || 0).toLocaleString()}`} tone="good" />
        <SummaryCard label="Margin Calls" value={summary.marginCalls} tone="bad" sub="needs review" />
        <SummaryCard label="Active Clients" value={summary.activeClients} />
        <SummaryCard label="Frozen Accounts" value={summary.frozenAccounts} tone="warn" />
        <SummaryCard label="LP Bridges" value={`${summary.lpLive}/${summary.lpTotal}`} tone="good" sub="live / total" />
        <SummaryCard label="Audit (24h)" value={auditEntries.length} sub="events" />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Margin Alerts" right={<Badge tone="bad">{marginAlerts.length} open</Badge>} />
          <CardBody className="p-0">
            <DataGrid
              rows={marginAlerts}
              onRowClick={(r) => {
                setDrawerEntity({ kind: "Margin Alert", id: r.accountId, title: `${r.client} · ${r.accountId}` });
                setDrawerOpen(true);
              }}
              columns={[
                { key: "accountId", header: "Account" },
                { key: "client", header: "Client" },
                { key: "equity", header: "Equity", align: "right", render: (r) => `$${r.equity.toLocaleString()}` },
                { key: "usedMargin", header: "Used Margin", align: "right", render: (r) => `$${r.usedMargin.toLocaleString()}` },
                { key: "marginLevel", header: "ML %", align: "right", render: (r) => `${r.marginLevel}%` },
                {
                  key: "threshold", header: "Level", render: (r) => (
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

        <Card>
          <CardHeader title="LP Bridge Monitor" right={<Badge tone="good">live</Badge>} />
          <CardBody className="space-y-2">
            {lpBridges.map((b) => (
              <div key={b.id} className="rounded border border-line bg-ink-700 p-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{b.provider}</span>
                  <Badge tone={b.connection === "LIVE" ? "good" : b.connection === "DEGRADED" ? "warn" : "bad"}>
                    {b.connection}
                  </Badge>
                </div>
                <div className="mt-1 flex items-center justify-between text-2xs text-fgdim">
                  <span>{b.type}</span>
                  <span className="mono-tab">Vol 24h: ${(b.volume24h / 1e6).toFixed(1)}M</span>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent Audit Trail" right={<Button size="sm" variant="outline" onClick={() => router.push(slugPath("/governance/audit"))}>Audit Search</Button>} />
        <CardBody className="p-0">
          <DataGrid
            rows={auditEntries}
            onRowClick={(r) =>
              (setDrawerEntity({ kind: "Audit", id: r.id, title: r.action }), setDrawerOpen(true))
            }
            columns={[
              { key: "time", header: "Time" },
              { key: "actor", header: "Actor" },
              {
                key: "origin", header: "Origin", render: (r) => (
                  <Badge tone={r.origin === "AI" ? "brand" : "neutral"}>{r.origin}</Badge>
                ),
              },
              { key: "target", header: "Target" },
              { key: "action", header: "Action" },
              { key: "before", header: "Before" },
              { key: "after", header: "After" },
              {
                key: "outcome", header: "Outcome", render: (r) => (
                  <Badge tone={r.outcome === "SUCCESS" ? "good" : r.outcome === "FAILED" ? "bad" : "warn"}>
                    {r.outcome}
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
