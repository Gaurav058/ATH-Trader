import * as React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";

export default function WalletScreen() {
  const theme = useTheme();
  const actions = [
    { key: "deposit", title: "Deposit", icon: "arrow-down-circle-outline", color: theme.palette.buy[500], route: "/wallet/deposit" },
    { key: "withdraw", title: "Withdraw", icon: "arrow-up-circle-outline", color: theme.palette.sell[500], route: "/wallet/withdraw" },
    { key: "transfer", title: "Transfer", icon: "swap-horizontal-outline", color: theme.palette.brand[400], route: "/wallet/transfer" },
    { key: "history", title: "Transactions", icon: "receipt-outline", color: theme.palette.fg.secondary, route: "/wallet/transactions" },
  ] as const;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      <View style={{ padding: theme.spacing.lg }}>
        <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold }}>
          Wallet
        </Text>
      </View>
      <View style={{ paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md }}>
        {actions.map((a) => (
          <TouchableOpacity
            key={a.key}
            onPress={() => router.push(a.route as never)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              padding: theme.spacing.lg,
              backgroundColor: theme.palette.ink[800],
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
            }}
          >
            <Ionicons name={a.icon as never} size={28} color={a.color} />
            <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: theme.typography.weight.semibold, marginLeft: theme.spacing.md, flex: 1 }}>
              {a.title}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.palette.fg.dim} />
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}
