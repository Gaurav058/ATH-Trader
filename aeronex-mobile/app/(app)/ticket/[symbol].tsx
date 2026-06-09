/**
 * Trade Ticket — modal bottom sheet.
 *
 * MT5-inspired: explicit lot stepper, big BUY/SELL buttons, bracket fields
 * (SL, TP) collapsible.
 *
 * Submit flow:
 *   1. Build order body matching aeronex-api /api/trades Zod schema
 *      ({ accountId, symbol, side, volume, openPrice, sl?, tp? })
 *   2. Haptic on submit attempt
 *   3. Optimistic UI: button shows "Placing…" with spinner
 *   4. On success: success haptic, dismiss sheet, refetch positions
 *   5. On error: decode the backend error code (GATE_KYC_REQUIRED,
 *      STALE_QUOTE, LEVERAGE_CAP_EXCEEDED, etc.) into friendly copy
 */
import * as React from "react";
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, Alert } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@/theme/ThemeProvider";
import { quoteStream } from "@/lib/quotes";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { fmtPrice, fmtLot } from "@/lib/format";
import type { Quote, Account } from "@/lib/api-types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";

export default function TradeTicketScreen() {
  const theme = useTheme();
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const qc = useQueryClient();
  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [volume, setVolume] = React.useState("0.01");
  const [sl, setSl] = React.useState("");
  const [tp, setTp] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const accountsQ = useQuery({
    queryKey: ["accounts"],
    queryFn: () => apiGet<Account[]>("/api/accounts"),
  });
  const accountId = accountsQ.data?.[0]?.id;

  React.useEffect(() => {
    if (symbol) return quoteStream.subscribe(symbol);
  }, [symbol]);

  const [, force] = React.useState(0);
  React.useEffect(() => {
    return quoteStream.addListener((q) => { if (q.symbol === symbol) force((t) => t + 1); });
  }, [symbol]);
  const quote = (qc.getQueryData(["quote", symbol]) as Quote | undefined) ?? null;

  const submit = async () => {
    setError(null);
    if (!accountId) { setError("No trading account available"); return; }
    const vol = parseFloat(volume);
    if (!Number.isFinite(vol) || vol <= 0) { setError("Invalid volume"); return; }
    const marketPrice = side === "BUY" ? quote?.ask : quote?.bid;
    if (marketPrice == null) { setError("Quote unavailable — try again in a moment"); return; }

    const body: Record<string, unknown> = {
      accountId, symbol, side, volume: vol, openPrice: marketPrice,
    };
    if (sl) body.sl = parseFloat(sl);
    if (tp) body.tp = parseFloat(tp);

    setBusy(true);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      await apiPost("/api/trades", body);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await qc.invalidateQueries({ queryKey: ["positions"] });
      Alert.alert("Order placed", `${side} ${fmtLot(vol)} ${symbol}`);
      router.back();
    } catch (e) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(decodeOrderError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      <View style={{ paddingTop: 50, paddingHorizontal: theme.spacing.lg, flexDirection: "row", alignItems: "center" }}>
        <TouchableOpacity onPress={() => router.back()} style={{ padding: theme.spacing.sm }}>
          <Ionicons name="close" size={26} color={theme.palette.fg.primary} />
        </TouchableOpacity>
        <Text style={{ flex: 1, color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold, marginLeft: theme.spacing.sm }}>
          New Order · {symbol}
        </Text>
      </View>

      {/* Buy/Sell big buttons */}
      <View style={{ flexDirection: "row", padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <TouchableOpacity
          onPress={() => setSide("SELL")}
          style={{
            flex: 1,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.lg,
            borderWidth: 2,
            borderColor: side === "SELL" ? theme.palette.sell[500] : theme.palette.line.soft,
            backgroundColor: side === "SELL" ? `${theme.palette.sell[500]}22` : theme.palette.ink[800],
            alignItems: "center",
          }}
        >
          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase" }}>Sell · Bid</Text>
          <Text style={{ color: theme.palette.sell[500], fontFamily: theme.typography.family.monoBold, fontSize: theme.typography.size.xl, marginTop: theme.spacing.sm }}>
            {fmtPrice(quote?.bid, 5)}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setSide("BUY")}
          style={{
            flex: 1,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.lg,
            borderWidth: 2,
            borderColor: side === "BUY" ? theme.palette.buy[500] : theme.palette.line.soft,
            backgroundColor: side === "BUY" ? `${theme.palette.buy[500]}22` : theme.palette.ink[800],
            alignItems: "center",
          }}
        >
          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase" }}>Buy · Ask</Text>
          <Text style={{ color: theme.palette.buy[500], fontFamily: theme.typography.family.monoBold, fontSize: theme.typography.size.xl, marginTop: theme.spacing.sm }}>
            {fmtPrice(quote?.ask, 5)}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Volume stepper */}
      <View style={{ padding: theme.spacing.lg }}>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase", marginBottom: theme.spacing.sm }}>
          Volume (lots)
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
          <Stepper onPress={() => setVolume((v) => fmtLot(Math.max(0.01, parseFloat(v) - 0.01)))} icon="remove" theme={theme} />
          <TextInput
            value={volume}
            onChangeText={(v) => setVolume(v.replace(/[^\d.]/g, ""))}
            keyboardType="decimal-pad"
            style={{
              flex: 1, textAlign: "center", color: theme.palette.fg.primary,
              fontSize: theme.typography.size["2xl"], fontFamily: theme.typography.family.monoBold,
              backgroundColor: theme.palette.ink[800], borderRadius: theme.radius.md, padding: theme.spacing.md,
            }}
          />
          <Stepper onPress={() => setVolume((v) => fmtLot(parseFloat(v) + 0.01))} icon="add" theme={theme} />
        </View>
      </View>

      {/* SL / TP */}
      <View style={{ flexDirection: "row", paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md }}>
        <BracketField label="Stop Loss" value={sl} onChangeText={setSl} theme={theme} />
        <BracketField label="Take Profit" value={tp} onChangeText={setTp} theme={theme} />
      </View>

      {error && (
        <Text style={{ color: theme.palette.status.bad, padding: theme.spacing.lg, textAlign: "center" }}>
          {error}
        </Text>
      )}

      {/* Submit */}
      <View style={{ padding: theme.spacing.lg }}>
        <TouchableOpacity
          disabled={busy || !accountId}
          onPress={submit}
          style={{
            backgroundColor: side === "BUY" ? theme.palette.buy[500] : theme.palette.sell[500],
            padding: theme.spacing.lg,
            borderRadius: theme.radius.lg,
            alignItems: "center",
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator color={theme.palette.fg.inverse} />
          ) : (
            <Text style={{ color: theme.palette.fg.inverse, fontWeight: theme.typography.weight.bold, fontSize: theme.typography.size.md }}>
              {side} {volume} {symbol}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Stepper({ onPress, icon, theme }: { onPress: () => void; icon: "add" | "remove"; theme: ReturnType<typeof useTheme> }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.palette.ink[700], alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name={icon} size={20} color={theme.palette.fg.primary} />
    </TouchableOpacity>
  );
}

function BracketField({ label, value, onChangeText, theme }: { label: string; value: string; onChangeText: (v: string) => void; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase" }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChangeText(v.replace(/[^\d.]/g, ""))}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={theme.palette.fg.dim}
        style={{
          color: theme.palette.fg.primary,
          backgroundColor: theme.palette.ink[800],
          borderRadius: theme.radius.md,
          padding: theme.spacing.md,
          fontFamily: theme.typography.family.mono,
          marginTop: theme.spacing.xs,
        }}
      />
    </View>
  );
}

/**
 * Maps backend error codes to user-friendly copy.
 * MUST stay in sync with aeronex-client-terminal/src/components/workspace/trade-ticket.tsx
 * decodeOrderError() switch.
 */
function decodeOrderError(e: unknown): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : "Order failed";
  switch (e.code) {
    case "GATE_KYC_REQUIRED":   return "Approve KYC first to place trades.";
    case "GATE_AGREEMENT_REQUIRED": return "Accept the trader agreement before trading.";
    case "GATE_SYMBOL_DISABLED": return "This symbol is not tradable right now.";
    case "GATE_SYMBOL_UNKNOWN": return "This symbol is not in the catalog.";
    case "GATE_SYMBOL_LOT_BOUNDS": return "Volume is outside the symbol's allowed range.";
    case "GATE_GROUP_MAX_VOLUME": return "Volume exceeds your account group's cap.";
    case "LEVERAGE_CAP_EXCEEDED": return "Insufficient free margin. Reduce volume.";
    case "STALE_QUOTE":          return "Quote is stale — refresh and retry.";
    case "QUOTE_UNAVAILABLE":    return "No live quote — try again in a moment.";
    case "RATE_LIMITED":         return "Placing orders too quickly. Pause briefly.";
    default:                      return e.message || `Order failed (${e.status})`;
  }
}
