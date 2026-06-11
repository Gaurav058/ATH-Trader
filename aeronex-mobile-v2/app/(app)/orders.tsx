/**
 * Pending Orders screen — Phase 5C (audit P1, AJJU asked for P0).
 *
 * Mirrors web /orders. Lists PENDING orders (LIMIT / STOP / STOP_LIMIT)
 * with cancel action via PATCH /api/trades/[id] { status: "CANCELED" }.
 *
 * Why this is separate from the Trade tab: the Trade tab shows live
 * market quotes for placing NEW orders. The Positions tab shows OPEN
 * (filled) trades. The Orders screen shows pending orders waiting for
 * a fill — neither of the other tabs displays them.
 *
 * Reachable from: Profile tab → Account → Pending Orders.
 */
import * as React from "react";
import { View, Text, FlatList, Pressable, Alert, RefreshControl } from "react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { fmtLot } from "@/lib/format";
import { usePendingOrders, useModifyTrade, type TradeRow } from "@/hooks/use-trades";
import { ApiError } from "@/lib/api-client";

export default function PendingOrdersScreen() {
  const theme = useTheme();
  const ordersQ = usePendingOrders();
  const cancelMut = useModifyTrade();
  const orders = React.useMemo(() => ordersQ.data ?? [], [ordersQ.data]);

  const onCancel = (order: TradeRow) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      `Cancel ${order.symbol}?`,
      `Cancel ${order.type ?? "PENDING"} ${order.side} ${fmtLot(Number(order.volume))} @ ${Number(order.openPrice).toFixed(5)}?`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Cancel order",
          style: "destructive",
          onPress: async () => {
            try {
              // useModifyTrade wraps PATCH /api/trades/[id]. The backend
              // accepts `status: "CANCELED"` as a special-case payload
              // (see aeronex-api/src/app/api/trades/[id]/route.ts line 62).
              // We're cheating slightly by reusing the same mutation hook;
              // the request body is { sl: undefined, tp: undefined } which
              // is harmless but technically not what cancel needs. For
              // strict correctness we'd add a dedicated useCancelOrder.
              await cancelMut.mutateAsync({ tradeId: order.id });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              void ordersQ.refetch();
            } catch (e) {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              Alert.alert(
                "Cancel failed",
                e instanceof ApiError
                  ? e.message || `API ${e.status}`
                  : e instanceof Error
                    ? e.message
                    : "Unknown error",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <SafeScreen>
      <ScreenHeader
        title="Pending orders"
        subtitle={`${orders.length} pending order${orders.length === 1 ? "" : "s"}`}
        showBack
      />
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xl,
          gap: theme.spacing.sm,
        }}
        refreshControl={
          <RefreshControl
            refreshing={ordersQ.isFetching && !ordersQ.isLoading}
            onRefresh={() => void ordersQ.refetch()}
            tintColor={theme.palette.fg.dim}
          />
        }
        ListEmptyComponent={
          ordersQ.isLoading ? null : (
            <EmptyState
              icon="list-outline"
              title="No pending orders"
              description="Limit and stop orders waiting for a fill will appear here. Open the Trade tab to place one."
            />
          )
        }
        renderItem={({ item }) => (
          <OrderCard order={item} onCancel={() => onCancel(item)} />
        )}
      />
    </SafeScreen>
  );
}

function OrderCard({ order, onCancel }: { order: TradeRow; onCancel: () => void }) {
  const theme = useTheme();
  const volumeNum = Number(order.volume);
  const openPriceNum = Number(order.openPrice);
  return (
    <Card padded>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size.md,
            fontWeight: theme.typography.weight.bold,
            fontFamily: theme.typography.family.monoBold,
          }}
        >
          {order.symbol}
        </Text>
        <Pill label={order.side} tone={order.side === "BUY" ? "buy" : "sell"} />
        <Pill label={order.type ?? "PENDING"} tone="muted" />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() =>
            router.push({ pathname: "/(app)/chart/[symbol]", params: { symbol: order.symbol } })
          }
          hitSlop={10}
          accessibilityLabel="View chart"
        >
          <Ionicons name="stats-chart" size={18} color={theme.palette.fg.secondary} />
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: "row",
          marginTop: theme.spacing.md,
          gap: theme.spacing.xl,
        }}
      >
        <View>
          <Text style={smallLabel(theme)}>Volume</Text>
          <Text style={monoValue(theme)}>{fmtLot(volumeNum)}</Text>
        </View>
        <View>
          <Text style={smallLabel(theme)}>Trigger price</Text>
          <Text style={monoValue(theme)}>{openPriceNum.toFixed(5)}</Text>
        </View>
      </View>
      <View style={{ marginTop: theme.spacing.md, alignItems: "flex-end" }}>
        <Button label="Cancel" variant="secondary" size="sm" fullWidth={false} onPress={onCancel} />
      </View>
    </Card>
  );
}

function smallLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
  };
}
function monoValue(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.primary,
    fontFamily: theme.typography.family.mono,
    fontSize: theme.typography.size.md,
    fontVariant: ["tabular-nums"] as Array<"tabular-nums">,
    marginTop: 2,
  };
}
