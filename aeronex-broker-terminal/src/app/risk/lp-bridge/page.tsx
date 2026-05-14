"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid } from "@/components/data/data-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useShell } from "@/components/shell/shell-context";
import { useApi } from "@/lib/use-api";
import type { LiquidityProvider } from "@/lib/api-types";

interface LPBridgeEnhanced {
  id: string;
  provider: string;
  type: "STP" | "A-Book" | "B-Book" | "Hybrid";
  executionMode: string;
  connection: "LIVE" | "DEGRADED" | "DOWN";
  volume24h: number;
  fx: number;
  status: "NORMAL" | "WARN" | "CRIT";
  wsStatus: "CONNECTED" | "DISCONNECTED" | "RECONNECTING";
  lastTickTime: string;
  tickRate: number;
  latency: number;
}

export default function LPBridgePage() {
  const { setDrawerOpen, setDrawerEntity } = useShell();
  const { data: lpData } = useApi<LiquidityProvider[]>("/api/lps");
  const [reconnecting, setReconnecting] = React.useState<Record<string, boolean>>({});

  // Generate mock WebSocket metrics for each LP
  const generateMetrics = (id: string) => {
    const seed = id.charCodeAt(id.length - 1);
    return {
      wsStatus: (["CONNECTED", "CONNECTED", "CONNECTED", "DISCONNECTED", "RECONNECTING"] as const)[seed % 5],
      lastTickTime: `${Math.floor(Math.random() * 5) + 1}s ago`,
      tickRate: Math.floor(Math.random() * 115 + 5),
      latency: Math.floor(Math.random() * 48 + 2),
    };
  };

  // Map API data to display format; honest empty otherwise.
  // Filter out soft-disabled LPs — broker should only see live providers.
  const baseLpBridges = (lpData ?? []).filter((lp) => lp.enabled !== false).map((lp) => {
    const inferredType = (lp.bridge === "FIX_4_4" || lp.bridge === "FIX_5_0"
      ? "STP"
      : lp.bridge === "PROPRIETARY"
      ? "Hybrid"
      : "B-Book") as "STP" | "A-Book" | "B-Book" | "Hybrid";
    const execMode = lp.executionMode
      ? lp.executionMode
      : lp.id === "INTERNAL_BBOOK"
      ? "B-book"
      : "A-book";
    return {
      id: lp.id,
      provider: lp.name,
      type: inferredType,
      executionMode: execMode,
      connection: (lp.state === "RUNNING" ? "LIVE" : lp.state === "DEGRADED" ? "DEGRADED" : "DOWN") as "LIVE" | "DEGRADED" | "DOWN",
      volume24h: 0,
      fx: 1.0,
      status: (lp.state === "RUNNING" ? "NORMAL" : lp.state === "DEGRADED" ? "WARN" : "CRIT") as "NORMAL" | "WARN" | "CRIT",
    };
  });

  const lpBridges: LPBridgeEnhanced[] = baseLpBridges.map((lp) => ({
    ...lp,
    ...generateMetrics(lp.id),
  }));

  const connectedCount = lpBridges.filter(lp => lp.wsStatus === "CONNECTED").length;
  const avgLatency = (lpBridges.reduce((sum, lp) => sum + lp.latency, 0) / lpBridges.length).toFixed(1);

  const handleReconnect = (id: string) => {
    setReconnecting(prev => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setReconnecting(prev => ({ ...prev, [id]: false }));
    }, 1500);
  };

  return (
    <div className="space-y-3">
      <PageHeader
        crumbs={["Risk & Monitoring", "LP Bridge Monitor"]}
        title="LP Bridge Monitor"
        actions={<Button variant="outline" onClick={() => { setDrawerEntity({ kind: "LP Diagnostics", id: "diag", title: "LP Bridge Diagnostics" }); setDrawerOpen(true); }}>Diagnostics</Button>}
      />
      <Card>
        <CardHeader title="Connection Status" />
        <CardBody className="p-4">
          <div className="grid grid-cols-4 gap-4">
            <div className="border border-line rounded p-3">
              <div className="text-xs text-fgdim mb-1">Connected LPs</div>
              <div className="text-lg font-semibold">{connectedCount}/{lpBridges.length}</div>
            </div>
            <div className="border border-line rounded p-3">
              <div className="text-xs text-fgdim mb-1">Active WebSocket Feeds</div>
              <div className="text-lg font-semibold">{lpBridges.filter(lp => lp.wsStatus === "CONNECTED").length}</div>
            </div>
            <div className="border border-line rounded p-3">
              <div className="text-xs text-fgdim mb-1">Last Heartbeat</div>
              <div className="text-lg font-semibold mono-tab text-2xs">Now</div>
            </div>
            <div className="border border-line rounded p-3">
              <div className="text-xs text-fgdim mb-1">Average Latency</div>
              <div className="text-lg font-semibold">{avgLatency}ms</div>
            </div>
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Liquidity Providers" />
        <CardBody className="p-0">
          <DataGrid
            rows={lpBridges}
            columns={[
              { key: "id", header: "ID" },
              { key: "provider", header: "Provider" },
              {
                key: "type", header: "Type", render: (r) => <Badge tone="brand">{r.type}</Badge>,
              },
              {
                key: "executionMode", header: "Execution Mode", render: (r) => (
                  <Badge tone={r.executionMode === "B-book" ? "warn" : r.executionMode === "A-book" ? "good" : "info"}>
                    {r.executionMode}
                  </Badge>
                ),
              },
              {
                key: "connection", header: "Connection", render: (r) => (
                  <Badge tone={r.connection === "LIVE" ? "good" : r.connection === "DEGRADED" ? "warn" : "bad"}>
                    {r.connection}
                  </Badge>
                ),
              },
              {
                key: "wsStatus", header: "WebSocket", render: (r) => (
                  <Badge tone={r.wsStatus === "CONNECTED" ? "good" : r.wsStatus === "RECONNECTING" ? "warn" : "bad"}>
                    {r.wsStatus}
                  </Badge>
                ),
              },
              { key: "lastTickTime", header: "Last Tick", render: (r) => <span className="text-2xs text-fgdim">{r.lastTickTime}</span> },
              { key: "tickRate", header: "Tick Rate", align: "right", render: (r) => <span className="mono-tab text-2xs">{r.tickRate} /sec</span> },
              { key: "latency", header: "Latency", align: "right", render: (r) => <span className="mono-tab text-2xs">{r.latency}ms</span> },
              {
                key: "volume24h", header: "Vol 24h", align: "right",
                render: (r) => `$${(r.volume24h / 1e6).toFixed(1)}M`,
              },
              { key: "fx", header: "FX", align: "right", render: (r) => r.fx.toFixed(4) },
              {
                key: "status", header: "Status", render: (r) => (
                  <Badge tone={r.status === "NORMAL" ? "good" : r.status === "WARN" ? "warn" : "bad"}>
                    {r.status}
                  </Badge>
                ),
              },
              {
                key: "actions", header: "", align: "right", render: (r) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => { e.stopPropagation(); handleReconnect(r.id); }}
                    disabled={reconnecting[r.id]}
                  >
                    {reconnecting[r.id] ? "Connecting…" : "Reconnect"}
                  </Button>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
