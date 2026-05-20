"use client";
/**
 * /operations/sla — Patch 21 (M12)
 *
 * SLA dashboard. Polls /api/sla/summary every 30s and renders a small
 * grid of KPI tiles: API uptime, feed-freshness median, trade error
 * rate, open incidents, P1 in last 7d, and the most recent retention-
 * purge run.
 */
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Summary = {
  asOf: string;
  apiUptime24h: number;
  medianFeedMs: number | null;
  tradeErrPct24h: number;
  tradeOpensLast24h: number;
  openIncidents: number;
  p1IncidentsLast7d: number;
  retentionPurgeAt: string | null;
};

function toneForUptime(p: number) {
  if (p >= 99.95) return "good";
  if (p >= 99.5) return "info";
  if (p >= 99.0) return "warn";
  return "bad";
}

function toneForFeed(ms: number | null) {
  if (ms == null) return "neutral";
  if (ms < 2000) return "good";
  if (ms < 5000) return "info";
  if (ms < 10000) return "warn";
  return "bad";
}

function toneForErrRate(p: number) {
  if (p < 0.5) return "good";
  if (p < 2) return "info";
  if (p < 5) return "warn";
  return "bad";
}

function Tile({
  label,
  value,
  tone = "neutral",
  sub,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "good" | "warn" | "bad" | "info" | "neutral";
  sub?: React.ReactNode;
}) {
  return (
    <Card>
      <CardBody>
        <div className="text-2xs uppercase tracking-widest text-fgdim">{label}</div>
        <div className="mt-2 flex items-baseline gap-2">
          <div className="text-2xl font-semibold mono-tab">{value}</div>
          <Badge tone={tone}>{tone.toUpperCase()}</Badge>
        </div>
        {sub && <div className="mt-1 text-2xs text-fgdim mono-tab">{sub}</div>}
      </CardBody>
    </Card>
  );
}

export default function Page() {
  const { data, loading, error, refresh } = useApi<Summary>("/api/sla/summary");

  React.useEffect(() => {
    const id = setInterval(() => refresh?.(), 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Operations", "SLA Dashboard"]}
        title="Service-Level Dashboard"
        actions={
          <Badge tone="neutral">
            {data?.asOf
              ? `as of ${new Date(data.asOf).toISOString().replace("T", " ").slice(11, 19)}`
              : "—"}
          </Badge>
        }
      />
      <p className="text-xs text-fgdim">
        Live snapshot of platform health. Polled every 30 seconds. Tiles turn from green to
        red as a metric breaches its SLO band.
      </p>

      {loading && !data && <div className="text-xs text-fgdim">Loading…</div>}
      {error && <div className="text-xs text-bad">Failed to load SLA summary</div>}

      {data && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tile
            label="API uptime (24h)"
            value={`${data.apiUptime24h.toFixed(3)}%`}
            tone={toneForUptime(data.apiUptime24h)}
            sub="SLO 99.95% — derived from CRIT audit events"
          />
          <Tile
            label="Feed freshness (median)"
            value={data.medianFeedMs == null ? "—" : `${data.medianFeedMs}ms`}
            tone={toneForFeed(data.medianFeedMs)}
            sub="SLO < 2000 ms for live feeds"
          />
          <Tile
            label="Trade error rate (24h)"
            value={`${data.tradeErrPct24h.toFixed(2)}%`}
            tone={toneForErrRate(data.tradeErrPct24h)}
            sub={`${data.tradeOpensLast24h} trade-open events in window`}
          />
          <Tile
            label="Open incidents"
            value={String(data.openIncidents)}
            tone={data.openIncidents === 0 ? "good" : data.openIncidents > 3 ? "bad" : "warn"}
            sub="Status: INVESTIGATING / IDENTIFIED / MITIGATED"
          />
          <Tile
            label="P1 incidents (last 7d)"
            value={String(data.p1IncidentsLast7d)}
            tone={data.p1IncidentsLast7d === 0 ? "good" : "warn"}
            sub="SLO ≤ 0 P1 incidents per 7d"
          />
          <Tile
            label="Last retention purge"
            value={
              data.retentionPurgeAt
                ? new Date(data.retentionPurgeAt).toISOString().slice(0, 16).replace("T", " ")
                : "never"
            }
            tone={
              data.retentionPurgeAt
                ? Date.now() - new Date(data.retentionPurgeAt).getTime() < 30 * 86_400_000
                  ? "good"
                  : "warn"
                : "bad"
            }
            sub="Should run daily via /api/cron/audit-retention-purge"
          />
        </div>
      )}
    </div>
  );
}
