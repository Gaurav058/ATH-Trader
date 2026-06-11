/**
 * Trade tab — Market Watch.
 *
 * Reference: MT5 mobile Market Watch tab.
 *
 * Layout:
 *   AccountStrip (sticky top)
 *   Search input + filter chips
 *   Symbol rows:
 *      [Symbol/Description]  [BID (sell button)]  [ASK (buy button)]  [%change]
 *
 * Tap a row -> chart screen.
 * Tap BID column -> SELL ticket.
 * Tap ASK column -> BUY ticket.
 */
import * as React from "react";
import { View, Text, FlatList, TextInput, Pressable } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { AccountStrip } from "@/components/AccountStrip";
import { StatusBar } from "@/components/StatusBar";
import { PriceText } from "@/components/ui/PriceText";
import { ErrorView } from "@/components/ui/ErrorView";
import { Skeleton } from "@/components/ui/Skeleton";
import { Pill } from "@/components/ui/Pill";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_ACCOUNT, MOCK_WATCHLIST } from "@/lib/mock-data";
import { useAccount } from "@/hooks/use-account";
import { useQuotes } from "@/hooks/use-quotes";
import { quoteStream } from "@/lib/quotes";
import { useQueryClient } from "@tanstack/react-query";

const CATEGORIES = ["All", "FX", "Metals", "Crypto", "Indices", "Energy"] as const;
type Category = (typeof CATEGORIES)[number];

