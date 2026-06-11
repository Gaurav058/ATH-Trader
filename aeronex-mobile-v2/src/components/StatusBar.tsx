/**
 * StatusBar — Phase 5C (audit P1, AJJU's must-have).
 *
 * Compact 28-32px bar that gives mobile traders the same at-a-glance
 * operational context the web client portal already has in its 20px
 * sticky bottom bar. Surfaces:
 *
 *   • Account code  (short "ACC-XXXX")
 *   • Leverage      ("1:100")
 *   • Margin %      (usedMargin / equity)
 *   • Ping latency  (rolling EMA of /api/health round-trip)
 *   • Feed badge    (FeedStatusBadge — provenance + age)
 *
 * Renders nothing while the account is loading so the strip doesn't
 * flash empty placeholders. Designed to drop into the top of Trade,
 * Positions, and any other workspace tabs.
 *
 * Why a single component and not three: traders glance at this in a
 * single scan. Splitting across the tab header / account strip would
 * require eye-jumps and cost more screen-real-estate.
 */
import * as React from "react";
import { View, Text } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useAccount } from "@/hooks/use-account";
import { apiGet } from "@/lib/api-client";
import { FeedStatusBadge } from "@/components/FeedStatusBadge";

// Probe /api/health every 10s. Rolling 4-sample EMA so a single slow
// round-trip doesn't make the pill flicker.
const PING_INTERVAL_MS = 10_000;
const PING_EMA_ALPHA = 0.5;

function usePing(): { ms: number | null; ok: boolean } {
  const [state, setState] = React.useState<{ ms: number | null; ok: boolean }>({
    ms: null,
    ok: true,
  });
  const emaRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    let alive = true;
    const tick = async () => {
      const t0 = Date.now();
      try {
        await apiGet<unknown>("/api/health");
        if (!alive) return;
        const rtt = Date.now() - t0;
        const prev = emaRef.current;
        const ema = prev == null ? rtt : Math.round(prev * (1 - PING_EMA_ALPHA) + rtt * PING_EMA_ALPHA);
        emaRef.current = ema;
        setState({ ms: ema, ok: true });
      } catch {
        if (alive) setState({ ms: null, ok: false });
      }
    };
    void tick();
    const id = setInterval(tick, PING_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return state;
}

export function StatusBar({ probeSymbol = "EURUSD" }: { probeSymbol?: string }) {
  const theme = useTheme();
  const accountQ = useAccount();
  const ping = usePing();

  const account = accountQ.data;
  // Hide the strip entirely until we have a real account — avoids the
  // brief flash of a half-loaded placeholder.
  if (!account) return null;

  const balance = Number(account.balance ?? 0);
  const equity = Number(account.equity ?? balance);
  const marginUsed = Number(account.marginUsed ?? 0);
  const marginPct = balance > 0 ? Math.min(100, (marginUsed / balance) * 100) : 0;

  const leverageLabel = `1:${account.leverage ?? 100}`;
  const shortCode = (account.code ?? account.id ?? "").slice(0, 12);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
        backgroundColor: theme.palette.ink[800],
      }}
    >
      {/* Account + leverage */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 999,
            backgroundColor: theme.palette.status.good,
          }}
        />
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: 10,
            fontWeight: "700",
            fontFamily: theme.typography.family.mono,
          }}
          numberOfLines={1}
        >
          {shortCode}
        </Text>
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: 10,
          }}
        >
          ·
        </Text>
        <Text
          style={{
            color: theme.palette.fg.secondary,
            fontSize: 10,
            fontFamily: theme.typography.family.mono,
          }}
        >
          {leverageLabel}
        </Text>
      </View>

      {/* Margin % — colour-shifts to warn/bad as use approaches 100 */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: 9,
            textTransform: "uppercase",
            letterSpacing: 0.4,
          }}
        >
          Margin
        </Text>
        <Text
          style={{
            color:
              marginPct > 90
                ? theme.palette.status.bad
                : marginPct > 60
                  ? theme.palette.status.warn
                  : theme.palette.fg.secondary,
            fontSize: 10,
            fontFamily: theme.typography.family.mono,
            fontWeight: "600",
          }}
        >
          {marginPct.toFixed(0)}%
        </Text>
      </View>

      <View style={{ flex: 1 }} />

      {/* Ping */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: 9,
            textTransform: "uppercase",
            letterSpacing: 0.4,
          }}
        >
          Ping
        </Text>
        <Text
          style={{
            color: !ping.ok
              ? theme.palette.status.bad
              : ping.ms == null
                ? theme.palette.fg.dim
                : ping.ms < 300
                  ? theme.palette.status.good
                  : ping.ms < 800
                    ? theme.palette.status.warn
                    : theme.palette.status.bad,
            fontSize: 10,
            fontFamily: theme.typography.family.mono,
            fontWeight: "600",
          }}
        >
          {!ping.ok ? "down" : ping.ms == null ? "…" : `${ping.ms}ms`}
        </Text>
      </View>

      {/* Feed */}
      <FeedStatusBadge symbol={probeSymbol} />
    </View>
  );
}
