/**
 * Profile tab — account header + settings rows.
 *
 * Reference: KuCoin Profile, Capital.com Account.
 */
import * as React from "react";
import { View, Text, Alert, Switch } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Row } from "@/components/ui/Row";
import { useTheme, useThemeMode } from "@/theme/ThemeProvider";
import { MOCK_ACCOUNT, MOCK_KYC_STATUS } from "@/lib/mock-data";
import { useMyKyc } from "@/hooks/use-kyc";
import type { KycStatus } from "@/lib/api-types";

export default function ProfileScreen() {
  const theme = useTheme();
  const { mode: themeMode, toggleMode } = useThemeMode();
  const session = useSession();
  const [biometricEnabled, setBiometricEnabled] = React.useState(false);
  // Phase 5C: live KYC tier from /api/me/kyc. Falls back to MOCK_KYC_STATUS
  // (NONE) only while the query is loading or if the user has no Client
  // record linked yet (404 → undefined).
  const kycQ = useMyKyc();
  const kycStatus: KycStatus = kycQ.data?.tier ?? MOCK_KYC_STATUS;

  const userEmail = session.state.kind === "authenticated" ? session.state.user.email : "you@example.com";
  const userName =
    session.state.kind === "authenticated"
      ? session.state.user.name
      : userEmail.split("@")[0];

  const initials = (userName ?? "U")
    .split(" ")
    .map((p: string) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const onLogout = () => {
    Alert.alert("Sign out?", "You'll need to enter your password to sign in again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => {
          void session.logout?.();
        },
      },
    ]);
  };

  const onBiometricToggle = async (next: boolean) => {
    setBiometricEnabled(next);
    try {
      await session.setBiometricRequired?.(next);
    } catch {
      setBiometricEnabled(!next);
    }
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Profile" />

      <View style={{ padding: theme.spacing.lg }}>
        <Card padded>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: theme.palette.brand[500],
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#ffffff", fontSize: theme.typography.size.lg, fontWeight: "700" }}>
                {initials}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: theme.palette.fg.primary,
                  fontSize: theme.typography.size.md,
                  fontWeight: theme.typography.weight.semibold,
                }}
                numberOfLines={1}
              >
                {userName}
              </Text>
              <Text
                style={{
                  color: theme.palette.fg.secondary,
                  fontSize: theme.typography.size.sm,
                  marginTop: 2,
                }}
                numberOfLines={1}
              >
                {userEmail}
              </Text>
              <View style={{ flexDirection: "row", marginTop: theme.spacing.xs, gap: theme.spacing.xs }}>
                <Pill label={MOCK_ACCOUNT.code} tone="muted" />
                <Pill label={MOCK_ACCOUNT.type} tone="brand" />
              </View>
            </View>
          </View>
        </Card>

        <SectionHeader>Verification</SectionHeader>
        <Card padded={false}>
          <Row
            leadingIcon="shield-checkmark-outline"
            title="KYC verification"
            subtitle={kycSubtitle(kycStatus)}
            trailing={<Pill label={kycStatus} tone={kycTone(kycStatus)} />}
            showChevron
            onPress={() => router.push("/(app)/settings/kyc" as never)}
          />
        </Card>

        <SectionHeader>Security</SectionHeader>
        <Card padded={false}>
          <Row
            leadingIcon="finger-print-outline"
            title="Biometric unlock"
            subtitle="Use Face ID or Touch ID to unlock the app after 5 min in the background"
            trailing={
              <Switch
                value={biometricEnabled}
                onValueChange={onBiometricToggle}
                trackColor={{ true: theme.palette.brand[500], false: theme.palette.ink[600] }}
              />
            }
          />
          <Divider />
          <Row leadingIcon="key-outline" title="Change password" showChevron onPress={() => router.push("/(app)/settings/change-password" as never)} />
          <Divider />
          <Row leadingIcon="lock-closed-outline" title="Two-factor authentication" subtitle="Disabled" showChevron onPress={() => router.push("/(app)/settings/two-factor" as never)} />
          <Divider />
          <Row leadingIcon="phone-portrait-outline" title="Active devices" subtitle="This device" showChevron onPress={() => router.push("/(app)/settings/devices" as never)} />
        </Card>

        <SectionHeader>Account</SectionHeader>
        <Card padded={false}>
          <Row
            leadingIcon="receipt-outline"
            title="Transactions"
            subtitle="Deposits, withdrawals, transfers, fees"
            showChevron
            onPress={() => router.push("/(app)/transactions" as never)}
          />
          <Divider />
          <Row
            leadingIcon="list-outline"
            title="Pending orders"
            subtitle="Limit and stop orders awaiting fill"
            showChevron
            onPress={() => router.push("/(app)/orders" as never)}
          />
          <Divider />
          <Row
            leadingIcon="notifications-outline"
            title="Notices"
            subtitle="Broker announcements and platform updates"
            showChevron
            onPress={() => router.push("/(app)/notices" as never)}
          />
        </Card>

        <SectionHeader>Preferences</SectionHeader>
        <Card padded={false}>
          <Row leadingIcon="notifications-outline" title="Notifications" subtitle="Order fills, price alerts, news" showChevron onPress={() => router.push("/(app)/settings/notifications" as never)} />
          <Divider />
          <Row leadingIcon="newspaper-outline" title="News & announcements" showChevron onPress={() => router.push("/(app)/news" as never)} />
          <Divider />
          {/* Phase 5B — functional theme toggle (audit P0). Reads + writes
              SecureStore via useThemeMode(); the whole tree re-renders with
              the new palette as soon as the switch flips. */}
          <Row
            leadingIcon={themeMode === "dark" ? "moon-outline" : "sunny-outline"}
            title="Appearance"
            subtitle={themeMode === "dark" ? "Dark" : "Light"}
            trailing={
              <Switch
                value={themeMode === "light"}
                onValueChange={toggleMode}
                trackColor={{ true: theme.palette.brand[500], false: theme.palette.ink[600] }}
                accessibilityLabel={`Switch to ${themeMode === "dark" ? "light" : "dark"} mode`}
              />
            }
          />
        </Card>

        <SectionHeader>Support</SectionHeader>
        <Card padded={false}>
          <Row leadingIcon="information-circle-outline" title="About AeroNex Trader" subtitle="v0.3.0 (preview)" showChevron onPress={() => router.push("/(app)/about" as never)} />
        </Card>

        <View style={{ height: theme.spacing.lg }} />
        <Card padded={false}>
          <Row leadingIcon="log-out-outline" title="Sign out" destructive onPress={onLogout} />
        </Card>

        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
            textAlign: "center",
            marginTop: theme.spacing.xl,
          }}
        >
          AeroNex Trader — Rahmah Box
        </Text>
      </View>
    </SafeScreen>
  );
}