export default function TradeScreen() {
  const theme = useTheme();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<Category>("All");

  const accountQ = useAccount();
  const account = accountQ.data ?? MOCK_ACCOUNT;
  const queryClient = useQueryClient();

  // Build watchlist from MOCK symbol metadata (lotMin/digits/etc.) overlaid
  // with live /api/quotes responses. When backend has SymbolMaster.list, we
  // swap MOCK_WATCHLIST for /api/symbols/watchlist.
  const symbols = MOCK_WATCHLIST.map((r) => r.symbol.symbol);
  const quotesQ = useQuotes(symbols);

  // Hook up the SSE stream so prices tick live between REST polls.
  React.useEffect(() => {
    quoteStream.attachQueryClient(queryClient);
    const unsubs = symbols.map((s) => quoteStream.subscribe(s));
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, symbols.join(",")]);

  // Merge REST snapshot + cache entries written by SSE dispatcher.
  const quoteMap = React.useMemo(() => {
    const m = new Map<string, { bid: number; ask: number; changePct?: number; source: "live" | "rest" | null; provenance?: "live" | "simulated" }>();
    for (const q of quotesQ.data ?? []) {
      m.set(q.symbol, { bid: q.bid, ask: q.ask, changePct: q.changePct, source: "rest", provenance: q.provenance });
    }
    // Read SSE-written cache entries on top.
    //
    // We read from `["quote-stream", s]` (the dedicated SSE key, written by
    // `quoteStream.dispatch` in src/lib/quotes.ts) — NOT `["quote", s]`,
    // which is owned by the `useQuote(symbol)` hook on the ticket screen
    // and stores a `Quote[]` because /api/quotes returns an array. Sharing
    // that key caused merged values to read `arr.bid === undefined` and
    // blank out any symbol the user had opened a ticket for (the visible
    // "EURUSD/GBPUSD/XAUUSD show —" symptom).
    //
    // Defence-in-depth: also guard against any future writer leaving a
    // shape with non-finite bid/ask in this key.
    for (const s of symbols) {
      const live = queryClient.getQueryData<{ bid: number; ask: number; changePct?: number; provenance?: "live" | "simulated" }>(["quote-stream", s]);
      if (live && Number.isFinite(live.bid) && Number.isFinite(live.ask)) {
        m.set(s, { ...live, source: "live", provenance: live.provenance });
      }
    }
    return m;
  }, [quotesQ.data, queryClient, symbols.join(",")]);

  const liveCount = Array.from(quoteMap.values()).filter((q) => q.source === "live" && q.provenance !== "simulated").length;
  const restCount = Array.from(quoteMap.values()).filter((q) => q.source === "rest" && q.provenance !== "simulated").length;
  const simulatedCount = Array.from(quoteMap.values()).filter((q) => q.provenance === "simulated").length;

  const liveWatchlist = MOCK_WATCHLIST.map((row) => {
    const live = quoteMap.get(row.symbol.symbol);
    if (!live) return row;
    return {
      ...row,
      quote: { ...row.quote, bid: live.bid, ask: live.ask },
      changePct: live.changePct ?? row.changePct,
    };
  });

  const filtered = liveWatchlist.filter((row) => {
    if (
      query &&
      !row.symbol.symbol.toLowerCase().includes(query.toLowerCase()) &&
      !row.symbol.description.toLowerCase().includes(query.toLowerCase())
    ) {
      return false;
    }
    if (category === "All") return true;
    const map: Record<Category, string[]> = {
      All: [],
      FX: ["FX"],
      Metals: ["METAL"],
      Crypto: ["CRYPTO"],
      Indices: ["INDEX"],
      Energy: ["ENERGY"],
    };
    return map[category].includes(row.symbol.category);
  });

  return (
    <SafeScreen>
      {/* Phase 5C — global operational status bar (AJJU priority): account
          code, leverage, margin%, ping latency, feed health. */}
      <StatusBar />
      <AccountStrip
        account={account}
        freshness={quotesQ.isError ? "down" : quotesQ.isFetching ? "stale" : "fresh"}
      />

      {/* Feed status banner — gives a clear single-line answer to "is data live?" */}
      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.xs + 2,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          backgroundColor: theme.palette.ink[800],
          borderBottomWidth: 1,
          borderBottomColor: theme.palette.line.soft,
        }}
      >
        {quotesQ.isLoading ? (
          <Pill label="Connecting" tone="warn" dot />
        ) : quotesQ.isError ? (
          <Pill label="Feed offline" tone="bad" dot />
        ) : liveCount > 0 ? (
          <Pill label={`Live ${liveCount}/${symbols.length}`} tone="good" dot />
        ) : restCount > 0 ? (
          <Pill label={`Polled ${restCount}/${symbols.length}`} tone="info" dot />
        ) : simulatedCount > 0 ? (
          <Pill label={`Simulated ${simulatedCount}/${symbols.length}`} tone="warn" dot />
        ) : (
          <Pill label="No data — showing reference" tone="muted" dot />
        )}
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs }}>
          {quotesQ.dataUpdatedAt
            ? `updated ${Math.max(0, Math.floor((Date.now() - quotesQ.dataUpdatedAt) / 1000))}s ago`
            : "—"}
        </Text>
      </View>

      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.sm,
          backgroundColor: theme.palette.ink[900],
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: theme.palette.ink[700],
            borderRadius: theme.radius.lg,
            paddingHorizontal: theme.spacing.md,
            height: 38,
            gap: theme.spacing.sm,
          }}
        >
          <Ionicons name="search" size={16} color={theme.palette.fg.dim} />
          <TextInput
            placeholder="Search symbol or name"
            placeholderTextColor={theme.palette.fg.dim}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{
              flex: 1,
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.sm,
            }}
          />
          {query.length > 0 && (
            <Pressable hitSlop={10} onPress={() => setQuery("")}>
              <Ionicons name="close-circle" size={16} color={theme.palette.fg.dim} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={CATEGORIES as readonly Category[]}
        keyExtractor={(c) => c}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.sm,
          paddingBottom: theme.spacing.sm,
        }}
        style={{ flexGrow: 0, backgroundColor: theme.palette.ink[900] }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setCategory(item);
            }}
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.xs + 2,
              borderRadius: theme.radius.full,
              backgroundColor:
                category === item ? theme.palette.brand[500] : theme.palette.ink[700],
            }}
          >
            <Text
              style={{
                color: category === item ? "#ffffff" : theme.palette.fg.secondary,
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
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.sm,
          backgroundColor: theme.palette.ink[800],
          borderTopWidth: 1,
          borderTopColor: theme.palette.line.soft,
          borderBottomWidth: 1,
          borderBottomColor: theme.palette.line.soft,
        }}
      >
        <Text style={[colHeader(theme), { flex: 1, textAlign: "left" }]}>Symbol</Text>
        <Text style={[colHeader(theme), { width: 92, textAlign: "right" }]}>Bid (sell)</Text>
        <Text style={[colHeader(theme), { width: 92, textAlign: "right" }]}>Ask (buy)</Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.symbol.symbol}
        ItemSeparatorComponent={() => (
          <View
            style={{
              height: 1,
              backgroundColor: theme.palette.line.soft,
              marginLeft: theme.spacing.lg,
            }}
          />
        )}
        renderItem={({ item }) => (
          <SymbolRow
            symbol={item.symbol.symbol}
            description={item.symbol.description}
            bid={item.quote.bid}
            ask={item.quote.ask}
            digits={item.symbol.digits}
            changePct={item.changePct}
            onPressChart={() =>
              router.push({ pathname: "/(app)/chart/[symbol]", params: { symbol: item.symbol.symbol } })
            }
            onPressBuy={() =>
              router.push({
                pathname: "/(app)/ticket/[symbol]",
                params: { symbol: item.symbol.symbol, side: "BUY" },
              })
            }
            onPressSell={() =>
              router.push({
                pathname: "/(app)/ticket/[symbol]",
                params: { symbol: item.symbol.symbol, side: "SELL" },
              })
            }
          />
        )}
      />
    </SafeScreen>
  );
}

