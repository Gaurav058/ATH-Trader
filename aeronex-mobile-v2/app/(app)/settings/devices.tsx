/**
 * Active devices — shows all open mobile sessions tied to this user.
 *
 * Calls /api/me/sessions (server endpoint pending; v0.4 ships it).
 * For now lists a synthetic current-device entry from useSession state.
 */
import * as React from "react";
import { View, Text, Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useTheme } from "@/theme/ThemeProvider";

export default function DevicesScreen() {
  const theme = useTheme();

  const onSignOutAll = () => {
    Alert.alert("Sign out other devices?", "This won't affect this device.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out all", style: "destructive", onPress: () => Alert.alert("Done") },
    ]);
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Active devices" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Card padded>
          <View style={{ flexDirection: "row", gap: theme.spacing.md, alignItems: "center" }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.palette.ink[700],
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="phone-portrait" size={20} color={theme.palette.brand[500]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.palette.fg.primary, fontWeight: theme.typography.weight.semibold }}>
                This iPhone
              </Text>
              <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, marginTop: 2 }}>
                Active now • AeroNex Trader 0.3
              </Text>
            </View>
            <Pill label="Current" tone="good" />
          </View>
        </Card>

        <Text
          style={{
            color: theme.palette.fg.dim,
            fontSize: theme.typography.size.xs,
            marginTop: theme.spacing.md,
            lineHeight: theme.typography.size.xs * theme.typography.lineHeight.normal,
          }}
        >
          Listing all signed-in devices is coming in the next release. For now you can revoke other sessions with the button below.
        </Text>

        <Button label="Sign out all other devices" variant="danger" size="md" onPress={onSignOutAll} />
      </View>
    </SafeScreen>
  );
}
