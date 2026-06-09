/**
 * Trade screen — primary destination.
 *
 * Layout (matches MT5 + KuCoin):
 *   - Top: Account metrics bar (Balance, Equity, Margin Level)
 *   - Middle: Market Watch list (5 default symbols with live bid/ask)
 *   - Bottom: Quick action — tap a symbol to open chart, long-press to
 *     open trade ticket directly
 *
 * In v0.1 we keep this as a list+CTA pattern; v0.2 adds the inline mini
 * chart sparkline next to each row.
 */
import * as React from "react";
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useCurrentUser } from "@/lib/session";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import { quoteStream } from "@/lib/quotes";
import { fmtPrice, fmtMoney } from "@/lib/format";
import type { Quote, Account } from "@/lib/api-types";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";

const DEFAULT_WATCHLIST = ["EURUSD", "GBPUSD", "XAUUSD", "USOIL", "BTCUSD"];

export default function TradeScreen() {
  const theme = useTheme();
  const user = useCurrentUser();
  const watchlist = DEFAULT_WATCHLIST;

  // Subscribe quote stream once for the entire watchlist.
  React.useEffect(() => {
    const unsubs = watchlist.map((s) => quoteStream.subscribe(s));
    return () => unsubs.forEach((u) => u());
  }, [watchlist]);

  const accountsQ = useQuery({
    queryKey: ["accounts"],
    queryFn: () => apiGet<Account[]>("/api/accounts"),
    enabled: !!user,
  });
  const primaryAccount = accountsQ.data?.[0];

  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      {/* Top bar with account metrics */}
      <View style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing["2xl"], paddingBottom: theme.spacing.md }}>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase", letterSpacing: 1 }}>
          Account
        </Text>
        <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold, marginTop: 2 }}>
          {primaryAccount ? `${primaryAccount.code} • ${primaryAccount.baseCurrency}` : "Loading…"}
        </Text>
        {primaryAccount && (
          <View style={{ flexDirection: "row", marginTop: theme.spacing.md }}>
            <MetricCol label="Balance" value={fmtMoney(primaryAccount.balance, primaryAccount.baseCurrency)} theme={theme} />
            <MetricCol label="Equity" value={fmtMoney(primaryAccount.equity, primaryAccount.baseCurrency)} theme={theme} />
            <MetricCol
              label="Open P&L"
              value={fmtMoney(primaryAccount.openPnL, primaryAccount.baseCurrency, { sign: true })}
              theme={theme}
              valueColor={primaryAccount.openPnL >= 0 ? theme.palette.buy[500] : theme.palette.sell[500]}
            />
            <MetricCol label="Margin Lvl" value={primaryAccount.marginLevel != null ? `${primaryAccount.marginLevel.toFixed(0)}%` : "—"} theme={theme} />
          </View>
        )}
      </View>

      {/* Market Watch list */}
      <View style={{ flex: 1, marginTop: theme.spacing.md, backgroundColor: theme.palette.ink[800], borderTopWidth: 1, borderTopColor: theme.palette.line.soft }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: theme.spacing.lg }}>
          <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: theme.typography.weight.semibold }}>
            Market Watch
          </Text>
          <TouchableOpacity onPress={() => { /* TODO: open symbol search */ }}>
            <Text style={{ color: theme.palette.brand[400], fontSize: theme.typography.size.sm }}>+ Add</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          data={watchlist}
          keyExtractor={(s) => s}
          contentContainerStyle={{ paddingBottom: theme.spacing["2xl"] }}
          renderItem={({ item }) => <SymbolRow symbol={item} />}
          refreshControl={
            <RefreshControl
              refreshing={accountsQ.isRefetching}
              onRefresh={() => accountsQ.refetch()}
              tintColor={theme.palette.brand[500]}
            />
          }
        />
      </View>
    </View>
  );
}

function MetricCol({
  label,
  value,
  theme,
  valueColor,
}: {
  label: string;
  value: string;
  theme: ReturnType<typeof useTheme>;
  valueColor?: string;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase", letterSpacing: 1 }}>
        {label}
      </Text>
      <Text style={{ color: valueColor ?? theme.palette.fg.primary, fontSize: theme.typography.size.sm, fontFamily: theme.typography.family.mono, marginTop: 2 }}>
        {value}
      </Text>
    </View>
  );
}

function SymbolRow({ symbol }: { symbol: string }) {
  const theme = useTheme();
  const q = useQuote(symbol);
  return (
    <TouchableOpacity
      onPress={() => router.push(`/chart/${symbol}`)}
      onLongPress={async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        router.push(`/ticket/${symbol}`);
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
      }}
    >
      <View style={{ flex: 1.4 }}>
        <Text style={{ color: theme.palette.fg.primary, fontWeight: theme.typography.weight.semibold, fontSize: theme.typography.size.base }}>
          {symbol}
        </Text>
      </View>
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={{ color: theme.palette.sell[500], fontFamily: theme.typography.family.mono, fontSize: theme.typography.size.base }}>
          {fmtPrice(q?.bid, 5)}
        </Text>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"] }}>BID</Text>
      </View>
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={{ color: theme.palette.buy[500], fontFamily: theme.typography.family.mono, fontSize: theme.typography.size.base }}>
          {fmtPrice(q?.ask, 5)}
        </Text>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"] }}>ASK</Text>
      </View>
    </TouchableOpacity>
  );
}

function useQuote(symbol: string): Quote | null {
  // Quotes are pushed into React Query cache by the SSE manager.
  const { useQueryClient } = require("@tanstack/react-query") as typeof import("@tanstack/react-query");
  const qc = useQueryClient();
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    const sub = quoteStream.addListener((q) => {
      if (q.symbol === symbol) setTick((t) => t + 1);
    });
    return sub;
  }, [symbol]);
  return (qc.getQueryData(["quote", symbol]) as Quote | undefined) ?? null;
}
