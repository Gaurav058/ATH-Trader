/**
 * Unlock screen — biometric re-auth after backgrounding > 5 min.
 *
 * - Auto-prompt Face ID / Touch ID on mount.
 * - "Use password instead" button falls back to login.
 */
import * as React from "react";
import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { useSession } from "@/lib/session";

export default function UnlockScreen() {
  const theme = useTheme();
  const session = useSession();
  const [busy, setBusy] = React.useState(false);
  const [tried, setTried] = React.useState(false);

  const tryUnlock = React.useCallback(async () => {
    setBusy(true);
    try {
      const ok = await session.unlockWithBiometrics();
      if (ok) router.replace("/(app)/(tabs)/trade");
    } finally {
      setBusy(false);
      setTried(true);
    }
  }, [session]);

  React.useEffect(() => {
    void tryUnlock();
  }, [tryUnlock]);

  const onUsePassword = async () => {
    await session.logout();
    router.replace("/(auth)/login");
  };

  return (
    <SafeScreen>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: theme.spacing.xl,
          gap: theme.spacing.lg,
        }}
      >
        <View
          style={{
            width: 100,
            height: 100,
            borderRadius: 50,
            backgroundColor: theme.palette.ink[700],
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: theme.palette.line.soft,
          }}
        >
          <Ionicons name="finger-print" size={48} color={theme.palette.brand[500]} />
        </View>

        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size.xl,
            fontWeight: theme.typography.weight.bold,
            textAlign: "center",
          }}
        >
          Unlock AeroNex
        </Text>
        <Text
          style={{
            color: theme.palette.fg.secondary,
            fontSize: theme.typography.size.sm,
            textAlign: "center",
            maxWidth: 280,
            lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
          }}
        >
          Authenticate with Face ID or Touch ID to continue.
        </Text>

        <View style={{ width: "100%", gap: theme.spacing.md, marginTop: theme.spacing.lg }}>
          <Button
            label={tried ? "Try Face ID again" : "Authenticating…"}
            variant="primary"
            size="lg"
            onPress={tryUnlock}
            loading={busy}
          />
          <Pressable onPress={onUsePassword} style={{ paddingVertical: theme.spacing.sm }} hitSlop={10}>
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                textAlign: "center",
              }}
            >
              Use password instead
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeScreen>
  );
}
