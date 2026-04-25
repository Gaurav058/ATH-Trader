import { authorize, json, json400, isCtx } from "@/lib/rbac";
import { z } from "zod";
import {
  runPreTradeChecks,
  simulateAccountState,
  type ProspectiveOrder,
  type RiskPolicy,
  type AccountSimSnapshot,
} from "@/lib/risk-engine";

/**
 * POST /api/risk/simulate
 *
 * Deterministic, side-effect-free risk simulation. Accepts a prospective
 * order + risk policy + account snapshot and returns the per-rule pre-trade
 * decisions plus the account state (OK / MARGIN_CALL / STOP_OUT) that would
 * obtain at the given balance/PnL/usedMargin.
 *
 * Used by the broker terminal "What-if" panel and by automated tests.
 */
const Body = z.object({
  order: z.object({
    symbol: z.string().min(1),
    side: z.enum(["BUY", "SELL"]),
    volume: z.number(),
    price: z.number(),
    leverage: z.number(),
    accountEquity: z.number(),
    submittedAt: z.string().datetime().optional(),
  }),
  policy: z.object({
    maxNotionalPerOrder: z.number().positive(),
    maxLeverage: z.number().positive(),
    symbolAllowList: z.array(z.string()).default([]),
    symbolDenyList: z.array(z.string()).default([]),
    sessions: z
      .array(
        z.object({
          daysOfWeek: z.array(z.number().int().min(0).max(6)),
          startUtc: z.string(),
          endUtc: z.string(),
        }),
      )
      .default([]),
    newsBlackouts: z
      .array(
        z.object({
          startUtc: z.string().datetime(),
          endUtc: z.string().datetime(),
          reason: z.string().optional(),
        }),
      )
      .default([]),
    maxMarginUtilisation: z.number().positive().max(1),
    currentUsedMargin: z.number().min(0),
  }),
  account: z
    .object({
      balance: z.number(),
      floatingPnl: z.number(),
      usedMargin: z.number().min(0),
      stopOutLevelPct: z.number().positive(),
      marginCallLevelPct: z.number().positive(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { order: o, policy: p, account } = parsed.data;

  const order: ProspectiveOrder = {
    ...o,
    submittedAt: o.submittedAt ? new Date(o.submittedAt) : new Date(),
  };
  const policy: RiskPolicy = {
    ...p,
    newsBlackouts: p.newsBlackouts.map((w) => ({
      startUtc: new Date(w.startUtc),
      endUtc: new Date(w.endUtc),
      reason: w.reason,
    })),
  };

  const checks = runPreTradeChecks(order, policy);
  const blocked = checks.filter((c) => !c.allowed);

  let accountState: ReturnType<typeof simulateAccountState> | null = null;
  if (account) {
    const snap: AccountSimSnapshot = account;
    accountState = simulateAccountState(snap);
  }

  return json({
    allowed: blocked.length === 0,
    checks,
    blockedRules: blocked.map((c) => c.rule),
    accountState,
    actor: { userId: ctx.userId, role: ctx.role },
  });
}
