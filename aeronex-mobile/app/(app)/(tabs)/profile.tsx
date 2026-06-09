import * as React from "react";
import { View, Text, TouchableOpacity, ScrollView, Switch, Alert } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useSession, useCurrentUser } from "@/lib/session";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

export default function ProfileScreen() {
  const theme = useTheme();
  const session = useSession();
  const user = useCurrentUser();
  const [bioEnabled, setBioEnabled] = React.useState(false);
  const [bioAvailable, setBioAvailable] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      setBioAvailable(await session.isBiometricAvailable());
      const v = await SecureStore.getItemAsync("aeronex.biometric.required");
      setBioEnabled(v === "1");
    })();
  }, [session]);

  const items = [
    { key: "kyc", icon: "shield-checkmark-outline", title: "KYC & Compliance", route: "/settings/kyc" },
    { key: "security", icon: "lock-closed-outline", title: "Security & 2FA", route: "/settings/security" },
    { key: "notifications", icon: "notifications-outline", title: "Notifications", route: "/settings/notifications" },
    { key: "preferences", icon: "options-outline", title: "Preferences", route: "/settings/preferences" },
    { key: "support", icon: "help-circle-outline", title: "Support", route: "/support" },
  ] as const;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.palette.ink[900] }}>
      <View style={{ padding: theme.spacing.lg }}>
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], textTransform: "uppercase", letterSpacing: 1 }}>
          Signed in as
        </Text>
        <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.semibold, marginTop: 2 }}>
          {user?.name ?? user?.email}
        </Text>
        <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm }}>{user?.email}</Text>
      </View>

      {bioAvailable && (
        <View style={{ flexDirection: "row", alignItems: "center", padding: theme.spacing.lg, backgroundColor: theme.palette.ink[800], borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.palette.line.soft, marginTop: theme.spacing.md }}>
          <Ionicons name="finger-print" size={22} color={theme.palette.brand[500]} />
          <View style={{ flex: 1, marginLeft: theme.spacing.md }}>
            <Text style={{ color: theme.palette.fg.primary, fontWeight: theme.typography.weight.semibold }}>Unlock with biometrics</Text>
            <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"] }}>
              Face ID / Touch ID / fingerprint
            </Text>
          </View>
          <Switch
            value={bioEnabled}
            onValueChange={async (v) => {
              await session.setBiometricRequired(v);
              setBioEnabled(v);
            }}
            trackColor={{ true: theme.palette.brand[500], false: theme.palette.ink[500] }}
          />
        </View>
      )}

      <View style={{ marginTop: theme.spacing.md }}>
        {items.map((i) => (
          <TouchableOpacity
            key={i.key}
            onPress={() => router.push(i.route as never)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              padding: theme.spacing.lg,
              backgroundColor: theme.palette.ink[800],
              borderBottomWidth: 1,
              borderBottomColor: theme.palette.line.soft,
            }}
          >
            <Ionicons name={i.icon as never} size={22} color={theme.palette.fg.secondary} />
            <Text style={{ flex: 1, color: theme.palette.fg.primary, marginLeft: theme.spacing.md }}>{i.title}</Text>
            <Ionicons name="chevron-forward" size={20} color={theme.palette.fg.dim} />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        onPress={() =>
          Alert.alert("Sign out?", "You'll need to enter your password again.", [
            { text: "Cancel", style: "cancel" },
            { text: "Sign out", style: "destructive", onPress: async () => { await session.logout(); } },
          ])
        }
        style={{
          margin: theme.spacing.xl,
          padding: theme.spacing.lg,
          backgroundColor: theme.palette.ink[800],
          borderColor: theme.palette.sell[500],
          borderWidth: 1,
          borderRadius: theme.radius.lg,
          alignItems: "center",
        }}
      >
        <Text style={{ color: theme.palette.sell[500], fontWeight: theme.typography.weight.semibold }}>Sign out</Text>
      </TouchableOpacity>

      <Text style={{ textAlign: "center", color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], marginBottom: theme.spacing["2xl"] }}>
        AeroNex Trader v0.1.0
      </Text>
    </ScrollView>
  );
}
