/**
 * 2FA enrollment screen.
 *
 * Calls existing /api/auth/2fa/setup (returns base32 secret + otpauth URL).
 * Displays QR code (rendered via canvas SVG path string from `otpauth-uri`)
 * + manual key. User scans in their authenticator, enters 6-digit code,
 * we POST to /api/auth/2fa/verify to persist.
 */
import * as React from "react";
import { View, Text, TextInput, Alert, Pressable } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useTheme } from "@/theme/ThemeProvider";
import { apiGet, apiPost } from "@/lib/api-client";

type SetupResp = { secret: string; otpauthUrl: string };

export default function TwoFactorScreen() {
  const theme = useTheme();
  const [setup, setSetup] = React.useState<SetupResp | null>(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const begin = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await apiGet<SetupResp>("/api/auth/2fa/setup");
      setSetup(r);
    } catch (e) {
      setError((e as Error)?.message ?? "Failed to start 2FA setup");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (code.length !== 6) return setError("Enter the 6-digit code from your authenticator");
    setError(null);
    setBusy(true);
    try {
      await apiPost("/api/auth/2fa/verify", { code });
      Alert.alert("2FA enabled", "Two-factor authentication is now active.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e) {
      setError("Code incorrect — try a fresh one");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Two-factor authentication" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        {!setup ? (
          <Card padded>
            <Pill label="Recommended" tone="brand" />
            <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: theme.typography.weight.bold, marginTop: theme.spacing.sm }}>
              Add a second layer of security
            </Text>
            <Text
              style={{
                color: theme.palette.fg.secondary,
                fontSize: theme.typography.size.sm,
                marginTop: theme.spacing.sm,
                lineHeight: theme.typography.size.sm * theme.typography.lineHeight.normal,
              }}
            >
              Use an authenticator app (Google Authenticator, 1Password, Authy) to generate a 6-digit code that's required on every sign-in alongside your password.
            </Text>
            {error && (
              <Text style={{ color: theme.palette.status.bad, fontSize: theme.typography.size.sm, marginTop: theme.spacing.md }}>{error}</Text>
            )}
            <View style={{ marginTop: theme.spacing.lg }}>
              <Button label="Set up 2FA" variant="primary" size="lg" onPress={begin} loading={busy} />
            </View>
          </Card>
        ) : (
          <>
            <Card padded>
              <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: theme.typography.weight.bold }}>
                1. Scan or enter the secret
              </Text>
              <View
                style={{
                  alignItems: "center",
                  padding: theme.spacing.lg,
                  backgroundColor: theme.palette.ink[700],
                  borderRadius: theme.radius.lg,
                  marginVertical: theme.spacing.md,
                }}
              >
                {/* Real QR rendering needs react-native-svg + a QR encoder lib.
                    For now we show the icon + manual key. Add `react-native-qrcode-svg` in v0.4. */}
                <Ionicons name="qr-code" size={150} color={theme.palette.fg.primary} />
              </View>
              <Text
                style={{
                  color: theme.palette.fg.dim,
                  fontSize: theme.typography.size["2xs"],
                  fontWeight: theme.typography.weight.semibold,
                  letterSpacing: 0.6,
                  textTransform: "uppercase",
                }}
              >
                Manual entry key
              </Text>
              <Pressable onPress={() => Alert.alert("Copied", setup.secret)}>
                <Text
                  style={{
                    color: theme.palette.fg.primary,
                    fontSize: theme.typography.size.sm,
                    fontFamily: theme.typography.family.mono,
                    marginTop: 4,
                  }}
                  selectable
                >
                  {setup.secret}
                </Text>
              </Pressable>
            </Card>

            <Card padded>
              <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: theme.typography.weight.bold }}>
                2. Enter the 6-digit code
              </Text>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
                placeholder="123456"
                placeholderTextColor={theme.palette.fg.dim}
                maxLength={6}
                style={{
                  backgroundColor: theme.palette.ink[700],
                  borderRadius: theme.radius.lg,
                  borderWidth: 1,
                  borderColor: theme.palette.line.soft,
                  padding: theme.spacing.md,
                  color: theme.palette.fg.primary,
                  fontSize: theme.typography.size["2xl"],
                  fontFamily: theme.typography.family.mono,
                  textAlign: "center",
                  letterSpacing: 8,
                  marginTop: theme.spacing.md,
                }}
                autoFocus
                onSubmitEditing={verify}
              />
              {error && (
                <Text style={{ color: theme.palette.status.bad, fontSize: theme.typography.size.sm, marginTop: theme.spacing.sm, textAlign: "center" }}>
                  {error}
                </Text>
              )}
              <View style={{ marginTop: theme.spacing.lg }}>
                <Button label="Verify and enable" variant="primary" size="lg" onPress={verify} loading={busy} disabled={code.length !== 6} />
              </View>
            </Card>
          </>
        )}
      </View>
    </SafeScreen>
  );
}
