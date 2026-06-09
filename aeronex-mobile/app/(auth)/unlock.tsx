import * as React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useSession } from "@/lib/session";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export default function UnlockScreen() {
  const theme = useTheme();
  const session = useSession();
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    void onBiometric();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onBiometric = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await session.unlockWithBiometrics();
    setBusy(false);
    if (ok) router.replace("/(app)/(tabs)/trade");
  };

  const onPassword = async () => {
    await session.logout();
    router.replace("/(auth)/login");
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.ink[900], justifyContent: "center", alignItems: "center", paddingHorizontal: theme.spacing.xl }}>
      <Ionicons name="finger-print" size={96} color={theme.palette.brand[500]} />
      <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.xl, fontWeight: theme.typography.weight.semibold, marginTop: theme.spacing.xl }}>
        Unlock AeroNex
      </Text>
      <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm, marginTop: theme.spacing.sm, textAlign: "center" }}>
        Use Face ID, Touch ID, or your fingerprint to continue.
      </Text>

      <TouchableOpacity
        onPress={onBiometric}
        disabled={busy}
        style={{
          backgroundColor: theme.palette.brand[500],
          paddingVertical: theme.spacing.lg,
          paddingHorizontal: theme.spacing.xl,
          borderRadius: theme.radius.lg,
          marginTop: theme.spacing["3xl"],
          minWidth: 240,
          alignItems: "center",
          opacity: busy ? 0.6 : 1,
        }}
      >
        {busy ? <ActivityIndicator color={theme.palette.fg.inverse} /> : (
          <Text style={{ color: theme.palette.fg.inverse, fontWeight: theme.typography.weight.semibold }}>
            Authenticate
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={onPassword} style={{ marginTop: theme.spacing.xl }}>
        <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm }}>
          Use password instead
        </Text>
      </TouchableOpacity>
    </View>
  );
}
