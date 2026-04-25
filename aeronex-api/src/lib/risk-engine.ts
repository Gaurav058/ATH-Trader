/**
 * Pre-trade risk engine — pure, dependency-free validators.
 *
 * Each validator returns a `RiskCheck` describing whether the prospective
 * order is allowed and (when blocked) why. All validators are pure functions
 * so they are trivially testable and safe to call from any context.
 *
 * Composition:
 *   const checks = runPreTradeChecks(order, policy);
 *   const blocked = checks.filter(c => !c.allowed);
 *   if (blocked.length) throw new RiskBlockedError(blocked);
 */

export type Side = "BUY" | "SELL";

export interface ProspectiveOrder {
  symbol: string;
  side: Side;
  /** lot/contract count */
  volume: number;
  /** intended fill price (mark or limit) */
  price: number;
  /** broker-side leverage as parsed ratio, e.g. 100 for "1:100" */
  leverage: number;
  /** account equity at the time of order */
  accountEquity: number;
  /** account currency code (informational) */
  currency?: string;
  /** ISO instant of when this order is being submitted */
  submittedAt: Date;
}

export interface RiskPolicy {
  /** Maximum notional (volume × price) per single order */
  maxNotionalPerOrder: number;
  /** Maximum leverage allowed (orders with broker leverage above this are blocked) */
  maxLeverage: number;
  /** Whitelist of permitted symbols. If non-empty, only these may trade. */
  symbolAllowList: string[];
  /** Blacklist of explicitly blocked symbols. Always blocks regardless of allow-list. */
  symbolDenyList: string[];
  /** Trading session windows in UTC. Empty array = no session restrictions. */
  sessions: SessionWindow[];
  /** News-blackout windows. Orders submitted inside any window are blocked. */
  newsBlackouts: TimeWindow[];
  /** Maximum margin utilisation (0..1). usedMargin/equity must stay ≤ this. */
  maxMarginUtilisation: number;
  /** Pre-existing used margin on the account, in account currency */
  currentUsedMargin: number;
}

export interface SessionWindow {
  /** 0 = Sunday … 6 = Saturday (UTC) */
  daysOfWeek: number[];
  /** "HH:MM" UTC inclusive */
  startUtc: string;
  /** "HH:MM" UTC exclusive */
  endUtc: string;
}

export interface TimeWindow {
  startUtc: Date;
  endUtc: Date;
  reason?: string;
}

export interface RiskCheck {
  rule: string;
  allowed: boolean;
  reason?: string;
  detail?: Record<string, unknown>;
}

/* ─── Individual validators ─────────────────────────────────────────────── */

export function checkPositiveVolume(o: ProspectiveOrder): RiskCheck {
  const allowed = Number.isFinite(o.volume) && o.volume > 0;
  return allowed
    ? { rule: "positive_volume", allowed: true }
    : { rule: "positive_volume", allowed: false, reason: "Volume must be > 0", detail: { volume: o.volume } };
}

export function checkPositivePrice(o: ProspectiveOrder): RiskCheck {
  const allowed = Number.isFinite(o.price) && o.price > 0;
  return allowed
    ? { rule: "positive_price", allowed: true }
    : { rule: "positive_price", allowed: false, reason: "Price must be > 0", detail: { price: o.price } };
}

export function checkMaxNotional(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  const notional = o.volume * o.price;
  const allowed = notional <= p.maxNotionalPerOrder;
  return allowed
    ? { rule: "max_notional", allowed: true, detail: { notional } }
    : {
        rule: "max_notional",
        allowed: false,
        reason: `Notional ${notional} exceeds limit ${p.maxNotionalPerOrder}`,
        detail: { notional, limit: p.maxNotionalPerOrder },
      };
}

export function checkMaxLeverage(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  const allowed = o.leverage <= p.maxLeverage;
  return allowed
    ? { rule: "max_leverage", allowed: true }
    : {
        rule: "max_leverage",
        allowed: false,
        reason: `Leverage ${o.leverage} exceeds limit ${p.maxLeverage}`,
        detail: { leverage: o.leverage, limit: p.maxLeverage },
      };
}

export function checkSymbolAllowDeny(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  const sym = o.symbol.toUpperCase();
  if (p.symbolDenyList.some((s) => s.toUpperCase() === sym)) {
    return { rule: "symbol_deny", allowed: false, reason: `Symbol ${sym} is denied` };
  }
  if (p.symbolAllowList.length > 0 && !p.symbolAllowList.some((s) => s.toUpperCase() === sym)) {
    return {
      rule: "symbol_allow",
      allowed: false,
      reason: `Symbol ${sym} is not on the allow-list`,
      detail: { allowList: p.symbolAllowList },
    };
  }
  return { rule: "symbol_allow_deny", allowed: true };
}

