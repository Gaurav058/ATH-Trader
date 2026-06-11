/**
 * FeedStatusBadge — Phase 5A.1 (AJJU priority).
 *
 * Single-symbol freshness pill used on the Positions tab and Chart screen
 * so the trader can see at a glance whether they're looking at real Twelve
 * Data ticks or synth-fallback prices. Mirrors the web `feed-status-pill`
 * (aeronex-client-terminal/src/components/workspace/feed-status-pill.tsx)
 * — same state machine, same thresholds, same colour semantics.
 *
 * Polls `/api/quotes?symbols=<probe>` every 30s and reads
 *   • `provenance` ("live" | "simulated") — added by the backend in
 *     2026-06-10 to flag synth-fallback responses.
 *   • `updatedAt` — used to compute staleness.
 *
 * State machine (provenance takes precedence over age):
 *   live      — provenance="live" AND age <= 5s
 *   lagging   — provenance="live" AND 5s < age <= 90s
 *   simulated — provenance="simulated" (any age)
 *   stale     — provenance="live" AND age > 90s
 *   down      — endpoint unreachable / 4xx / 5xx
 *
 * The 90s ceiling matches FP-TWELVE.runtimeConfig.staleAfterMs and the
 * server-side STALE_QUOTE gate in /api/trades.
 */
import * as React from "react";
import { View, Text } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { apiGet } from "@/lib/api-client";

const STALE_AFTER_MS = 90_000;
const LAGGING_AFTER_MS = 5_000;
const POLL_MS = 30_000;

type State =
  | { kind: "unknown" }
  | { kind: "live"; ageMs: number }
  | { kind: "lagging"; ageMs: number }
  | { kind: "simulated"; ageMs: number }
  | { kind: "stale"; ageMs: number }
  | { kind: "down" };

type QuoteRow = {
  symbol: string;
  updatedAt?: string;
  provenance?: "live" | "simulated";
};

export function FeedStatusBadge({ symbol = "EURUSD" }: { symbol?: string }) {
  const theme = useTheme();
  const [state, setState] = React.useState<State>({ kind: "unknown" });

  React.useEffect(() => {
    let alive = true;

    const tick = async () => {
      try {
        const rows = await apiGet<QuoteRow[]>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`);
        if (!alive) return;
        const row = Array.isArray(rows)
          ? rows.find((r) => r.symbol === symbol) ?? rows[0]
          : null;
        if (!row?.updatedAt) {
          setState({ kind: "down" });
          return;
        }
        const ageMs = Date.now() - new Date(row.updatedAt).getTime();
        if (row.provenance === "simulated") {
          setState({ kind: "simulated", ageMs });
        } else if (ageMs > STALE_AFTER_MS) {
          setState({ kind: "stale", ageMs });
        } else if (ageMs > LAGGING_AFTER_MS) {
          setState({ kind: "lagging", ageMs });
        } else {
          setState({ kind: "live", ageMs });
        }
      } catch {
        if (alive) setState({ kind: "down" });
      }
    };

    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [symbol]);

  const colors = colorsFor(state, theme);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.bg,
      }}
      accessibilityLabel={describe(state)}
    >
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 999,
          backgroundColor: colors.fg,
        }}
      />
      <Text
        style={{
          color: colors.fg,
          fontSize: 9,
          fontWeight: "700",
          letterSpacing: 0.4,
          textTransform: "uppercase",
        }}
      >
        {label(state)}
      </Text>
    </View>
  );
}

function label(s: State): string {
  switch (s.kind) {
    case "unknown": return "Feed …";
    case "live": return "Feed Live";
    case "lagging": return `Lag ${Math.round(s.ageMs / 1000)}s`;
    case "simulated": return "Simulated";
    case "stale": return `Stale ${Math.round(s.ageMs / 1000)}s`;
    case "down": return "Feed Down";
  }
}

function describe(s: State): string {
  switch (s.kind) {
    case "unknown": return "Checking feed status…";
    case "live": return `Live feed (${Math.round(s.ageMs / 1000)}s old)`;
    case "lagging": return `Feed lagging — last quote ${Math.round(s.ageMs / 1000)}s ago`;
    case "simulated": return "Simulated feed — upstream unavailable, prices are deterministic walkers";
    case "stale": return `Feed STALE — last quote ${Math.round(s.ageMs / 1000)}s ago. Trade-open may be rejected.`;
    case "down": return "Quote endpoint unreachable";
  }
}

function colorsFor(
  s: State,
  theme: ReturnType<typeof useTheme>,
): { fg: string; bg: string; border: string } {
  const good = theme.palette.status.good;
  const bad = theme.palette.status.bad;
  const warn = theme.palette.status.warn;
  const muted = theme.palette.fg.dim;
  switch (s.kind) {
    case "live":
      return { fg: good, bg: rgba(good, 0.12), border: rgba(good, 0.4) };
    case "lagging":
    case "simulated":
      return { fg: warn, bg: rgba(warn, 0.14), border: rgba(warn, 0.4) };
    case "stale":
    case "down":
      return { fg: bad, bg: rgba(bad, 0.16), border: rgba(bad, 0.4) };
    case "unknown":
    default:
      return { fg: muted, bg: rgba(muted, 0.1), border: rgba(muted, 0.3) };
  }
}

// rgba helper — palette colors are hex strings; RN doesn't accept hex + alpha
// directly so we parse and recombine. Tolerates 3/6/8 char hex.
function rgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const expand = (s: string) =>
    s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
  const full = expand(h.slice(0, 6));
  if (full.length < 6) return `rgba(128,128,128,${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
