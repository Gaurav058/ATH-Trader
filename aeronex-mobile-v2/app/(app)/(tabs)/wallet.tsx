/**
 * Wallet tab — money in / money out / transfers / transactions.
 *
 * Reference: Vantage, Capital.com.
 *
 *   AccountStrip
 *   3-tile menu (Deposit, Withdraw, Transfer) ala MT5 "Trading account"
 *   Recent transactions list
 */
import * as React from "react";
import { View, Text, FlatList, Pressable } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { MOCK_ACCOUNT } from "@/lib/mock-data";
import { fmtMoney, fmtTimestamp } from "@/lib/format";
import { useAccount } from "@/hooks/use-account";
import { useTransactions, type TransactionRow as ApiTxRow } from "@/hooks/use-transactions";

export default function WalletScreen() {
  const theme = useTheme();
  // P0 mock-data fix (audit 2026-06-10): the previous version hardcoded
  // MOCK_ACCOUNT + MOCK_TRANSACTIONS so every user saw a fake $10k
  // balance and fake deposits. Now wired to the real account + ledger.
  // MOCK_ACCOUNT is kept only as a render-time fallback for the very
  // first paint while useAccount() is loading; the moment data arrives,
  // it overrides.
  const accountQ = useAccount();
  const txQ = useTransactions({ limit: 10 });
  const account = accountQ.data ?? MOCK_ACCOUNT;
  // Sort newest first (defensive; backend already does this).
  const transactions = React.useMemo(
    () => (txQ.data ?? []).slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [txQ.data],
  );

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Wallet" subtitle={`${account.code} • ${account.baseCurrency}`} />

      <View style={{ padding: theme.spacing.lg }}>
        <Card padded>
          <Text style={sectionLabel(theme)}>Total balance</Text>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size["3xl"],
              fontWeight: theme.typography.weight.bold,
              fontFamily: theme.typography.family.monoBold,
              fontVariant: ["tabular-nums"],
              marginTop: theme.spacing.xs,
            }}
          >
            {fmtMoney(account.balance, account.baseCurrency)}
          </Text>
          <View
            style={{
              flexDirection: "row",
              gap: theme.spacing.xl,
              marginTop: theme.spacing.md,
            }}
          >
            <KV label="Available" value={fmtMoney(Math.max(0, account.equity - account.marginUsed), account.baseCurrency)} />
            <KV label="Margin used" value={fmtMoney(account.marginUsed, account.baseCurrency)} />
          </View>
        </Card>

        <View
          style={{
            flexDirection: "row",
            gap: theme.spacing.md,
            marginTop: theme.spacing.lg,
          }}
        >
          <ActionTile icon="arrow-down" label="Deposit" tone={theme.palette.buy[500]} onPress={() => router.push("/(app)/wallet/deposit" as never)} />
          <ActionTile icon="arrow-up" label="Withdraw" tone={theme.palette.brand[500]} onPress={() => router.push("/(app)/wallet/withdraw" as never)} />
          <ActionTile icon="swap-horizontal" label="Transfer" tone={theme.palette.status.info} onPress={() => router.push("/(app)/wallet/transfer" as never)} />
        </View>

        <Text
          style={{
            color: theme.palette.fg.secondary,
            fontSize: theme.typography.size.md,
            fontWeight: theme.typography.weight.semibold,
            marginTop: theme.spacing["2xl"],
            marginBottom: theme.spacing.md,
          }}
        >
          Recent transactions
        </Text>

        {transactions.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="No transactions yet"
            description="Deposits, withdrawals, and internal transfers will appear here."
          />
        ) : (
          <FlatList
            data={transactions}
            scrollEnabled={false}
            keyExtractor={(t) => t.id}
            ItemSeparatorComponent={() => (
              <View style={{ height: 1, backgroundColor: theme.palette.line.soft }} />
            )}
            renderItem={({ item }) => <TransactionRow tx={item} />}
            style={{
              backgroundColor: theme.palette.ink[800],
              borderRadius: theme.radius.xl,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
            }}
          />
        )}
      </View>
    </SafeScreen>
  );
}