export function checkSessionWindow(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  if (p.sessions.length === 0) return { rule: "session_window", allowed: true };
  const t = o.submittedAt;
  const dow = t.getUTCDay();
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes();
  const inAny = p.sessions.some((s) => {
    if (!s.daysOfWeek.includes(dow)) return false;
    const start = parseHHMM(s.startUtc);
    const end = parseHHMM(s.endUtc);
    return minutes >= start && minutes < end;
  });
  return inAny
    ? { rule: "session_window", allowed: true }
    : { rule: "session_window", allowed: false, reason: "Outside permitted trading session" };
}

export function checkNewsBlackout(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  const t = o.submittedAt.getTime();
  const hit = p.newsBlackouts.find((w) => t >= w.startUtc.getTime() && t < w.endUtc.getTime());
  return hit
    ? {
        rule: "news_blackout",
        allowed: false,
        reason: `News blackout in effect${hit.reason ? `: ${hit.reason}` : ""}`,
        detail: { window: { start: hit.startUtc.toISOString(), end: hit.endUtc.toISOString() } },
      }
    : { rule: "news_blackout", allowed: true };
}

export function checkMarginUtilisation(o: ProspectiveOrder, p: RiskPolicy): RiskCheck {
  if (o.accountEquity <= 0) {
    return { rule: "margin_utilisation", allowed: false, reason: "Account equity is non-positive" };
  }
  const orderMargin = (o.volume * o.price) / Math.max(1, o.leverage);
  const projected = (p.currentUsedMargin + orderMargin) / o.accountEquity;
  const allowed = projected <= p.maxMarginUtilisation;
  return allowed
    ? { rule: "margin_utilisation", allowed: true, detail: { projected } }
    : {
        rule: "margin_utilisation",
        allowed: false,
        reason: `Projected margin utilisation ${(projected * 100).toFixed(2)}% exceeds limit ${(
          p.maxMarginUtilisation * 100
        ).toFixed(2)}%`,
        detail: { projected, limit: p.maxMarginUtilisation, orderMargin, currentUsedMargin: p.currentUsedMargin },
      };
}

/* ─── Composition ───────────────────────────────────────────────────────── */

export function runPreTradeChecks(o: ProspectiveOrder, p: RiskPolicy): RiskCheck[] {
  return [
    checkPositiveVolume(o),
    checkPositivePrice(o),
    checkMaxNotional(o, p),
    checkMaxLeverage(o, p),
    checkSymbolAllowDeny(o, p),
    checkSessionWindow(o, p),
    checkNewsBlackout(o, p),
    checkMarginUtilisation(o, p),
  ];
}

export function isOrderAllowed(o: ProspectiveOrder, p: RiskPolicy): boolean {
  return runPreTradeChecks(o, p).every((c) => c.allowed);
}

/* ─── Stop-out / margin-call simulator ──────────────────────────────────── */

export interface AccountSimSnapshot {
  balance: number;
  /** open trades' floating P&L summed (in account currency) */
  floatingPnl: number;
  /** sum of (volume × openPrice) / leverage across open trades */
  usedMargin: number;
  /** broker-side stop-out level as percent (e.g. 50) */
  stopOutLevelPct: number;
  /** broker-side margin-call level as percent (e.g. 80) */
  marginCallLevelPct: number;
}

export type AccountState = "OK" | "MARGIN_CALL" | "STOP_OUT";

export function simulateAccountState(s: AccountSimSnapshot): {
  state: AccountState;
  equity: number;
  marginLevelPct: number | null;
} {
  const equity = s.balance + s.floatingPnl;
  const marginLevelPct = s.usedMargin > 0 ? (equity / s.usedMargin) * 100 : null;
  if (marginLevelPct === null) return { state: "OK", equity, marginLevelPct };
  if (marginLevelPct < s.stopOutLevelPct) return { state: "STOP_OUT", equity, marginLevelPct };
  if (marginLevelPct < s.marginCallLevelPct) return { state: "MARGIN_CALL", equity, marginLevelPct };
  return { state: "OK", equity, marginLevelPct };
}

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function parseHHMM(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) throw new Error(`Invalid HH:MM string: ${s}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) throw new Error(`Invalid HH:MM string: ${s}`);
  return h * 60 + min;
}

export class RiskBlockedError extends Error {
  readonly checks: RiskCheck[];
  constructor(checks: RiskCheck[]) {
    super(`Pre-trade blocked: ${checks.map((c) => c.rule).join(", ")}`);
    this.name = "RiskBlockedError";
    this.checks = checks;
  }
}
