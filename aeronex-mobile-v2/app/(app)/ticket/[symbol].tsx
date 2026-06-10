/**
 * Trade Ticket — modal/full-screen sheet.
 *
 * MT5-inspired layout:
 *   - Big symbol header
 *   - Side toggle: BUY / SELL (green/red)
 *   - Volume stepper (-, value, +) with min/max/step from symbol meta
 *   - Order type: Market / Limit / Stop
 *   - SL / TP fields (optional)
 *   - Big confirm button at bottom: "Sell 0.10 EURUSD @ 1.08742"
 */
import * as React from "react";
import { View, Text, TextInput, Pressable, Alert } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { PriceText } from "@/components/ui/PriceText";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_WATCHLIST } from "@/lib/mock-data";
import { usePlaceOrder } from "@/hooks/use-trades";
import { useAccount } from "@/hooks/use-account";
import { ApiError } from "@/lib/api-client";
import type { OrderSide, OrderType } from "@/lib/api-types";

const ORDER_TYPES: OrderType[] = ["MARKET", "LIMIT", "STOP"];

export default function TicketScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ symbol: string; side?: string }>();
  const sym = String(params.symbol);
  const row = MOCK_WATCHLIST.find((r) => r.symbol.symbol === sym);

  const initialSide: OrderSide = params.side === "SELL" ? "SELL" : "BUY";

  const [side, setSide] = React.useState<OrderSide>(initialSide);
  const [orderType, setOrderType] = React.useState<OrderType>("MARKET");
  const [volume, setVolume] = React.useState(row?.symbol.lotMin ?? 0.01);
  const [limitPrice, setLimitPrice] = React.useState("");
  const [sl, setSL] = React.useState("");
  const [tp, setTP] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const placeMut = usePlaceOrder();
  // The active LIVE/DEMO account. Backend's NewTrade Zod schema requires
  // `accountId` (Prisma Account.id), so we MUST wait for this to load
  // before enabling the submit button — otherwise the request lands at
  // /api/trades with no accountId and Zod rejects with "Required".
  const accountQ = useAccount();
  const accountId = accountQ.data?.id;

  if (!row) {
    return (
      <SafeScreen>
        <ScreenHeader title="Trade ticket" showBack />
        <View style={{ padding: theme.spacing.xl }}>
          <Text style={{ color: theme.palette.fg.secondary }}>Unknown symbol: {sym}</Text>
        </View>
      </SafeScreen>
    );
  }

  const { lotMin, lotMax, lotStep, digits } = row.symbol;
  const price = side === "BUY" ? row.quote.ask : row.quote.bid;
  const fillPrice = orderType === "MARKET" ? price : parseFloat(limitPrice) || price;

  const stepVolume = (dir: 1 | -1) => {
    const next = Math.round((volume + dir * lotStep) * 100) / 100;
    setVolume(Math.max(lotMin, Math.min(lotMax, next)));
    void Haptics.selectionAsync();
  };

  const onSubmit = () => {
    // Guard: account row hasn't loaded yet. Backend will return Zod
    // "Required" if accountId is null, so block submission with a
    // friendly inline error instead.
    if (!accountId) {
      Alert.alert(
        "Account not ready",
        "Your trading account is still loading. Please try again in a moment.",
      );
      return;
    }
    // Guard: LIMIT / STOP orders need an explicit price; MARKET uses backend
    // mid-quote. Avoids sending a malformed pending-order payload.
    if (orderType !== "MARKET") {
      const parsedLimit = parseFloat(limitPrice);
      if (!parsedLimit || parsedLimit <= 0) {
        Alert.alert("Price required", `Enter a positive ${orderType} price.`);
        return;
      }
    }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert(
      `${side === "BUY" ? "Buy" : "Sell"} ${sym}?`,
      `${volume.toFixed(2)} lots @ ${fillPrice.toFixed(digits)}\nOrder type: ${orderType}${sl ? `\nSL: ${sl}` : ""}${tp ? `\nTP: ${tp}` : ""}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Place order",
          onPress: async () => {
            setBusy(true);
            try {
              await placeMut.mutateAsync({
                accountId,
                symbol: sym,
                side,
                // The UI only exposes MARKET/LIMIT/STOP (ORDER_TYPES above);
                // STOP_LIMIT is in the OrderType union for symmetry with the
                // backend Trade model but never enters here. Cast narrows it
                // to the placeOrder mutation's accepted subset.
                type: orderType as "MARKET" | "LIMIT" | "STOP",
                volume,
                // Backend treats `price` as the limit/stop trigger price.
                // Sent only for non-MARKET orders. For MARKET it stays
                // undefined and the backend pulls the live mid-quote.
                price:
                  orderType !== "MARKET"
                    ? Number(parseFloat(limitPrice).toFixed(digits))
                    : undefined,
                sl: sl ? Number(sl) : undefined,
                tp: tp ? Number(tp) : undefined,
              });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              router.replace("/(app)/(tabs)/positions");
            } catch (e) {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              const msg =
                e instanceof ApiError
                  ? e.message || `Order rejected (${e.status})`
                  : e instanceof Error
                    ? e.message
                    : "Order failed";
              Alert.alert("Order rejected", msg);
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader
        title="Trade ticket"
        subtitle={`${sym} • ${row.symbol.description}`}
        showBack
      />

      <View style={{ padding: theme.spacing.lg }}>
        <Card padded>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: theme.spacing.md }}>
            <Text
              style={{
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.xl,
                fontWeight: theme.typography.weight.bold,
                fontFamily: theme.typography.family.monoBold,
              }}
            >
              {sym}
            </Text>
            <Pill
              label={`${row.changePct >= 0 ? "+" : ""}${row.changePct.toFixed(2)}%`}
              tone={row.changePct >= 0 ? "buy" : "sell"}
            />
          </View>

          <View style={{ flexDirection: "row", marginTop: theme.spacing.md, gap: theme.spacing.xl }}>
            <View>
              <Text style={statLabel(theme)}>Bid</Text>
              <PriceText value={row.quote.bid} digits={digits} variant="sell" size="lg" bold />
            </View>
            <View>
              <Text style={statLabel(theme)}>Ask</Text>
              <PriceText value={row.quote.ask} digits={digits} variant="buy" size="lg" bold />
            </View>
          </View>
        </Card>

        <View style={{ flexDirection: "row", gap: theme.spacing.md, marginTop: theme.spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Button
              label="SELL"
              variant="sell"
              size="lg"
              icon={<Ionicons name="arrow-down" size={16} color="#ffffff" />}
              onPress={() => setSide("SELL")}
              style={{ opacity: side === "SELL" ? 1 : 0.55 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="BUY"
              variant="buy"
              size="lg"
              icon={<Ionicons name="arrow-up" size={16} color="#ffffff" />}
              onPress={() => setSide("BUY")}
              style={{ opacity: side === "BUY" ? 1 : 0.55 }}
            />
          </View>
        </View>

        <Section label="Order type">
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            {ORDER_TYPES.map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setOrderType(t);
                }}
                style={{
                  flex: 1,
                  paddingVertical: theme.spacing.sm,
                  borderRadius: theme.radius.lg,
                  alignItems: "center",
                  backgroundColor:
                    orderType === t ? theme.palette.ink[600] : theme.palette.ink[800],
                  borderWidth: 1,
                  borderColor: orderType === t ? theme.palette.line.strong : theme.palette.line.soft,
                }}
              >
                <Text
                  style={{
                    color: orderType === t ? theme.palette.fg.primary : theme.palette.fg.secondary,
                    fontSize: theme.typography.size.sm,
                    fontWeight: theme.typography.weight.semibold,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
        </Section>

        <Section label={`Volume (lots) — min ${lotMin} • step ${lotStep} • max ${lotMax}`}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: theme.palette.ink[800],
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
              height: 52,
            }}
          >
            <Pressable
              onPress={() => stepVolume(-1)}
              style={{ width: 52, height: 52, alignItems: "center", justifyContent: "center" }}
              accessibilityLabel="Decrease volume"
            >
              <Ionicons name="remove" size={22} color={theme.palette.fg.primary} />
            </Pressable>
            <TextInput
              value={volume.toFixed(2)}
              onChangeText={(t) => {
                const cleaned = t.replace(/[^0-9.]/g, "");
                const n = parseFloat(cleaned);
                if (!Number.isFinite(n)) return;
                // Clamp on blur/submit; allow free entry during typing so the
                // user can type "0.15" without it snapping back.
                setVolume(n);
              }}
              onEndEditing={() => {
                // Final clamp to lotMin/lotMax/lotStep on blur.
                const clamped = Math.max(lotMin, Math.min(lotMax, volume));
                const snapped = Math.round(clamped / lotStep) * lotStep;
                setVolume(Math.round(snapped * 100) / 100);
              }}
              keyboardType="decimal-pad"
              returnKeyType="done"
              selectTextOnFocus
              accessibilityLabel="Lot size"
              style={{
                flex: 1,
                textAlign: "center",
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.xl,
                fontFamily: theme.typography.family.monoBold,
                fontVariant: ["tabular-nums"],
                paddingVertical: 0,
              }}
            />
            <Pressable
              onPress={() => stepVolume(1)}
              style={{ width: 52, height: 52, alignItems: "center", justifyContent: "center" }}
              accessibilityLabel="Increase volume"
            >
              <Ionicons name="add" size={22} color={theme.palette.fg.primary} />
            </Pressable>
          </View>
        </Section>

        {orderType !== "MARKET" && (
          <Section label="Trigger price">
            <TextInput
              value={limitPrice}
              onChangeText={setLimitPrice}
              keyboardType="decimal-pad"
              placeholder={price.toFixed(digits)}
              placeholderTextColor={theme.palette.fg.dim}
              style={inputStyle(theme)}
            />
          </Section>
        )}

        <View style={{ flexDirection: "row", gap: theme.spacing.md, marginTop: theme.spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Text style={statLabel(theme)}>Stop loss</Text>
            <TextInput
              value={sl}
              onChangeText={setSL}
              keyboardType="decimal-pad"
              placeholder="—"
              placeholderTextColor={theme.palette.fg.dim}
              style={inputStyle(theme)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={statLabel(theme)}>Take profit</Text>
            <TextInput
              value={tp}
              onChangeText={setTP}
              keyboardType="decimal-pad"
              placeholder="—"
              placeholderTextColor={theme.palette.fg.dim}
              style={inputStyle(theme)}
            />
          </View>
        </View>

        <View style={{ marginTop: theme.spacing["2xl"] }}>
          <Button
            label={`${side === "BUY" ? "Buy" : "Sell"} ${volume.toFixed(2)} ${sym} @ ${fillPrice.toFixed(digits)}`}
            variant={side === "BUY" ? "buy" : "sell"}
            size="lg"
            loading={busy}
            onPress={onSubmit}
          />
          <Text
            style={{
              color: theme.palette.fg.dim,
              fontSize: theme.typography.size.xs,
              textAlign: "center",
              marginTop: theme.spacing.sm,
            }}
          >
            Order will be sent at market price subject to broker execution.
          </Text>
        </View>
      </View>
    </SafeScreen>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ marginTop: theme.spacing.lg }}>
      <Text style={statLabel(theme)}>{label}</Text>
      <View style={{ marginTop: theme.spacing.xs }}>{children}</View>
    </View>
  );
}

function statLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
    marginBottom: 4,
  };
}

function inputStyle(theme: ReturnType<typeof useTheme>) {
  return {
    backgroundColor: theme.palette.ink[800],
    borderWidth: 1,
    borderColor: theme.palette.line.soft,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    color: theme.palette.fg.primary,
    fontSize: theme.typography.size.md,
    fontFamily: theme.typography.family.mono,
  };
}