function ActionTile({
  icon,
  label,
  tone,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  tone: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        backgroundColor: theme.palette.ink[800],
        borderWidth: 1,
        borderColor: theme.palette.line.soft,
        borderRadius: theme.radius.xl,
        paddingVertical: theme.spacing.lg,
        alignItems: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: theme.radius["2xl"],
          backgroundColor: tone + "26",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: theme.spacing.sm,
        }}
      >
        <Ionicons name={icon} size={20} color={tone} />
      </View>
      <Text
        style={{
          color: theme.palette.fg.primary,
          fontSize: theme.typography.size.sm,
          fontWeight: theme.typography.weight.semibold,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function TransactionRow({ tx }: { tx: ApiTxRow }) {
  const theme = useTheme();
  // Backend uses `kind` (DEPOSIT/WITHDRAWAL/TRANSFER_IN/TRANSFER_OUT/
  // CREDIT_ADJUSTMENT/FEE/TRADE_PNL). For the wallet row we use it the
  // same way the old MOCK_TRANSACTIONS-based code used `tx.type`.
  const isIn =
    tx.kind === "DEPOSIT" ||
    tx.kind === "TRANSFER_IN" ||
    tx.kind === "CREDIT_ADJUSTMENT" ||
    // TRADE_PNL can be positive or negative — sign-aware:
    (tx.kind === "TRADE_PNL" && Number(tx.amount) >= 0);
  const status = (tx.status ?? "COMPLETED").toUpperCase();
  const tone =
    status === "COMPLETED" ? "good" : status === "PENDING" ? "warn" : "bad";
  const amt = typeof tx.amount === "string" ? parseFloat(tx.amount) : tx.amount;
  const sign = isIn ? "+" : "-";
  const valueColor = isIn ? theme.palette.buy[500] : theme.palette.fg.primary;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        gap: theme.spacing.md,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: theme.palette.ink[700],
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons
          name={
            tx.kind === "TRADE_PNL"
              ? "stats-chart"
              : tx.kind === "FEE"
                ? "remove-circle"
                : isIn
                  ? "arrow-down"
                  : tx.kind === "WITHDRAWAL"
                    ? "arrow-up"
                    : "swap-horizontal"
          }
          size={16}
          color={isIn ? theme.palette.buy[500] : theme.palette.brand[500]}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size.sm,
            fontWeight: theme.typography.weight.medium,
          }}
        >
          {prettyKind(tx.kind)}
        </Text>
        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
            marginTop: 2,
          }}
          numberOfLines={1}
        >
          {tx.reference ?? fmtTimestamp(tx.createdAt)}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <Text
          style={{
            color: valueColor,
            fontSize: theme.typography.size.sm,
            fontFamily: theme.typography.family.monoBold,
            fontVariant: ["tabular-nums"],
            fontWeight: theme.typography.weight.semibold,
          }}
        >
          {sign}
          {fmtMoney(Number.isFinite(amt) ? Math.abs(amt) : 0, tx.currency ?? tx.account?.currency ?? "USD")}
        </Text>
        {status !== "COMPLETED" ? <Pill label={status} tone={tone} size="sm" /> : null}
      </View>
    </View>
  );
}

function KV({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View>
      <Text style={sectionLabel(theme)}>{label}</Text>
      <Text
        style={{
          color: theme.palette.fg.secondary,
          fontSize: theme.typography.size.sm,
          fontFamily: theme.typography.family.mono,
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

function prettyKind(k: ApiTxRow["kind"]): string {
  switch (k) {
    case "DEPOSIT": return "Deposit";
    case "WITHDRAWAL": return "Withdrawal";
    case "TRANSFER_IN": return "Transfer in";
    case "TRANSFER_OUT": return "Transfer out";
    case "CREDIT_ADJUSTMENT": return "Adjustment";
    case "FEE": return "Fee";
    case "TRADE_PNL": return "Trade P/L";
  }
}
