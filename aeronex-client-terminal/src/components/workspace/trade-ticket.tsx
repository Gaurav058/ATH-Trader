"use client";
import * as React from "react";
import { X, Info, CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";
import { apiPost, apiGet, ApiError } from "@/lib/api-client";
import type { Account as ApiAccount } from "@/lib/api-types";

type TicketState = "idle" | "submitting" | "success" | "error";
type QuoteRow = { symbol: string; bid: number; ask: number };

// G1 (Phase 2D) — map backend ApiError.code into trader-friendly copy.
// Backend codes live in /api/trades route; keep this switch in sync when
// new gates land.
function decodeOrderError(e: ApiError): string {
  const detail = (e.payload as { detail?: Record<string, unknown> } | null)?.detail;
  switch (e.code) {
    case "GATE_KYC_REQUIRED":
      return "Trading requires an approved KYC tier. Open Profile → KYC to upload documents.";
    case "GATE_AGREEMENT_REQUIRED":
      return "Please accept the current trader agreement before placing orders.";
    case "GATE_SYMBOL_DISABLED": {
      const status = (detail as { status?: string } | undefined)?.status;
      return `Symbol is not tradable right now${status ? ` (${status})` : ""}. Check the symbol catalog.`;
    }
    case "GATE_SYMBOL_UNKNOWN":
      return "This symbol is not in the catalog. Try another.";
    case "GATE_GROUP_POLICY":
      return "Your account group does not permit new orders. Contact your broker.";
    case "GATE_GROUP_SYMBOL_NOT_ALLOWED":
      return "Your account group cannot trade this symbol. Contact your broker.";
    case "GATE_SYMBOL_LOT_BOUNDS":
      return "Volume is outside the symbol's allowed range. Adjust your lot size.";
    case "GATE_GROUP_MAX_VOLUME":
      return "Volume exceeds your account group's cap. Reduce size.";
    case "GATE_GROUP_ORDER_TYPE":
      return "Your account group cannot use this order type.";
    case "LEVERAGE_CAP_EXCEEDED":
      return "Insufficient free margin at your account's leverage. Reduce volume or top up.";
    case "STALE_QUOTE":
      return "Quote is stale — refresh and retry. (Market data lag detected.)";
    case "QUOTE_UNAVAILABLE":
      return "No live quote available for this symbol. Try again in a moment.";
    case "RATE_LIMITED":
      return "You're placing orders too quickly. Pause briefly and try again.";
    default:
      return e.message || `Order failed (${e.status})`;
  }
}

export function TradeTicket({ symbol, onClose, initialSide }: { symbol: string; onClose: () => void; initialSide?: "BUY" | "SELL" }) {
  const { account } = useShell();
  const [quote, setQuote] = React.useState<QuoteRow | null>(null);
  const [side, setSide] = React.useState<"BUY" | "SELL">(initialSide ?? "BUY");
  const [type, setType] = React.useState<"MARKET" | "LIMIT" | "STOP">("MARKET");
  const [volume, setVolume] = React.useState("0.10");
  const [price, setPrice] = React.useState("");
  const [sl, setSl] = React.useState("");
  const [tp, setTp] = React.useState("");
  const [state, setState] = React.useState<TicketState>("idle");
  const [errorMsg, setErrorMsg] = React.useState("");
  // G7 (Phase 2D) — when the API returns RATE_LIMITED, drive a countdown
  // pill on the submit button so the trader sees a clear wait window.
  const [cooldownSec, setCooldownSec] = React.useState(0);

  React.useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  // Fetch live quote and KEEP IT FRESH on a 3s tick.
  //
  // The previous one-shot fetch left the displayed bid/ask frozen at the
  // value captured when the ticket opened. For MARKET orders that's fine
  // because the backend re-prices server-side at fill time, but the trader
  // still expects the ticket UI to reflect current market levels (and the
  // price field for limit/stop orders is seeded from the live snapshot).
  // 3s cadence matches MarketWatch (`QUOTE_POLL_MS = 3000` in
  // market-watch.tsx) so both panels move in lockstep.
  React.useEffect(() => {
    let alive = true;
    const tick = () => {
      apiGet<QuoteRow[]>(`/api/quotes?symbols=${symbol}`)
        .then((rows) => {
          if (!alive) return;
          const q = rows.find((r) => r.symbol === symbol) ?? rows[0] ?? null;
          setQuote(q);
          // Only seed the price input the very first time. Once the trader
          // has touched the field (or initialSide changed), respect their
          // input — overwriting on every poll would make the price field
          // un-editable.
          setPrice((prev) => {
            if (prev) return prev;
            if (!q) return prev;
            return initialSide === "SELL" ? q.bid.toString() : q.ask.toString();
          });
        })
        .catch(() => { /* network blip — next tick retries */ });
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [symbol, initialSide]);

  React.useEffect(() => {
    if (!quote) return;
    if (initialSide) {
      setSide(initialSide);
      setPrice(initialSide === "BUY" ? quote.ask.toString() : quote.bid.toString());
    }
  }, [initialSide, quote]);

  // Resolve the real accountId — shell context holds the display ID (e.g. "100234"),
  // but we need the Prisma UUID. Fetch accounts once and match.
  const [accountId, setAccountId] = React.useState<string>("");
  const [accountLoading, setAccountLoading] = React.useState<boolean>(true);
  React.useEffect(() => {
    setAccountLoading(true);
    apiGet<ApiAccount[]>("/api/accounts")
      .then((accts) => {
        // Try to match by the shell's account string (could be id or code)
        const match = accts.find((a) => a.id === account || a.id.includes(account));
        setAccountId(match?.id ?? accts[0]?.id ?? "");
      })
      .catch(() => { /* offline — surfaces at submit */ })
      .finally(() => setAccountLoading(false));
  }, [account]);

  async function submit() {
    setState("submitting");
    setErrorMsg("");
    try {
      const vol = parseFloat(volume);
      if (isNaN(vol) || vol <= 0) throw new Error("Invalid volume");
      if (accountLoading) {
        setState("error");
        setErrorMsg("Loading your account… try again in a moment.");
        return;
      }
      if (!accountId) {
        setState("error");
        setErrorMsg("No trading account on file. Open an account from Profile → Accounts.");
        return;
      }

      // Build payload matching the API's Zod schema:
      // { accountId, symbol, side, volume, openPrice?, sl?, tp? }
      const body: Record<string, unknown> = {
        accountId,
        symbol,
        side,
        volume: vol,
      };

      // For MARKET orders: send openPrice from current bid/ask so the API doesn't need to look it up
      // For LIMIT/STOP orders: send the user-entered price
      if (type === "MARKET") {
        const marketPrice = side === "BUY" ? (quote?.ask ?? parseFloat(price)) : (quote?.bid ?? parseFloat(price));
        if (isNaN(marketPrice)) throw new Error("Unable to determine market price — quote unavailable");
        body.openPrice = marketPrice;
      } else {
        const limitPrice = parseFloat(price);
        if (isNaN(limitPrice)) throw new Error("Invalid price for limit/stop order");
        body.openPrice = limitPrice;
      }

      if (sl) body.sl = parseFloat(sl);
      if (tp) body.tp = parseFloat(tp);

      await apiPost("/api/trades", body);

      // Notify bottom-tabs to refetch trade data
      window.dispatchEvent(new CustomEvent("trades-created"));

      setState("success");
      setTimeout(() => onClose(), 1500);
    } catch (e: unknown) {
      setState("error");
      if (e instanceof ApiError) {
        setErrorMsg(decodeOrderError(e));
        if (e.code === "RATE_LIMITED") {
          const retry = Number((e.payload as { retryAfterSec?: number } | null)?.retryAfterSec);
          setCooldownSec(Number.isFinite(retry) && retry > 0 ? retry : 30);
        }
      } else {
        setErrorMsg(e instanceof Error ? e.message : "Order failed");
      }
    }
  }

  return (
    <div className="absolute right-4 top-20 z-20 w-80 rounded border border-line bg-ink-800 shadow-2xl">
      <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">New Order</span>
          <Badge tone="brand">{symbol}</Badge>
        </div>
        <button title="Close ticket" aria-label="Close ticket" onClick={onClose} className="text-fgdim hover:text-fg"><X className="h-3.5 w-3.5" /></button>
      </div>
      <div className="space-y-3 p-3 text-xs">
        {state === "success" ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <CheckCircle2 className="h-8 w-8 text-good" />
            <div className="font-semibold text-good">Order Placed</div>
            <div className="text-fgdim">{side} {volume} {symbol} @ {type === "MARKET" ? "Market" : price}</div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setSide("SELL"); if (quote) setPrice(quote.bid.toString()); }}
                className={cn(
                  "rounded border px-3 py-2 text-left",
                  side === "SELL" ? "border-bad bg-bad/10 text-bad" : "border-line bg-ink-700"
                )}
              >
                <div className="text-2xs uppercase tracking-wider text-fgdim">Sell · Bid</div>
                <div className="mono-tab text-lg font-semibold">{quote?.bid ?? "—"}</div>
              </button>
              <button
                onClick={() => { setSide("BUY"); if (quote) setPrice(quote.ask.toString()); }}
                className={cn(
                  "rounded border px-3 py-2 text-left",
                  side === "BUY" ? "border-good bg-good/10 text-good" : "border-line bg-ink-700"
                )}
              >
                <div className="text-2xs uppercase tracking-wider text-fgdim">Buy · Ask</div>
                <div className="mono-tab text-lg font-semibold">{quote?.ask ?? "—"}</div>
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(["MARKET","LIMIT","STOP"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={cn(
                    "rounded border px-2 py-1 text-2xs",
                    type === t ? "border-brand-500/40 bg-brand-500/10 text-brand-400" : "border-line bg-ink-700 text-fgdim"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Volume (lots)" value={volume} onChange={setVolume} />
              <Field label={type === "MARKET" ? "Price (live)" : "Price"} value={price} onChange={setPrice} disabled={type === "MARKET"} />
              <Field label="Stop Loss" value={sl} onChange={setSl} placeholder="—" />
              <Field label="Take Profit" value={tp} onChange={setTp} placeholder="—" />
            </div>

            {state === "error" && (
              <div className="flex items-start gap-1 rounded border border-bad/30 bg-bad/5 p-2 text-2xs text-bad">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                {errorMsg || "Order failed — please try again"}
              </div>
            )}

            <div className="flex items-start gap-1 rounded border border-info/30 bg-info/5 p-2 text-2xs text-info">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Trading involves risk. Validate SL/TP before submitting.
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="text-2xs text-fgdim">
                Est. margin: <span className="mono-tab text-fg">${(Number(volume) * 200).toFixed(0)}</span>
              </div>
              <Button
                variant={side === "BUY" ? "brand" : "danger"}
                size="md"
                onClick={submit}
                disabled={state === "submitting" || cooldownSec > 0 || accountLoading || !accountId}
              >
                {state === "submitting"
                  ? "Placing…"
                  : accountLoading
                  ? "Loading account…"
                  : !accountId
                  ? "No account"
                  : cooldownSec > 0
                  ? `Wait ${cooldownSec}s`
                  : `${side} ${volume} ${symbol}`}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Field({
  label, value, onChange, disabled, placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void;
  disabled?: boolean; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-2xs uppercase tracking-wider text-fgdim">{label}</span>
      <input
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "mono-tab mt-0.5 h-7 w-full rounded border border-line bg-ink-700 px-2 text-xs focus:border-brand-500 focus:outline-none",
          disabled && "opacity-60"
        )}
      />
    </label>
  );
}
