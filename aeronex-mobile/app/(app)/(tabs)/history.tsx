import * as React from "react";
import { View, Text, FlatList } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";

type ClosedTrade = {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  openPrice: number;
  closePrice: number;
  pnl: number;
  closedAt: string;
};

export default function HistoryScreen() {
  const theme = useTheme();
  const q = useQuery({
    queryKey: ["trades", "closed"],
    queryFn: () => apiGet<ClosedTrade[]>("/api/trades?status=CLOSED&limit=100"),
  });
  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      <View style={{ padding: theme.spacing.lg }}>
        <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold }}>
          History
        </Text>
      </View>
      <FlatList
        data={q.data ?? []}
        keyExtractor={(t) => t.id}
        ListEmptyComponent={
          <View style={{ padding: theme.spacing["2xl"], alignItems: "center" }}>
            <Text style={{ color: theme.palette.fg.dim }}>No closed trades yet</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ padding: theme.spacing.lg, borderBottomWidth: 1, borderBottomColor: theme.palette.line.soft, backgroundColor: theme.palette.ink[800] }}>
            <Text style={{ color: theme.palette.fg.primary, fontWeight: theme.typography.weight.semibold }}>{item.symbol}</Text>
            <Text style={{ color: item.pnl >= 0 ? theme.palette.buy[500] : theme.palette.sell[500], fontFamily: theme.typography.family.mono, marginTop: 2 }}>
              {item.pnl >= 0 ? "+" : ""}{item.pnl.toFixed(2)}
            </Text>
          </View>
        )}
      />
    </View>
  );
}
