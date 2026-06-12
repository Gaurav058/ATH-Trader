/**
 * AccountStrip — compact account header that lives at the top of Trade /
 * Positions / Wallet tabs. Shows current account code + key stats.
 *
 * Tapping it surfaces an account picker (deferred to Phase 3 sub-page).
 */
import * as React from "react";
import { View, Text, Pressable, Image } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme, useTenantBrandingInfo } from "@/theme/ThemeProvider";
import { Pill } from "@/components/ui/Pill";
import { fmtMoney } from "@/lib/format";
import type { Account } from "@/lib/api-types";

type Props = {
  account: Pick<Account, "code" | "type" | "baseCurrency" | "balance" | "equity" | "openPnL" | "marginLevel">;
  onPress?: () => void;
  freshness?: "fresh" | "stale" | "down";
};

export function AccountStrip({ account, onPress, freshness = "fresh" }: Props) {
  const theme = useTheme();
  const branding = useTenantBrandingInfo();
  const pnlColor =
    account.openPnL > 0
      ? theme.palette.buy[500]
      : account.openPnL < 0
        ? theme.palette.sell[500]
        : theme.palette.fg.secondary;

  const hasTenantHeader = !!branding?.logoUrl || !!branding?.name;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: theme.palette.ink[800],
        borderBottomWidth: 1,
        borderBottomColor: theme.palette.line.soft,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {/* Tenant brand caption — Phase 5E. Slim row above the account
          code so the user sees which broker they're trading with on
          every Trade / Positions / Wallet screen. Login is unaffected:
          the login screen doesn't render this component. */}
      {hasTenantHeader ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.xs,
            marginBottom: theme.spacing.xs,
          }}
        >
          {branding?.logoUrl ? (
            <Image
              source={{ uri: branding.logoUrl }}
              style={{ width: 14, height: 14, borderRadius: 3 }}
              accessibilityLabel="Tenant logo"
              resizeMode="contain"
            />
          ) : null}
          {branding?.name ? (
            <Text
              style={{
                color: theme.palette.fg.dim,
                fontSize: theme.typography.size["2xs"],
                fontWeight: theme.typography.weight.semibold,
                letterSpacing: 0.6,
              }}
              numberOfLines={1}
            >
              {branding.name}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: theme.spacing.xs }}>
        <Text
          style={{
            color: theme.palette.fg.secondary,
            fontSize: theme.typography.size["2xs"],
            fontWeight: theme.typography.weight.semibold,
            letterSpacing: 1,
            textTransform: "uppercase",
            marginRight: theme.spacing.sm,
          }}
        >
          {account.type} • {account.code}
        </Text>
        <Pill
          label={freshness === "fresh" ? "Live" : freshness === "stale" ? "Lagging" : "Down"}
          tone={freshness === "fresh" ? "good" : freshness === "stale" ? "warn" : "bad"}
          size="sm"
          dot
        />
        {onPress && (
          <Ionicons
            name="chevron-down"
            size={14}
            color={theme.palette.fg.dim}
            style={{ marginLeft: "auto" }}
          />
        )}
      </View>

      <View style={{ flexDirection: "row", alignItems: "baseline", gap: theme.spacing.sm }}>
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size["2xl"],
            fontWeight: theme.typography.weight.bold,
            fontFamily: theme.typography.family.monoBold,
            fontVariant: ["tabular-nums"],
          }}
        >
          {fmtMoney(account.equity, account.baseCurrency)}
        </Text>
        <Text
          style={{
            color: pnlColor,
            fontFamily: theme.typography.family.mono,
            fontVariant: ["tabular-nums"],
            fontSize: theme.typography.size.sm,
            fontWeight: theme.typography.weight.semibold,
          }}
        >
          {account.openPnL >= 0 ? "+" : ""}
          {fmtMoney(account.openPnL, account.baseCurrency)}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginTop: theme.spacing.sm,
        }}
      >
        <StatItem label="Balance" value={fmtMoney(account.balance, account.baseCurrency)} />
        <StatItem
          label="Margin level"
          value={account.marginLevel == null ? "—" : `${account.marginLevel.toFixed(0)}%`}
        />
      </View>
    </Pressable>
  );
}

function StatItem({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View>
      <Text
        style={{
          color: theme.palette.fg.dim,
          fontSize: theme.typography.size["2xs"],
          letterSpacing: 0.5,
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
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
