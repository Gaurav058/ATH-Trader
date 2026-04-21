"use client";
import { useShell } from "@/components/shell/shell-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiGet, apiPost } from "@/lib/api-client";
import type { Account as ApiAccount } from "@/lib/api-types";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import * as React from "react";

type TicketState = "idle" | "submitting" | "success" | "error";
type QuoteRow = { symbol: string; bid: number; ask: number };

export function TradeTicket({
  symbol,
  onClose,
  initialSide,
}: {
  symbol: string;
  onClose: () => void;
  initialSide?: "BUY" | "SELL";
}) {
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

  // Fetch live quote for this symbol on mount and when symbol changes
  React.useEffect(() => {
    apiGet<QuoteRow[]>(`/api/quotes?symbols=${symbol}`)
      .then((rows) => {
        const q = rows.find((r) => r.symbol === symbol) ?? rows[0] ?? null;
        setQuote(q);
        if (q)
          setPrice(
            initialSide === "SELL" ? q.bid.toString() : q.ask.toString(),
          );
      })
      .catch(() => {
        /* offline — price stays blank */
      });
  }, [symbol, initialSide]);

  React.useEffect(() => {
    if (!quote) return;
    if (initialSide) {
      setSide(initialSide);
      setPrice(
        initialSide === "BUY" ? quote.ask.toString() : quote.bid.toString(),
      );
    }
  }, [initialSide, quote]);

  // Resolve the real accountId — shell context holds the display ID (e.g. "100234"),
  // but we need the Prisma UUID. Fetch accounts once and match.
  const [accountId, setAccountId] = React.useState<string>("");
  React.useEffect(() => {
    apiGet<ApiAccount[]>("/api/accounts")
      .then((accts) => {
        // Try to match by the shell's account string (could be id or code)
        const match = accts.find((a) => a.id === account);
        setAccountId(match?.id ?? accts[0]?.id ?? "");
      })
      .catch(() => {
        /* offline — will error on submit */
      });
  }, [account]);

  async function submit() {
    setState("submitting");
    setErrorMsg("");
    try {
      const vol = parseFloat(volume);
      if (isNaN(vol) || vol <= 0) throw new Error("Invalid volume");
      if (!accountId)
        throw new Error("No trading account available — open an account first");

      // Build payload matching the API's Zod schema:
      // { accountId, symbol, side, volume, openPrice?, sl?, tp? }
      const body: Record<string, unknown> = {
        accountId,
        symbol,
        side,
        type,
        volume: vol,
      };

      // For MARKET orders: send openPrice from current bid/ask so the API doesn't need to look it up
      // For LIMIT/STOP orders: send the user-entered price
      if (type === "MARKET") {
        const marketPrice =
          side === "BUY"
            ? (quote?.ask ?? parseFloat(price))
            : (quote?.bid ?? parseFloat(price));
        if (isNaN(marketPrice))
          throw new Error(
            "Unable to determine market price — quote unavailable",
          );
        body.openPrice = marketPrice;
      } else {
        const limitPrice = parseFloat(price);
        if (isNaN(limitPrice))
          throw new Error("Invalid price for limit/stop order");
        body.price = limitPrice;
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
      setErrorMsg(
        e instanceof ApiError
          ? e.message || `API ${e.status}`
          : e instanceof Error
            ? e.message
            : "Order failed",
      );
    }
  }

  return (
    <div
      style={{
        position: "absolute",
        right: 16,
        top: 80,
        zIndex: 20,
        width: 320,
        borderRadius: 6,
        border: "1px solid var(--line)",
        background: "var(--bg-1)",
        boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid var(--line)",
          background: "var(--bg-2)",
          padding: "8px 12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>New Order</span>
          <Badge tone="brand">{symbol}</Badge>
        </div>
        <button
          title="Close ticket"
          aria-label="Close ticket"
          onClick={onClose}
          style={{
            color: "var(--fg-2)",
            cursor: "pointer",
            background: "none",
            border: "none",
            padding: 0,
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          padding: 12,
          fontSize: 12,
        }}
      >
        {state === "success" ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              paddingTop: 24,
              paddingBottom: 24,
              textAlign: "center",
            }}
          >
            <CheckCircle2 className="h-8 w-8" style={{ color: "var(--buy)" }} />
            <div style={{ fontWeight: 600, color: "var(--buy)" }}>
              Order Placed
            </div>
            <div style={{ color: "var(--fg-2)" }}>
              {side} {volume} {symbol} @ {type === "MARKET" ? "Market" : price}
            </div>
          </div>
        ) : (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <button
                onClick={() => {
                  setSide("SELL");
                  if (quote) setPrice(quote.bid.toString());
                }}
                style={{
                  borderRadius: 6,
                  border:
                    side === "SELL"
                      ? "1px solid oklch(0.66 0.2 25 / .35)"
                      : "1px solid var(--line)",
                  background:
                    side === "SELL" ? "var(--sell-dim)" : "var(--bg-2)",
                  color: side === "SELL" ? "var(--sell)" : "var(--fg-2)",
                  padding: "8px 12px",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--fg-2)",
                  }}
                >
                  Sell · Bid
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {quote?.bid ?? "—"}
                </div>
              </button>
              <button
                onClick={() => {
                  setSide("BUY");
                  if (quote) setPrice(quote.ask.toString());
                }}
                style={{
                  borderRadius: 6,
                  border:
                    side === "BUY"
                      ? "1px solid oklch(0.72 0.17 145 / .35)"
                      : "1px solid var(--line)",
                  background: side === "BUY" ? "var(--buy-dim)" : "var(--bg-2)",
                  color: side === "BUY" ? "var(--buy)" : "var(--fg-2)",
                  padding: "8px 12px",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--fg-2)",
                  }}
                >
                  Buy · Ask
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {quote?.ask ?? "—"}
                </div>
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {(["MARKET", "LIMIT", "STOP"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  style={{
                    borderRadius: 6,
                    border:
                      type === t
                        ? "1px solid oklch(0.72 0.17 45 / .35)"
                        : "1px solid var(--line)",
                    background:
                      type === t ? "var(--accent-dim)" : "var(--bg-2)",
                    color: type === t ? "var(--accent)" : "var(--fg-2)",
                    padding: "4px 8px",
                    fontSize: 10,
                    cursor: "pointer",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <Field
                label="Volume (lots)"
                value={volume}
                onChange={setVolume}
              />
              <Field
                label={type === "MARKET" ? "Price (live)" : "Price"}
                value={price}
                onChange={setPrice}
                disabled={type === "MARKET"}
              />
              <Field
                label="Stop Loss"
                value={sl}
                onChange={setSl}
                placeholder="—"
              />
              <Field
                label="Take Profit"
                value={tp}
                onChange={setTp}
                placeholder="—"
              />
            </div>

            {state === "error" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 4,
                  borderRadius: 6,
                  border: "1px solid oklch(0.66 0.2 25 / .3)",
                  background: "var(--sell-dim)",
                  padding: 8,
                  fontSize: 10,
                  color: "var(--sell)",
                }}
              >
                <AlertTriangle
                  style={{ marginTop: 2, width: 12, height: 12, flexShrink: 0 }}
                />
                {errorMsg || "Order failed — please try again"}
              </div>
            )}

            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 4,
                borderRadius: 6,
                border: "1px solid oklch(0.72 0.11 200 / .3)",
                background: "var(--teal-dim)",
                padding: 8,
                fontSize: 10,
                color: "var(--teal)",
              }}
            >
              <Info
                style={{ marginTop: 2, width: 12, height: 12, flexShrink: 0 }}
              />
              Trading involves risk. Validate SL/TP before submitting.
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div style={{ fontSize: 10, color: "var(--fg-2)" }}>
                Est. margin:{" "}
                <span
                  style={{
                    fontVariantNumeric: "tabular-nums",
                    color: "var(--fg-0)",
                  }}
                >
                  ${(Number(volume) * 200).toFixed(0)}
                </span>
              </div>
              <Button
                variant={side === "BUY" ? "brand" : "danger"}
                size="md"
                onClick={submit}
                disabled={state === "submitting"}
              >
                {state === "submitting"
                  ? "Placing…"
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
  label,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <label style={{ display: "block" }}>
      <span
        style={{
          fontSize: 10,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "var(--fg-2)",
        }}
      >
        {label}
      </span>
      <input
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{
          fontVariantNumeric: "tabular-nums",
          marginTop: 4,
          height: 28,
          width: "100%",
          borderRadius: 6,
          border: "1px solid var(--line)",
          background: "var(--bg-2)",
          padding: "0 8px",
          fontSize: 12,
          color: "var(--fg-0)",
          outline: "none",
          opacity: disabled ? 0.6 : 1,
          cursor: disabled ? "not-allowed" : "text",
        }}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = "var(--accent)";
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = "var(--line)";
        }}
      />
    </label>
  );
}
