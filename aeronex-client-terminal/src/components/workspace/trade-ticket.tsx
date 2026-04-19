"use client";
import * as React from "react";
import { X, Info, CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { symbols } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";
import { apiPost, apiGet, ApiError } from "@/lib/api-client";
import type { Account as ApiAccount } from "@/lib/api-types";

type TicketState = "idle" | "submitting" | "success" | "error";

export function TradeTicket({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const { account } = useShell();
  const s = symbols.find((x) => x.symbol === symbol)!;
  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [type, setType] = React.useState<"MARKET" | "LIMIT" | "STOP">("MARKET");
  const [volume, setVolume] = React.useState("0.10");
  const [price, setPrice] = React.useState(s.ask.toString());
  const [sl, setSl] = React.useState("");
  const [tp, setTp] = React.useState("");
  const [state, setState] = React.useState<TicketState>("idle");
  const [errorMsg, setErrorMsg] = React.useState("");

  // Resolve the real accountId — shell context holds the display ID (e.g. "100234"),
  // but we need the Prisma UUID. Fetch accounts once and match.
  const [accountId, setAccountId] = React.useState<string>("");
  React.useEffect(() => {
    apiGet<ApiAccount[]>("/api/accounts")
      .then((accts) => {
        // Try to match by the shell's account string (could be id or code)
        const match = accts.find((a) => a.id === account || a.id.includes(account));
        setAccountId(match?.id ?? accts[0]?.id ?? "");
      })
      .catch(() => { /* offline — will error on submit */ });
  }, [account]);

  async function submit() {
    setState("submitting");
    setErrorMsg("");
    try {
      const vol = parseFloat(volume);
      if (isNaN(vol) || vol <= 0) throw new Error("Invalid volume");
      if (!accountId) throw new Error("No trading account available — open an account first");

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
        body.openPrice = side === "BUY" ? s.ask : s.bid;
      } else {
        const limitPrice = parseFloat(price);
        if (isNaN(limitPrice)) throw new Error("Invalid price for limit/stop order");
        body.openPrice = limitPrice;
      }

      if (sl) body.sl = parseFloat(sl);
      if (tp) body.tp = parseFloat(tp);

      await apiPost("/api/trades", body);

      setState("success");
      setTimeout(() => onClose(), 1500);
    } catch (e: unknown) {
      setState("error");
      setErrorMsg(e instanceof ApiError ? (e.message || `API ${e.status}`) : e instanceof Error ? e.message : "Order failed");
    }
  }

  return (
    <div className="absolute right-4 top-20 z-20 w-80 rounded border border-line bg-ink-800 shadow-2xl">
      <div className="flex items-center justify-between border-b border-line bg-ink-700 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">New Order</span>
          <Badge tone="brand">{symbol}</Badge>
        </div>
        <button onClick={onClose} className="text-fgdim hover:text-fg"><X className="h-3.5 w-3.5" /></button>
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
                onClick={() => { setSide("SELL"); setPrice(s.bid.toString()); }}
                className={cn(
                  "rounded border px-3 py-2 text-left",
                  side === "SELL" ? "border-bad bg-bad/10 text-bad" : "border-line bg-ink-700"
                )}
              >
                <div className="text-2xs uppercase tracking-wider text-fgdim">Sell · Bid</div>
                <div className="mono-tab text-lg font-semibold">{s.bid}</div>
              </button>
              <button
                onClick={() => { setSide("BUY"); setPrice(s.ask.toString()); }}
                className={cn(
                  "rounded border px-3 py-2 text-left",
                  side === "BUY" ? "border-good bg-good/10 text-good" : "border-line bg-ink-700"
                )}
              >
                <div className="text-2xs uppercase tracking-wider text-fgdim">Buy · Ask</div>
                <div className="mono-tab text-lg font-semibold">{s.ask}</div>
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
                disabled={state === "submitting"}
              >
                {state === "submitting" ? "Placing…" : `${side} ${volume} ${symbol}`}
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
