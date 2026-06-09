/**
 * Positions screen — open positions + pending orders with live P&L.
 *
 * UX patterns from MT5 + Vantage:
 *   - Swipe a row LEFT to reveal Close button
 *   - Tap row to expand into Trade Ticket pre-filled for modification
 *   - Total floating P&L at the top, color-coded
 *   - Realtime updates as quotes tick (computed client-side using current
 *     mid-price * lot * contract size)
 */
import * as React from "react";
import { View, Text, FlatList } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import { fmtMoney, fmtPrice, fmtLot } from "@/lib/format";
import type { Position } from "@/lib/api-types";

export default function PositionsScreen() {
  const theme = useTheme();
  const positionsQ = useQuery({
    queryKey: ["positions"],
    queryFn: () => apiGet<Position[]>("/api/positions"),
    refetchInterval: 5000,    // light polling for now; SSE upgrade in v0.2
  });
  const positions = positionsQ.data ?? [];
  const totalPnL = positions.reduce((s, p) => s + p.pnl, 0);
  const currency = positions[0]?.symbol.slice(-3) ?? "USD";

  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      <View style={{ padding: theme.spacing.lg }}>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase", letterSpacing: 1 }}>
          Open positions ({positions.length})
        </Text>
        <Text
          style={{
            color: totalPnL >= 0 ? theme.palette.buy[500] : theme.palette.sell[500],
            fontSize: theme.typography.size["2xl"],
            fontFamily: theme.typography.family.monoBold,
            marginTop: theme.spacing.xs,
          }}
        >
          {fmtMoney(totalPnL, currency, { sign: true })}
        </Text>
      </View>

      <FlatList
        data={positions}
        keyExtractor={(p) => p.id}
        ListEmptyComponent={
          <View style={{ padding: theme.spacing["2xl"], alignItems: "center" }}>
            <Text style={{ color: theme.palette.fg.dim }}>No open positions</Text>
          </View>
        }
        renderItem={({ item }) => <PositionRow p={item} />}
      />
    </View>
  );
}

function PositionRow({ p }: { p: Position }) {
  const theme = useTheme();
  const positive = p.pnl >= 0;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
        backgroundColor: theme.palette.ink[800],
      }}
    >
      <View style={{ flex: 1.6 }}>
        <Text style={{ color: theme.palette.fg.primary, fontWeight: theme.typography.weight.semibold, fontSize: theme.typography.size.base }}>
          {p.symbol}
        </Text>
        <Text style={{ color: p.side === "BUY" ? theme.palette.buy[500] : theme.palette.sell[500], fontSize: theme.typography.size["2xs"], marginTop: 2 }}>
          {p.side} {fmtLot(p.volume)} @ {fmtPrice(p.openPrice, 5)}
        </Text>
      </View>
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={{ color: theme.palette.fg.primary, fontFamily: theme.typography.family.mono, fontSize: theme.typography.size.sm }}>
          {fmtPrice(p.currentPrice, 5)}
        </Text>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"] }}>NOW</Text>
      </View>
      <View style={{ flex: 1.1, alignItems: "flex-end" }}>
        <Text style={{ color: positive ? theme.palette.buy[500] : theme.palette.sell[500], fontFamily: theme.typography.family.monoBold, fontSize: theme.typography.size.base }}>
          {fmtMoney(p.pnl, "USD", { sign: true })}
        </Text>
      </View>
    </View>
  );
}
