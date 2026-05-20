"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Anomaly = {
  id: string; kind: "VOLUME_SPIKE" | "RARE_ACTION" | "CRIT_BURST" | "OFF_HOURS";
  score: number; description: string; subjectType: string; subjectId: string;
  windowStart: string; windowEnd: string;
};

const KIND_TONE: Record<Anomaly["kind"], "good" | "warn" | "bad" | "info" | "neutral"> = {
  VOLUME_SPIKE: "warn", RARE_ACTION: "info", CRIT_BURST: "bad", OFF_HOURS: "neutral",
};

const PROPOSALS: Record<Anomaly["kind"], { action: string; impact: string }> = {
  VOLUME_SPIKE: { action: "Freeze account · notify dealer desk",            impact: "Blocks new opens · existing trades untouched" },
  RARE_ACTION:  { action: "Require 2-sign on next privileged action",       impact: "Slows the actor but preserves continuity" },
  CRIT_BURST:   { action: "Open INCIDENT · escalate to on-call engineer",   impact: "Triggers paging + runbook" },
  OFF_HOURS:    { action: "Audit-trail deep-dive · notify compliance",      impact: "Non-blocking · evidence gathering" },
};

// G6 (Phase 2D) — feature flag for the AI Risk Console page. Read once at
// module-load; this is a build-time env var so it's stable across renders.
const AI_RISK_ENABLED = process.env.NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE === "true";

export default function Page() {
  const [rows, setRows] = React.useState<Anomaly[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!AI_RISK_ENABLED) return;
    apiGet<Anomaly[]>("/api/ai/anomalies").then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const high = (rows ?? []).filter((a) => a.score >= 3).length;

  // G6 (Phase 2D) — after hooks, gate the UI. Returns "not available" when
  // the flag is off so the page surface is hidden but Rules of Hooks holds.
  if (!AI_RISK_ENABLED) {
    return <div className="p-6 text-sm text-fgdim">Page not available.</div>;
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Risk & Monitoring", "AI Risk Manager"]} title="AI Risk Manager" actions={<Badge tone="warn">Preview only · operator confirms</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Anomalies</div><div className="text-lg mono-tab">{rows?.length ?? 0}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">High-Score (z≥3)</div><div className="text-lg mono-tab text-bad">{high}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Detector</div><div className="text-lg mono-tab">z-score</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Window</div><div className="text-lg mono-tab">rolling 24h</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Flagged Signals" subtitle="Each row proposes an action · the operator reviews and confirms" />
        <CardBody className="p-0">
          {rows === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : rows.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No anomalies detected.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">Kind</th><th className="p-2 text-right">Score</th><th className="p-2 text-left">Subject</th><th className="p-2 text-left">Description</th><th className="p-2 text-left">Proposed Action</th><th className="p-2 text-left">Impact</th></tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const p = PROPOSALS[a.kind];
                  return (
                    <tr key={a.id} className="border-b border-line last:border-none">
                      <td className="p-2"><Badge tone={KIND_TONE[a.kind]}>{a.kind}</Badge></td>
                      <td className="p-2 mono-tab text-right">{a.score.toFixed(2)}</td>
                      <td className="p-2 mono-tab"><Link href={`/${a.subjectType.toLowerCase()}s/${a.subjectId}`} className="text-brand-400 hover:underline">{a.subjectType}/{a.subjectId}</Link></td>
                      <td className="p-2 text-fgdim">{a.description}</td>
                      <td className="p-2">{p.action}</td>
                      <td className="p-2 text-fgdim">{p.impact}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="How this works" />
        <CardBody className="text-xs text-fgdim space-y-2">
          <p>The detector computes per-actor z-scores across four signals over a rolling 24h window: order volume, rarity of the action class, burst of CRIT audits, and off-hours activity relative to the tenant&apos;s business hours.</p>
          <p>All proposed actions are <b>previews only</b>. Nothing is executed without operator confirmation, and every executed action writes an audit row tagged with the originating anomaly ID.</p>
        </CardBody>
      </Card>
    </div>
  );
}