function SymbolRow({
  symbol,
  description,
  bid,
  ask,
  digits,
  changePct,
  onPressChart,
  onPressBuy,
  onPressSell,
}: {
  symbol: string;
  description: string;
  bid: number;
  ask: number;
  digits: number;
  changePct: number;
  onPressChart: () => void;
  onPressBuy: () => void;
  onPressSell: () => void;
}) {
  const theme = useTheme();
  const changeColor =
    changePct > 0
      ? theme.palette.buy[500]
      : changePct < 0
        ? theme.palette.sell[500]
        : theme.palette.fg.dim;

  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable
        onPress={onPressChart}
        style={({ pressed }) => ({
          flex: 1,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.md,
              fontWeight: theme.typography.weight.semibold,
              fontFamily: theme.typography.family.monoBold,
              letterSpacing: 0.4,
            }}
          >
            {symbol}
          </Text>
          <Text
            style={{
              color: changeColor,
              fontSize: theme.typography.size.xs,
              fontFamily: theme.typography.family.mono,
              fontVariant: ["tabular-nums"],
            }}
          >
            {changePct >= 0 ? "+" : ""}
            {changePct.toFixed(2)}%
          </Text>
        </View>
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
            marginTop: 2,
          }}
          numberOfLines={1}
        >
          {description}
        </Text>
      </Pressable>

      <Pressable
        onPress={onPressSell}
        accessibilityLabel={`Sell ${symbol} at ${bid}`}
        style={({ pressed }) => ({
          width: 92,
          paddingVertical: theme.spacing.md,
          paddingRight: theme.spacing.sm,
          alignItems: "flex-end",
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <PriceText value={bid} digits={digits} variant="sell" size="md" bold />
      </Pressable>

      <Pressable
        onPress={onPressBuy}
        accessibilityLabel={`Buy ${symbol} at ${ask}`}
        style={({ pressed }) => ({
          width: 92,
          paddingVertical: theme.spacing.md,
          paddingRight: theme.spacing.lg,
          alignItems: "flex-end",
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <PriceText value={ask} digits={digits} variant="buy" size="md" bold />
      </Pressable>
    </View>
  );
}

function colHeader(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
  };
}
