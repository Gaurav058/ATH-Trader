/**
 * About — app version, links to Terms / Privacy / Help.
 */
import * as React from "react";
import { View, Text, Linking, Pressable } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Row } from "@/components/ui/Row";
import { Logo } from "@/components/Logo";
import { useTheme } from "@/theme/ThemeProvider";

const TERMS_URL = "https://app.rahmahbox.com/terms";
const PRIVACY_URL = "https://app.rahmahbox.com/privacy";
const HELP_URL = "https://app.rahmahbox.com/help";
const SUPPORT_EMAIL = "support@aeronexsoftsolutions.com";

export default function AboutScreen() {
  const theme = useTheme();
  const version = (Constants.expoConfig?.version ?? "0.3.0") + " (preview)";

  return (
    <SafeScreen scroll>
      <ScreenHeader title="About" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md, alignItems: "center" }}>
        <Logo variant="tile" size={84} />
        <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size["2xl"], fontWeight: theme.typography.weight.bold, marginTop: theme.spacing.sm }}>
          AeroNex Trader
        </Text>
        <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm }}>
          Version {version}
        </Text>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, marginTop: theme.spacing.xs }}>
          Powered by Rahmah Box
        </Text>

        <Card padded={false} style={{ width: "100%", marginTop: theme.spacing.xl }}>
          <Row leadingIcon="document-text-outline" title="Terms of service" showChevron onPress={() => Linking.openURL(TERMS_URL)} />
          <Divider />
          <Row leadingIcon="shield-checkmark-outline" title="Privacy policy" showChevron onPress={() => Linking.openURL(PRIVACY_URL)} />
          <Divider />
          <Row leadingIcon="help-circle-outline" title="Help center" showChevron onPress={() => Linking.openURL(HELP_URL)} />
          <Divider />
          <Row leadingIcon="mail-outline" title="Contact support" subtitle={SUPPORT_EMAIL} showChevron onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
          <Divider />
          <Row leadingIcon="bug-outline" title="Debug API connectivity" subtitle="Test every backend endpoint" showChevron onPress={() => router.push("/(app)/debug-api" as never)} />
        </Card>

        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
            textAlign: "center",
            marginTop: theme.spacing.xl,
            lineHeight: theme.typography.size.xs * theme.typography.lineHeight.normal,
          }}
        >
          Trading carries risk. Past performance is not indicative of future results. AeroNex Trader is operated by Rahmah Box Solutions LLC under license.
        </Text>
      </View>
    </SafeScreen>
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
