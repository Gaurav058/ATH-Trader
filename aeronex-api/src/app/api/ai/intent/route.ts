import { authorize, json, json400, BROKER_ADMIN, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * POST /api/ai/intent
 * Body: { prompt: string }
 * Deterministic local intent-parser for trade-intent text. No external LLM —
 * runs fully offline. Maps natural commands ("buy 0.5 EURUSD with sl 1.08") to
 * a structured { intent, symbol, side, volume, sl, tp, confidence }.
 */
const Body = z.object({ prompt: z.string().min(1).max(2000) });

type ParsedIntent = {
  intent: "OPEN" | "CLOSE" | "MODIFY" | "QUERY" | "UNKNOWN";
  symbol?: string;
  side?: "BUY" | "SELL";
  volume?: number;
  sl?: number;
  tp?: number;
  limitPrice?: number;
  confidence: number;   // 0-1
  rationale: string;
};

const SYMBOL_RE = /\b([A-Z]{3}[A-Z]{3}|XAU[A-Z]{3}|XAG[A-Z]{3}|BTC[A-Z]{3}|ETH[A-Z]{3}|US30|NAS100|SPX500)\b/;
const VOL_RE    = /(?:\b|^)(\d+(?:\.\d+)?)\s*(?:lots?|lot)?\b/;
const PRICE_RE  = /(?:sl|stop(?:loss)?)\s*[:@=]?\s*(\d+(?:\.\d+)?)/i;
const TP_RE     = /(?:tp|take[\s-]?profit|target)\s*[:@=]?\s*(\d+(?:\.\d+)?)/i;
const LIMIT_RE  = /(?:@|limit|at)\s*(\d+(?:\.\d+)?)/i;

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_ADMIN, ...BROKER_READ, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const txt = parsed.data.prompt.trim();
  const up  = txt.toUpperCase();

  const hits: string[] = [];
  const out: ParsedIntent = { intent: "UNKNOWN", confidence: 0, rationale: "" };

  // intent classification
  if (/\b(BUY|LONG|OPEN\s+(A\s+)?BUY|GO\s+LONG)\b/.test(up))      { out.intent = "OPEN"; out.side = "BUY";  hits.push("buy"); }
  else if (/\b(SELL|SHORT|OPEN\s+(A\s+)?SELL|GO\s+SHORT)\b/.test(up)) { out.intent = "OPEN"; out.side = "SELL"; hits.push("sell"); }
  else if (/\bCLOSE\b|\bEXIT\b|\bFLATTEN\b/.test(up)) { out.intent = "CLOSE"; hits.push("close"); }
  else if (/\bMODIFY\b|\bADJUST\b|\bMOVE\s+(SL|TP)\b|\bSET\s+(SL|TP)\b/.test(up)) { out.intent = "MODIFY"; hits.push("modify"); }
  else if (/\bSHOW\b|\bLIST\b|\bWHAT\b|\bHOW\b|\bP[\/\s]?L\b|\bPNL\b/.test(up))  { out.intent = "QUERY";  hits.push("query"); }

  // entity extraction
  const sym = up.match(SYMBOL_RE);      if (sym)  { out.symbol     = sym[1]; hits.push("symbol"); }
  const vol = txt.match(VOL_RE);        if (vol)  { const n = parseFloat(vol[1]); if (n > 0 && n <= 1000) { out.volume = n; hits.push("volume"); } }
  const sl  = txt.match(PRICE_RE);      if (sl)   { out.sl         = parseFloat(sl[1]); hits.push("sl"); }
  const tp  = txt.match(TP_RE);         if (tp)   { out.tp         = parseFloat(tp[1]); hits.push("tp"); }
  const lp  = txt.match(LIMIT_RE);      if (lp && out.intent === "OPEN") { out.limitPrice = parseFloat(lp[1]); hits.push("limit"); }

  // confidence heuristic: base 0 + 0.2 per matched feature, capped at 0.95
  out.confidence = Math.min(0.95, hits.length * 0.2);
  out.rationale = hits.length
    ? `Matched: ${hits.join(", ")}`
    : "No trade-intent features matched — treat as free-form chat.";

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `AI intent parsed · ${out.intent}${out.symbol ? ` ${out.symbol}` : ""}${out.side ? ` ${out.side}` : ""}${out.volume ? ` ${out.volume}` : ""} · conf=${out.confidence.toFixed(2)}`,
    targetType: "AI_INTENT", targetId: ctx.userId,
    tenantId: ctx.tenantId ?? null,
    severity: "INFO",
  });

  return json(out);
}
