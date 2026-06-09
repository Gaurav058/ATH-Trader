/**
 * History tab — closed trades.
 *
 * Reference: MT5 Trade History, KuCoin Order History.
 *
 *   Filter chips: All / Trades / Deposits / Withdrawals
 *   FlatList of closed positions
 */
import * as React from "react";
import { View, Text, FlatList, Pressable } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_HISTORY } from "@/lib/mock-data";
import { fmtMoney, fmtLot, fmtTimestamp } from "@/lib/format";
import type { Position } from "@/lib/api-types";

const FILTERS = ["All", "Buy only", "Sell only", "Profit", "Loss"] as const;
type Filter = (typeof FILTERS)[number];

export default function HistoryScreen() {
  const theme = useTheme();
  const [filter, setFilter] = React.useState<Filter>("All");

  const filtered = MOCK_HISTORY.filter((p) => {
    if (filter === "Buy only") return p.side === "BUY";
    if (filter === "Sell only") return p.side === "SELL";
    if (filter === "Profit") return p.pnl > 0;
    if (filter === "Loss") return p.pnl < 0;
    return true;
  });

  const totalPnL = filtered.reduce((sum, p) => sum + p.pnl, 0);

  return (
    <SafeScreen>
      <ScreenHeader title="History" subtitle={`${filtered.length} closed trade${filtered.length === 1 ? "" : "s"}`} />

      <FlatList
        data={FILTERS as readonly Filter[]}
        keyExtractor={(f) => f}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.md,
        }}
        style={{ flexGrow: 0 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setFilter(item);
            }}
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.xs + 2,
              borderRadius: theme.radius.full,
              backgroundColor:
                filter === item ? theme.palette.brand[500] : theme.palette.ink[700],
            }}
          >
            <Text
              style={{
                color: filter === item ? "#ffffff" : theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                fontWeight: theme.typography.weight.semibold,
              }}
            >
              {item}
            </Text>
          </Pressable>
        )}
      />

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.md,
        }}
      >
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size["2xs"],
            letterSpacing: 0.6,
            textTransform: "uppercase",
          }}
        >
          Net result
        </Text>
        <Text
          style={{
            color:
              totalPnL >= 0 ? theme.palette.buy[500] : theme.palette.sell[500],
            fontSize: theme.typography.size.sm,
            fontFamily: theme.typography.family.monoBold,
            fontVariant: ["tabular-nums"],
            fontWeight: theme.typography.weight.semibold,
          }}
        >
          {totalPnL >= 0 ? "+" : ""}
          {fmtMoney(totalPnL, "USD")}
        </Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing["3xl"],
          gap: theme.spacing.sm,
        }}
        ListEmptyComponent={
          <EmptyState
            icon="time-outline"
            title="No closed trades yet"
            description="Closed positions, fills, and order rejections will appear here."
          />
        }
        renderItem={({ item }) => <HistoryCard position={item} />}
      />
    </SafeScreen>
  );
}

function HistoryCard({ position }: { position: Position }) {
  const theme = useTheme();
  const profit = position.pnl >= 0;

  return (
    <Card padded={false}>
      <View style={{ padding: theme.spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.md,
              fontWeight: theme.typography.weight.semibold,
              fontFamily: theme.typography.family.monoBold,
            }}
          >
            {position.symbol}
          </Text>
          <Pill label={position.side} tone={position.side === "BUY" ? "buy" : "sell"} />
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
            }}
          >
            {fmtLot(position.volume)} lot
          </Text>
          <View style={{ flex: 1 }} />
          <Text
            style={{
              color: profit ? theme.palette.buy[500] : theme.palette.sell[500],
              fontSize: theme.typography.size.md,
              fontFamily: theme.typography.family.monoBold,
              fontVariant: ["tabular-nums"],
              fontWeight: theme.typography.weight.semibold,
            }}
          >
            {profit ? "+" : ""}
            {fmtMoney(position.pnl, "USD")}
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: theme.spacing.xs,
          }}
        >
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
              fontFamily: theme.typography.family.mono,
              fontVariant: ["tabular-nums"],
            }}
          >
            {position.openPrice.toFixed(5)} → {position.currentPrice.toFixed(5)}
          </Text>
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
            }}
          >
            {fmtTimestamp(position.openedAt)}
          </Text>
        </View>
      </View>
    </Card>
  );
}
