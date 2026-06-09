/**
 * Positions tab — open positions list with live P&L.
 *
 * Reference: MT5 mobile Trade tab.
 *
 *   AccountStrip (sticky top)
 *   Summary card: open P&L, swap, commission, net
 *   FlatList of PositionCard rows
 *      - symbol + side pill
 *      - volume + open price + current price
 *      - SL / TP rows
 *      - live P&L on the right
 *      - Close button
 */
import * as React from "react";
import { View, Text, FlatList, Pressable, Alert } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { AccountStrip } from "@/components/AccountStrip";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { PriceText } from "@/components/ui/PriceText";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorView } from "@/components/ui/ErrorView";
import { Skeleton } from "@/components/ui/Skeleton";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_ACCOUNT, MOCK_WATCHLIST } from "@/lib/mock-data";
import { useAccount, usePositions } from "@/hooks/use-account";
import { useCloseTrade } from "@/hooks/use-trades";
import { fmtMoney, fmtLot } from "@/lib/format";
import type { Position } from "@/lib/api-types";

export default function PositionsScreen() {
  const theme = useTheme();
  const accountQ = useAccount();
  const positionsQ = usePositions(accountQ.data?.id);
  const closeMut = useCloseTrade();
  const account = accountQ.data ?? MOCK_ACCOUNT;
  const positions = positionsQ.data ?? [];

  const totals = React.useMemo(() => {
    let pnl = 0;
    let swap = 0;
    let commission = 0;
    for (const p of positions) {
      pnl += p.pnl;
      swap += p.swap;
      commission += p.commission;
    }
    return { pnl, swap, commission, net: pnl + swap + commission };
  }, [positions]);

  const onClose = (p: Position) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      `Close ${p.symbol}?`,
      `Closing ${fmtLot(p.volume)} ${p.side} @ ~${p.currentPrice.toFixed(5)} — P&L ${fmtMoney(p.pnl, "USD")}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Close position",
          style: "destructive",
          onPress: async () => {
            try {
              await closeMut.mutateAsync({ tradeId: p.id, closePrice: p.currentPrice });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeScreen>
      <AccountStrip account={account} freshness="fresh" />
      <FlatList
        data={positions}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing["3xl"],
          gap: theme.spacing.md,
        }}
        ListHeaderComponent={
          positions.length > 0 ? (
            <Card variant="default" padded>
              <Text style={{ ...sectionLabel(theme) }}>Account summary</Text>
              <View style={{ flexDirection: "row", marginTop: theme.spacing.sm }}>
                <SummaryStat label="Open P&L" value={fmtMoney(totals.pnl, "USD")} tone={toneFromNumber(totals.pnl, theme)} />
                <SummaryStat label="Swap" value={fmtMoney(totals.swap, "USD")} />
                <SummaryStat label="Commission" value={fmtMoney(totals.commission, "USD")} />
                <SummaryStat label="Net" value={fmtMoney(totals.net, "USD")} tone={toneFromNumber(totals.net, theme)} />
              </View>
            </Card>
          ) : null
        }
        ListEmptyComponent={
          positionsQ.isLoading ? (
            <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
              <Skeleton height={80} />
              <Skeleton height={80} />
            </View>
          ) : positionsQ.isError ? (
            <ErrorView error={positionsQ.error} onRetry={() => positionsQ.refetch()} />
          ) : (
            <EmptyState
              icon="briefcase-outline"
              title="No open positions"
              description="Place a market order from the Trade tab and your positions will appear here with live P&L."
              ctaLabel="Go to Trade"
              onCtaPress={() => router.replace("/(app)/(tabs)/trade")}
            />
          )
        }
        renderItem={({ item }) => (
          <PositionCard position={item} onClose={() => onClose(item)} />
        )}
      />
    </SafeScreen>
  );
}

function PositionCard({ position, onClose }: { position: Position; onClose: () => void }) {
  const theme = useTheme();
  const tone = position.pnl >= 0 ? "buy" : "sell";
  const digits = MOCK_WATCHLIST.find((r) => r.symbol.symbol === position.symbol)?.symbol.digits ?? 5;

  return (
    <Card padded>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size.lg,
            fontWeight: theme.typography.weight.bold,
            fontFamily: theme.typography.family.monoBold,
          }}
        >
          {position.symbol}
        </Text>
        <Pill label={position.side} tone={position.side === "BUY" ? "buy" : "sell"} />
        <Pill label={`${fmtLot(position.volume)} lot`} tone="muted" />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() =>
            router.push({ pathname: "/(app)/chart/[symbol]", params: { symbol: position.symbol } })
          }
          hitSlop={10}
        >
          <Ionicons name="stats-chart" size={18} color={theme.palette.fg.secondary} />
        </Pressable>
      </View>

      <View style={{ flexDirection: "row", marginTop: theme.spacing.md, gap: theme.spacing.xl }}>
        <KeyValue label="Open" value={position.openPrice.toFixed(digits)} mono />
        <KeyValue label="Current" value={position.currentPrice.toFixed(digits)} mono />
      </View>

      {(position.sl != null || position.tp != null) && (
        <View style={{ flexDirection: "row", marginTop: theme.spacing.sm, gap: theme.spacing.xl }}>
          {position.sl != null && <KeyValue label="SL" value={position.sl.toFixed(digits)} mono />}
          {position.tp != null && <KeyValue label="TP" value={position.tp.toFixed(digits)} mono />}
        </View>
      )}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginTop: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={sectionLabel(theme)}>P&L (live)</Text>
          <PriceText
            value={position.pnl}
            digits={2}
            variant={tone === "buy" ? "buy" : "sell"}
            size="xl"
            bold
          />
        </View>
        <Button label="Close" variant="secondary" size="sm" fullWidth={false} onPress={onClose} />
      </View>
    </Card>
  );
}

function KeyValue({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const theme = useTheme();
  return (
    <View>
      <Text style={sectionLabel(theme)}>{label}</Text>
      <Text
        style={{
          color: theme.palette.fg.primary,
          fontSize: theme.typography.size.sm,
          fontFamily: mono ? theme.typography.family.mono : theme.typography.family.sans,
          fontVariant: mono ? ["tabular-nums"] : undefined,
          marginTop: 2,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={sectionLabel(theme)}>{label}</Text>
      <Text
        style={{
          color: tone ?? theme.palette.fg.primary,
          fontSize: theme.typography.size.md,
          fontFamily: theme.typography.family.monoBold,
          fontVariant: ["tabular-nums"],
          marginTop: 2,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function sectionLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
  };
}

function toneFromNumber(n: number, theme: ReturnType<typeof useTheme>) {
  if (n > 0) return theme.palette.buy[500];
  if (n < 0) return theme.palette.sell[500];
  return theme.palette.fg.primary;
}
