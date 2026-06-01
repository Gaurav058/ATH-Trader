"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid } from "@/components/data/data-grid";
import { apiGet } from "@/lib/api-client";

type Anomaly = {
  id: string;
  kind: "VOLUME_SPIKE" | "RARE_ACTION" | "OFF_HOURS" | "CRIT_BURST";
  actor: string; action: string; score: number; count: number;
  firstSeen: string; lastSeen: string; rationale: string;
};

type AnomalyResponse = {
  window: string; since: string; totalEvents: number; buckets: number;
  anomalies: Anomaly[];
};

export default function RiskAnomaliesPage() {
  const [win, setWin] = React.useState<"1h" | "6h" | "24h" | "7d">("24h");
  const [resp, setResp] = React.useState<AnomalyResponse | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try { setResp(await apiGet<AnomalyResponse>(`/api/ai/anomalies?window=${win}`)); setErr(null); }
    catch (e) { setErr(e instanceof Error ? e.message : "Load failed"); setResp(null); }
  }, [win]);
  React.useEffect(() => { void load(); }, [load]);

  const anomalies = resp?.anomalies ?? [];

  const tone: Record<Anomaly["kind"], "good" | "bad" | "warn" | "info" | "brand" | "neutral"> = {
    VOLUME_SPIKE: "bad", CRIT_BURST: "bad", OFF_HOURS: "warn", RARE_ACTION: "info",
  };

  return (
    <div className="space-y-3">
      <PageHeader
        crumbs={["Risk & Monitoring", "AI Anomaly Detect"]}
        title="AI Anomaly Detect"
        actions={
          <div className="flex gap-1">
            {(["1h", "6h", "24h", "7d"] as const).map(w => (
              <Button key={w} size="sm"
                variant={win === w ? "brand" : "outline"}
                onClick={() => setWin(w)}
              >{w}</Button>
            ))}
            <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
          </div>
        }
      />
      {err && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-300">
          Backend unreachable — showing demo anomalies. ({err})
        </div>
      )}
      {resp && (
        <div className="grid grid-cols-4 gap-2">
          <Card><CardBody><div className="text-2xs text-fgdim">Window</div><div className="text-lg">{resp.window}</div></CardBody></Card>
          <Card><CardBody><div className="text-2xs text-fgdim">Events scanned</div><div className="text-lg">{resp.totalEvents.toLocaleString()}</div></CardBody></Card>
          <Card><CardBody><div className="text-2xs text-fgdim">Actor × Action buckets</div><div className="text-lg">{resp.buckets}</div></CardBody></Card>
          <Card><CardBody><div className="text-2xs text-fgdim">Anomalies flagged</div><div className="text-lg">{resp.anomalies.length}</div></CardBody></Card>
        </div>
      )}
      <Card>
        <CardHeader title="Flagged signals" right={<Badge tone="brand">local statistical model · no external LLM</Badge>} />
        <CardBody className="p-0">
          <DataGrid
            rows={anomalies}
            columns={[
              { key: "kind",   header: "Kind",   render: (r) => <Badge tone={tone[r.kind]}>{r.kind}</Badge> },
              { key: "actor",  header: "Actor" },
              { key: "action", header: "Action" },
              { key: "count",  header: "Count", align: "right" },
              { key: "score",  header: "Score", align: "right", render: (r) => r.score.toFixed(2) },
              { key: "firstSeen", header: "First" },
              { key: "lastSeen",  header: "Last" },
              { key: "rationale", header: "Why" },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
