/**
 * History tab — closed trades.
 *
 * Reference: MT5 Trade History, KuCoin Order History.
 *
 *   Filter chips: All / Trades / Deposits / Withdrawals
 *   FlatList of closed positions
 */
import * as React from "react";
import { View, Text, FlatList, Pressable, RefreshControl } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { fmtMoney, fmtLot, fmtTimestamp } from "@/lib/format";
import { useClosedTrades, type TradeRow } from "@/hooks/use-trades";

const FILTERS = ["All", "Buy only", "Sell only", "Profit", "Loss"] as const;
type Filter = (typeof FILTERS)[number];

export default function HistoryScreen() {
  const theme = useTheme();
  const [filter, setFilter] = React.useState<Filter>("All");
  // P0 mock-data fix (audit 2026-06-10): the previous version hardcoded
  // MOCK_HISTORY so the closed-trades list was fake. Wired to the live
  // /api/trades?status=CLOSED endpoint. Server-side RBAC restricts to
  // the authenticated client's trades.
  const tradesQ = useClosedTrades({ limit: 200 });
  const trades = React.useMemo(() => tradesQ.data ?? [], [tradesQ.data]);

  const filtered = React.useMemo(() => {
    return trades.filter((t) => {
      const pnlNum = Number(t.pnl ?? 0);
      if (filter === "Buy only") return t.side === "BUY";
      if (filter === "Sell only") return t.side === "SELL";
      if (filter === "Profit") return pnlNum > 0;
      if (filter === "Loss") return pnlNum < 0;
      return true;
    });
  }, [trades, filter]);

  const totalPnL = filtered.reduce((sum, t) => sum + Number(t.pnl ?? 0), 0);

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
        keyExtractor={(t) => t.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing["3xl"],
          gap: theme.spacing.sm,
        }}
        refreshControl={
          <RefreshControl
            refreshing={tradesQ.isFetching && !tradesQ.isLoading}
            onRefresh={() => void tradesQ.refetch()}
            tintColor={theme.palette.fg.dim}
          />
        }
        ListEmptyComponent={
          tradesQ.isLoading ? null : (
            <EmptyState
              icon="time-outline"
              title="No closed trades yet"
              description={
                filter === "All"
                  ? "Your closed trades will appear here."
                  : `No trades match the "${filter}" filter.`
              }
            />
          )
        }
        renderItem={({ item }) => <HistoryCard trade={item} />}
      />
    </SafeScreen>
  );
}

function HistoryCard({ trade }: { trade: TradeRow }) {
  const theme = useTheme();
  const pnl = Number(trade.pnl ?? 0);
  const profit = pnl >= 0;
  const openPriceNum = Number(trade.openPrice);
  const closePriceNum = trade.closePrice != null ? Number(trade.closePrice) : openPriceNum;
  const volumeNum = Number(trade.volume);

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
            {trade.symbol}
          </Text>
          <Pill label={trade.side} tone={trade.side === "BUY" ? "buy" : "sell"} />
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
            }}
          >
            {fmtLot(volumeNum)} lot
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
            {fmtMoney(pnl, "USD")}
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
            {openPriceNum.toFixed(5)} → {closePriceNum.toFixed(5)}
          </Text>
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
            }}
          >
            {fmtTimestamp(trade.closedAt ?? trade.openedAt)}
          </Text>
        </View>
      </View>
    </Card>
  );
}
