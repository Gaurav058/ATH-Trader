"use client";
/**
 * FeedStatusPill — Patch 09 (M5-client)
 *
 * Compact pill in the terminal status row that reports quote-feed freshness
 * to the client trader. Three states:
 *
 *   GREEN  FEED LIVE          — most-recent quote age ≤ 5s
 *   AMBER  FEED LAGGING (Xs)  — age > 5s and ≤ DEFAULT_STALE_AFTER_MS (15s)
 *   RED    FEED STALE         — age > DEFAULT_STALE_AFTER_MS; matches the
 *                                server's STALE_QUOTE gate in /api/trades
 *
 * The pill polls `/api/quotes?symbols=EURUSD` every 5 seconds. We pick one
 * baseline symbol (EURUSD) rather than streaming the full watchlist so the
 * widget can mount on any page without depending on watchlist context. The
 * server returns the per-symbol `updatedAt`; freshness is computed
 * client-side against `Date.now()`.
 *
 * UX intent: when the pill goes red the trader sees the same reason the
 * trade-open API will return STALE_QUOTE before they click Buy/Sell — i.e.
 * surface and backend agree on the "why".
 */
import * as React from "react";

// Server-side constant; duplicated here so we don't import a server module
// into a client component. If the server bumps the stale-after window,
// update this value in lockstep.
const STALE_AFTER_MS = 90_000;
const LAGGING_AFTER_MS = 5_000;
const POLL_MS = 30_000;
const PROBE_SYMBOL = "EURUSD";

type QuoteRow = {
  symbol: string;
  updatedAt: string;
  /**
   * Backend tags each quote with its source of truth:
   *   "live"      = real Twelve Data response (or any future real provider)
   *   "simulated" = synthesize() fallback because canonical adapter returned
   *                 empty (typically: daily credit budget exhausted on every
   *                 key in the pool). UI MUST surface this so the trader
   *                 doesn't think they're trading on real market levels.
   */
  provenance?: "live" | "simulated";
};

type State =
  | { kind: "unknown" }
  | { kind: "live"; ageMs: number }
  | { kind: "simulated"; ageMs: number }
  | { kind: "lagging"; ageMs: number }
  | { kind: "stale"; ageMs: number }
  | { kind: "down" }; // network error / endpoint 4xx/5xx

export function FeedStatusPill() {
  const [state, setState] = React.useState<State>({ kind: "unknown" });

  React.useEffect(() => {
    let alive = true;

    async function tick() {
      try {
        const r = await fetch(`/api/quotes?symbols=${PROBE_SYMBOL}`, { cache: "no-store" });
        if (!alive) return;
        if (!r.ok) {
          setState({ kind: "down" });
          return;
        }
        const rows = (await r.json()) as QuoteRow[];
        const row = Array.isArray(rows) ? rows.find((x) => x.symbol === PROBE_SYMBOL) ?? rows[0] : null;
        if (!row?.updatedAt) {
          setState({ kind: "down" });
          return;
        }
        const ageMs = Date.now() - new Date(row.updatedAt).getTime();
        // Provenance takes precedence over age — a fresh synthesized quote
        // is still not real market data; users need to know they're seeing
        // the deterministic walker, not Twelve Data.
        if (row.provenance === "simulated") setState({ kind: "simulated", ageMs });
        else if (ageMs > STALE_AFTER_MS) setState({ kind: "stale", ageMs });
        else if (ageMs > LAGGING_AFTER_MS) setState({ kind: "lagging", ageMs });
        else setState({ kind: "live", ageMs });
      } catch {
        if (alive) setState({ kind: "down" });
      }
    }

    tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <span
      data-testid="feed-status-pill"
      title={state.kind === "unknown" ? "Feed status loading…" : describe(state)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "0 6px",
        borderRadius: 8,
        border: `1px solid ${border(state)}`,
        background: bg(state),
        color: fg(state),
        fontSize: 10,
        lineHeight: "14px",
        height: 14,
        fontWeight: 600,
        letterSpacing: 0.3,
        textTransform: "uppercase",
      }}
    >
      <span
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: fg(state),
          display: "inline-block",
        }}
      />
      {label(state)}
    </span>
  );
}

function label(s: State): string {
  switch (s.kind) {
    case "unknown": return "Feed …";
    case "live": return "Feed Live";
    case "simulated": return "Feed Simulated";
    case "lagging": return `Feed Lag ${Math.round(s.ageMs / 1000)}s`;
    case "stale": return `Feed Stale ${Math.round(s.ageMs / 1000)}s`;
    case "down": return "Feed Down";
  }
}

function describe(s: State): string {
  switch (s.kind) {
    case "live":      return `Quote freshness OK (${Math.round(s.ageMs / 1000)}s old)`;
    case "simulated": return "Simulated feed: upstream provider unavailable — prices are deterministic walkers, not real market data";
    case "lagging":   return `Feed lagging: last quote ${Math.round(s.ageMs / 1000)}s ago — trade-open still allowed`;
    case "stale":     return `Feed STALE: last quote ${Math.round(s.ageMs / 1000)}s ago — server will reject MARKET orders until refreshed`;
    case "down":      return "Could not reach the quote endpoint";
    case "unknown":   return "Checking feed status…";
  }
}

function fg(s: State): string {
  return s.kind === "live"      ? "rgb(74, 222, 128)"   // green-400
       : s.kind === "simulated" ? "rgb(251, 191, 36)"   // amber-400 (warn — not real data)
       : s.kind === "lagging"   ? "rgb(251, 191, 36)"   // amber-400
       : s.kind === "stale"     ? "rgb(248, 113, 113)"  // red-400
       : s.kind === "down"      ? "rgb(248, 113, 113)"
       :                          "rgb(148, 163, 184)"; // slate-400 for unknown
}
function bg(s: State): string {
  return s.kind === "live"      ? "rgba(74, 222, 128, 0.12)"
       : s.kind === "simulated" ? "rgba(251, 191, 36, 0.14)"
       : s.kind === "lagging"   ? "rgba(251, 191, 36, 0.14)"
       : s.kind === "stale"     ? "rgba(248, 113, 113, 0.16)"
       : s.kind === "down"      ? "rgba(248, 113, 113, 0.16)"
       :                          "rgba(148, 163, 184, 0.10)";
}
function border(s: State): string {
  return s.kind === "live"      ? "rgba(74, 222, 128, 0.40)"
       : s.kind === "simulated" ? "rgba(251, 191, 36, 0.40)"
       : s.kind === "lagging"   ? "rgba(251, 191, 36, 0.40)"
       : s.kind === "stale"     ? "rgba(248, 113, 113, 0.40)"
       : s.kind === "down"      ? "rgba(248, 113, 113, 0.40)"
       :                          "rgba(148, 163, 184, 0.30)";
}
