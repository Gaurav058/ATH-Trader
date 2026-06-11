/**
 * Transactions ledger — Phase 5A.2 (GS priority).
 *
 * Mirrors the web `/transactions` page. Shows the authenticated client's
 * money movements: deposits, withdrawals, internal transfers, credit
 * adjustments, fees, and realised trade P/L bookings.
 *
 * Audit trail (AJJU): traders + support need to verify "where did my
 * deposit go?" without having to log into the web portal. Backend is
 * fully implemented (/api/transactions); this is purely UI wiring.
 *
 * Reachable from: Profile tab → Transactions row.
 */
import * as React from "react";
import { View, Text, FlatList, Pressable, RefreshControl } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/theme/ThemeProvider";
import { fmtMoney, fmtTimestamp } from "@/lib/format";
import { useTransactions, type TransactionKind, type TransactionRow } from "@/hooks/use-transactions";

const FILTERS = ["All", "Deposits", "Withdrawals", "Transfers", "Fees", "PnL"] as const;
type Filter = (typeof FILTERS)[number];

// Map UI filter → backend `kind` enum. "All" passes no kind filter.
function filterToKind(f: Filter): TransactionKind | undefined {
  switch (f) {
    case "Deposits": return "DEPOSIT";
    case "Withdrawals": return "WITHDRAWAL";
    case "Fees": return "FEE";
    case "PnL": return "TRADE_PNL";
    case "Transfers":
    case "All":
    default: return undefined;
  }
}

// Display labels per kind. Backend uses TRANSFER_IN / TRANSFER_OUT; we
// collapse them into a single "Transfer" badge for trader-facing copy
// and rely on amount sign for direction.
function kindLabel(k: TransactionKind): string {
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

function kindTone(k: TransactionKind): "good" | "bad" | "warn" | "muted" | "info" {
  switch (k) {
    case "DEPOSIT":
    case "TRANSFER_IN":
    case "CREDIT_ADJUSTMENT":
      return "good";
    case "WITHDRAWAL":
    case "TRANSFER_OUT":
    case "FEE":
      return "bad";
    case "TRADE_PNL":
      return "info";
  }
}

// "Transfers" filter is a special case — backend doesn't have a single
// TRANSFER kind, so we fetch all and filter client-side to BOTH directions.
function applyClientFilter(rows: TransactionRow[], f: Filter): TransactionRow[] {
  if (f === "Transfers") {
    return rows.filter((r) => r.kind === "TRANSFER_IN" || r.kind === "TRANSFER_OUT");
  }
  return rows;
}

export default function TransactionsScreen() {
  const theme = useTheme();
  const [filter, setFilter] = React.useState<Filter>("All");

  const txQ = useTransactions({ kind: filterToKind(filter), limit: 200 });
  const data = React.useMemo(() => applyClientFilter(txQ.data ?? [], filter), [txQ.data, filter]);

  const totalAmount = data.reduce((sum, r) => {
    const amt = typeof r.amount === "string" ? parseFloat(r.amount) : r.amount;
    // Withdrawals/transfers-out/fees are stored as negative or positive
    // depending on the seed — sign-aware sum is safer than absolute.
    return sum + (Number.isFinite(amt) ? amt : 0);
  }, 0);
  // Net-total currency: collapse to the first row's currency. If the user
  // has multi-currency accounts the sum is meaningless anyway and we'd
  // need per-currency buckets — defer to per-account scoping (Phase 5B).
  const netCurrency = data[0]?.currency ?? data[0]?.account?.currency ?? "USD";

  return (
    <SafeScreen>
      <ScreenHeader
        title="Transactions"
        subtitle={`${data.length} entr${data.length === 1 ? "y" : "ies"}`}
        showBack
      />

      {/* Filter chips */}
      <FlatList
        data={FILTERS as readonly Filter[]}
        keyExtractor={(f) => f}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.md,
        }}
        style={{ flexGrow: 0 }}
        renderItem={({ item }) => {
          const active = filter === item;
          return (
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setFilter(item);
              }}
              style={{
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.full,
                backgroundColor: active ? theme.palette.brand[500] : theme.palette.ink[700],
                borderWidth: 1,
                borderColor: active ? theme.palette.brand[500] : theme.palette.line.soft,
              }}
            >
              <Text
                style={{
                  color: active ? "#fff" : theme.palette.fg.secondary,
                  fontSize: theme.typography.size.sm,
                  fontWeight: active ? theme.typography.weight.semibold : theme.typography.weight.regular,
                }}
              >
                {item}
              </Text>
            </Pressable>
          );
        }}
      />

      {/* Summary card */}
      {data.length > 0 && (
        <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}>
          <Card padded>
            <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textTransform: "uppercase", letterSpacing: 0.5 }}>
              Net total
            </Text>
            <Text
              style={{
                color: totalAmount >= 0 ? theme.palette.status.good : theme.palette.status.bad,
                fontSize: theme.typography.size.xl,
                fontWeight: theme.typography.weight.bold,
                marginTop: 2,
              }}
            >
              {totalAmount >= 0 ? "+" : ""}{fmtMoney(totalAmount, netCurrency)}
            </Text>
          </Card>
        </View>
      )}

      {/* List */}
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.xl,
          gap: theme.spacing.sm,
        }}
        ListEmptyComponent={
          txQ.isLoading ? null : (
            <EmptyState
              title="No transactions"
              description={filter === "All" ? "Your ledger is empty." : `No ${filter.toLowerCase()} on record.`}
            />
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={txQ.isFetching && !txQ.isLoading}
            onRefresh={() => void txQ.refetch()}
            tintColor={theme.palette.fg.dim}
          />
        }
        renderItem={({ item }) => {
          const amt = typeof item.amount === "string" ? parseFloat(item.amount) : item.amount;
          const ccy = item.currency ?? item.account?.currency ?? "USD";
          const positive = amt >= 0;
          return (
            <Card padded>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
                    <Pill label={kindLabel(item.kind)} tone={kindTone(item.kind)} />
                    {item.status && item.status !== "COMPLETED" ? (
                      <Pill label={item.status} tone="warn" />
                    ) : null}
                  </View>
                  <Text
                    style={{
                      color: theme.palette.fg.dim,
                      fontSize: theme.typography.size.xs,
                      marginTop: 4,
                    }}
                    numberOfLines={1}
                  >
                    {fmtTimestamp(item.createdAt)}
                  </Text>
                  {item.reference ? (
                    <Text
                      style={{
                        color: theme.palette.fg.dim,
                        fontSize: theme.typography.size.xs,
                        fontFamily: theme.typography.family.mono,
                      }}
                      numberOfLines={1}
                    >
                      Ref: {item.reference}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text
                    style={{
                      color: positive ? theme.palette.status.good : theme.palette.status.bad,
                      fontSize: theme.typography.size.lg,
                      fontWeight: theme.typography.weight.semibold,
                    }}
                  >
                    {positive ? "+" : ""}{fmtMoney(Number.isFinite(amt) ? amt : 0, ccy)}
                  </Text>
                  <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs }}>
                    {ccy}
                  </Text>
                </View>
              </View>
            </Card>
          );
        }}
      />
    </SafeScreen>
  );
}
