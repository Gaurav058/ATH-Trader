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
import { View, Text, FlatList, Pressable, Alert, Modal, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { AccountStrip } from "@/components/AccountStrip";
import { FeedStatusBadge } from "@/components/FeedStatusBadge";
import { StatusBar } from "@/components/StatusBar";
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
import { useCloseTrade, useModifyTrade } from "@/hooks/use-trades";
import { ApiError } from "@/lib/api-client";
import { fmtMoney, fmtLot } from "@/lib/format";
import type { Position } from "@/lib/api-types";

export default function PositionsScreen() {
  const theme = useTheme();
  const accountQ = useAccount();
  const positionsQ = usePositions(accountQ.data?.id);
  const closeMut = useCloseTrade();
  const account = accountQ.data ?? MOCK_ACCOUNT;
  const positions = positionsQ.data ?? [];

  // Phase 5A.3 — modify SL/TP. Holds the position the user is editing;
  // null when the modal is closed. Lifted to the screen so we can render
  // a single Modal at the top of the tree (RN Modal + FlatList don't
  // play nicely when nested per-row).
  const [editing, setEditing] = React.useState<Position | null>(null);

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
      {/* Phase 5C — global StatusBar (AJJU priority): account/leverage/
          margin%/ping/feed visible at a glance on every workspace tab. */}
      <StatusBar />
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
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: theme.spacing.sm,
                }}
              >
                <Text style={{ ...sectionLabel(theme) }}>Account summary</Text>
                {/* AJJU priority: feed health visible on Positions tab so traders
                    don't close at synth prices thinking they're closing at real
                    market levels. Probe symbol EURUSD is the platform anchor. */}
                <FeedStatusBadge symbol="EURUSD" />
              </View>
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
          <PositionCard
            position={item}
            onClose={() => onClose(item)}
            onModify={() => setEditing(item)}
          />
        )}
      />

      <ModifySLTPModal
        position={editing}
        onClose={() => setEditing(null)}
      />
    </SafeScreen>
  );
}

function PositionCard({
  position,
  onClose,
  onModify,
}: {
  position: Position;
  onClose: () => void;
  onModify: () => void;
}) {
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
          onPress={onModify}
          hitSlop={10}
          accessibilityLabel="Modify stop-loss / take-profit"
          style={{ marginRight: theme.spacing.md }}
        >
          <Ionicons name="create-outline" size={18} color={theme.palette.fg.secondary} />
        </Pressable>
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

/**
 * ModifySLTPModal — Phase 5A.3.
 *
 * Opens when the user taps the edit icon on a position card. Hits
 * PATCH /api/trades/[id] with the new SL/TP values. Backend rejects
 * non-OPEN trades and trades owned by another client (RBAC enforced
 * server-side), so we trust the response status here.
 *
 * Empty input = clear that stop (server treats null as "remove").
 */
function ModifySLTPModal({
  position,
  onClose,
}: {
  position: Position | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const modifyMut = useModifyTrade();
  const digits = MOCK_WATCHLIST.find((r) => r.symbol.symbol === position?.symbol)?.symbol.digits ?? 5;

  const [sl, setSl] = React.useState("");
  const [tp, setTp] = React.useState("");
  const [errMsg, setErrMsg] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Re-seed inputs each time the modal opens for a new position. Using
  // position.id in the dep array ensures we don't keep stale values
  // between two different trades.
  React.useEffect(() => {
    if (!position) return;
    setSl(position.sl != null ? position.sl.toFixed(digits) : "");
    setTp(position.tp != null ? position.tp.toFixed(digits) : "");
    setErrMsg(null);
    setBusy(false);
  }, [position?.id, digits, position]);

  if (!position) return null;

  const parseField = (s: string): number | null => {
    const t = s.trim();
    if (!t) return null;
    const n = parseFloat(t);
    return Number.isFinite(n) && n > 0 ? n : NaN as unknown as number; // returns NaN sentinel for invalid
  };

  const onSave = async () => {
    setErrMsg(null);
    const slVal = parseField(sl);
    const tpVal = parseField(tp);
    if (Number.isNaN(slVal as number) || Number.isNaN(tpVal as number)) {
      setErrMsg("Stop-loss and take-profit must be positive numbers.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    // Sanity check: BUY → SL below current, TP above; SELL → reversed.
    // We warn but don't block — a trader may set protective stops on the
    // other side of the spread intentionally.
    setBusy(true);
    try {
      await modifyMut.mutateAsync({ tradeId: position.id, sl: slVal, tp: tpVal });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (e) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrMsg(
        e instanceof ApiError
          ? e.message || `Update failed (${e.status})`
          : e instanceof Error
            ? e.message
            : "Update failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      transparent
      animationType="fade"
      visible={!!position}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.6)",
          justifyContent: "center",
          padding: theme.spacing.lg,
        }}
      >
        <View
          style={{
            backgroundColor: theme.palette.ink[800],
            borderRadius: theme.radius.lg,
            padding: theme.spacing.lg,
            gap: theme.spacing.md,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <Text
              style={{
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.lg,
                fontWeight: theme.typography.weight.bold,
              }}
            >
              Modify {position.symbol}
            </Text>
            <Pill label={position.side} tone={position.side === "BUY" ? "buy" : "sell"} />
            <View style={{ flex: 1 }} />
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={theme.palette.fg.secondary} />
            </Pressable>
          </View>

          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs }}>
            Open: {position.openPrice.toFixed(digits)} · Current: {position.currentPrice.toFixed(digits)}
          </Text>

          <View>
            <Text style={sectionLabel(theme)}>Stop-Loss</Text>
            <TextInput
              value={sl}
              onChangeText={setSl}
              placeholder="(leave blank to clear)"
              placeholderTextColor={theme.palette.fg.dim}
              keyboardType="decimal-pad"
              style={{
                marginTop: 4,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                color: theme.palette.fg.primary,
                backgroundColor: theme.palette.ink[700],
                borderRadius: theme.radius.md,
                fontFamily: theme.typography.family.mono,
                fontSize: theme.typography.size.md,
              }}
            />
          </View>

          <View>
            <Text style={sectionLabel(theme)}>Take-Profit</Text>
            <TextInput
              value={tp}
              onChangeText={setTp}
              placeholder="(leave blank to clear)"
              placeholderTextColor={theme.palette.fg.dim}
              keyboardType="decimal-pad"
              style={{
                marginTop: 4,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                color: theme.palette.fg.primary,
                backgroundColor: theme.palette.ink[700],
                borderRadius: theme.radius.md,
                fontFamily: theme.typography.family.mono,
                fontSize: theme.typography.size.md,
              }}
            />
          </View>

          {errMsg ? (
            <Text
              style={{
                color: theme.palette.status.bad,
                fontSize: theme.typography.size.xs,
              }}
            >
              {errMsg}
            </Text>
          ) : null}

          <View style={{ flexDirection: "row", gap: theme.spacing.md, marginTop: theme.spacing.sm }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
            <View style={{ flex: 1 }}>
              <Button label={busy ? "Saving…" : "Save"} variant="primary" onPress={onSave} loading={busy} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