function SectionHeader({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text
      style={{
        color: theme.palette.fg.dim,
        fontSize: theme.typography.size["2xs"],
        fontWeight: theme.typography.weight.semibold,
        letterSpacing: 0.6,
        textTransform: "uppercase",
        marginTop: theme.spacing.xl,
        marginBottom: theme.spacing.sm,
        marginLeft: theme.spacing.sm,
      }}
    >
      {children}
    </Text>
  );
}

function Divider() {
  const theme = useTheme();
  return (
    <View
      style={{
        height: 1,
        backgroundColor: theme.palette.line.soft,
        marginLeft: theme.spacing.lg + 32 + theme.spacing.md,
      }}
    />
  );
}

function kycSubtitle(status: KycStatus): string {
  switch (status) {
    case "NONE":
      return "Tap to begin verification";
    case "PENDING":
      return "Documents under review";
    case "BASIC":
      return "Basic verification complete — upgrade for higher limits";
    case "FULL":
      return "Full verification complete";
    case "REJECTED":
      return "Verification rejected — tap for details";
  }
}

function kycTone(status: KycStatus): "good" | "warn" | "bad" | "muted" {
  switch (status) {
    case "NONE":
    case "PENDING":
      return "warn";
    case "BASIC":
    case "FULL":
      return "good";
    case "REJECTED":
      return "bad";
  }
}
