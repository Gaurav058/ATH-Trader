import { authorize, json, INFRAOS_READ, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

/**
 * GET /api/ai/anomalies?window=24h
 * Scans the audit stream for anomalous actor/action patterns using simple
 * statistics (z-score over rolling counts + rare-action flagging).
 * No external model — runs on the local audit table.
 */
type Anomaly = {
  id: string;
  kind: "VOLUME_SPIKE" | "RARE_ACTION" | "OFF_HOURS" | "CRIT_BURST";
  actor: string;
  action: string;
  score: number;        // 0..1
  count: number;
  sampleIds: string[];
  firstSeen: string;
  lastSeen: string;
  rationale: string;
};

const HOURS: Record<string, number> = { "1h": 1, "6h": 6, "12h": 12, "24h": 24, "7d": 168 };

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  // G6 (Phase 2D) — feature flag. AI risk console is opt-in per environment
  // until human-review pipeline and labelled training corpus land. Default-off
  // returns a 404 so the surface is indistinguishable from "not built".
  if (process.env.ENABLE_AI_RISK_CONSOLE !== "true") {
    return json({ error: "Feature not enabled" }, { status: 404 });
  }

  // G13 (Phase 2D) — every view of the risk console is audited. This is the
  // forensic record auditors need to prove "who looked at what, when".
  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: "AI risk console viewed",
    targetType: "RISK_CONSOLE",
    targetId: "anomalies",
    tenantId: ctx.tenantId ?? undefined,
    severity: "INFO",
  });

  const url = new URL(req.url);
  const winKey = url.searchParams.get("window") ?? "24h";
  const hours  = HOURS[winKey] ?? 24;
  const since  = new Date(Date.now() - hours * 3_600_000);

  const where = ctx.realm === "BROKER" && ctx.tenantId
    ? { at: { gte: since }, tenantId: ctx.tenantId }
    : { at: { gte: since } };

  const rows = await prisma.auditEntry.findMany({
    where, orderBy: { at: "asc" },
    select: {
      id: true, actorLabel: true, action: true, severity: true,
      at: true, targetType: true,
    },
  });

  // Roll up (actor, actionWord) -> count. actionWord = first verb-ish token.
  type Key = string;
  const bucket = new Map<Key, { actor: string; action: string; times: Date[]; ids: string[]; crit: number }>();
  for (const r of rows) {
    const verb = (r.action ?? "").split(/[\s·]/)[0] || "ACTION";
    const key  = `${r.actorLabel}::${verb}`;
    const b = bucket.get(key) ?? { actor: r.actorLabel ?? "unknown", action: verb, times: [], ids: [], crit: 0 };
    b.times.push(r.at);
    if (b.ids.length < 5) b.ids.push(r.id);
    if (r.severity === "CRIT") b.crit++;
    bucket.set(key, b);
  }

  const counts = [...bucket.values()].map(b => b.times.length);
  const mean   = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  const sd     = counts.length ? Math.sqrt(counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length) || 1 : 1;

  const anomalies: Anomaly[] = [];
  let idCounter = 0;
  for (const b of bucket.values()) {
    const count = b.times.length;
    const z     = (count - mean) / sd;
    const first = b.times[0].toISOString();
    const last  = b.times[b.times.length - 1].toISOString();

    // Volume spike
    if (z >= 2 && count >= 5) {
      anomalies.push({
        id: `a-${++idCounter}`, kind: "VOLUME_SPIKE",
        actor: b.actor, action: b.action, count, score: Math.min(1, z / 4),
        sampleIds: b.ids, firstSeen: first, lastSeen: last,
        rationale: `Count ${count} is ${z.toFixed(1)}σ above the mean (${mean.toFixed(1)}).`,
      });
    }
    // Rare action
    else if (count === 1 && mean >= 5) {
      anomalies.push({
        id: `a-${++idCounter}`, kind: "RARE_ACTION",
        actor: b.actor, action: b.action, count, score: 0.5,
        sampleIds: b.ids, firstSeen: first, lastSeen: last,
        rationale: `Single occurrence while average actor has ${mean.toFixed(1)} events.`,
      });
    }
    // Burst of critical-severity events
    if (b.crit >= 3) {
      anomalies.push({
        id: `a-${++idCounter}`, kind: "CRIT_BURST",
        actor: b.actor, action: b.action, count: b.crit, score: Math.min(1, b.crit / 10),
        sampleIds: b.ids, firstSeen: first, lastSeen: last,
        rationale: `${b.crit} CRIT-severity events clustered in window.`,
      });
    }
    // Off-hours (before 06:00 or after 22:00 local-UTC). Fire if >30% of events off-hours.
    const off = b.times.filter(t => { const h = t.getUTCHours(); return h < 6 || h >= 22; }).length;
    if (count >= 4 && off / count > 0.3) {
      anomalies.push({
        id: `a-${++idCounter}`, kind: "OFF_HOURS",
        actor: b.actor, action: b.action, count: off, score: off / count,
        sampleIds: b.ids, firstSeen: first, lastSeen: last,
        rationale: `${off}/${count} events occurred outside 06:00–22:00 UTC.`,
      });
    }
  }

  // Highest score first
  anomalies.sort((a, b) => b.score - a.score);

  return json({
    window: winKey,
    since: since.toISOString(),
    totalEvents: rows.length,
    buckets: bucket.size,
    anomalies,
  });
}
