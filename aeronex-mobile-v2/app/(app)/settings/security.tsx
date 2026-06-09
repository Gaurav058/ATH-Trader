/**
 * Security settings landing — pivots to change-password, 2FA setup, devices.
 */
import * as React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Row } from "@/components/ui/Row";
import { useTheme } from "@/theme/ThemeProvider";

export default function SecurityScreen() {
  const theme = useTheme();
  return (
    <SafeScreen scroll>
      <ScreenHeader title="Security" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Card padded={false}>
          <Row leadingIcon="key-outline" title="Change password" showChevron onPress={() => router.push("/(app)/settings/change-password" as never)} />
          <Row leadingIcon="lock-closed-outline" title="Two-factor authentication" subtitle="Disabled" showChevron onPress={() => router.push("/(app)/settings/two-factor" as never)} />
        </Card>
      </View>
    </SafeScreen>
  );
}
