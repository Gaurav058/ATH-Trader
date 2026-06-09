/**
 * Forgot password — sends a reset email via existing
 * /api/auth/password-reset/request endpoint.
 */
import * as React from "react";
import { View, Text, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { apiPost } from "@/lib/api-client";

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiPost("/api/auth/password-reset/request", { email: email.trim().toLowerCase() }, { skipAuth: true });
      setSent(true);
    } catch {
      // Always succeed UI-wise to avoid leaking which emails exist; show generic confirmation.
      setSent(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeScreen>
      <ScreenHeader title="Reset password" showBack onBack={() => router.back()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
          {sent ? (
            <View style={{ alignItems: "center", paddingVertical: theme.spacing["2xl"] }}>
              <Ionicons name="mail-outline" size={40} color={theme.palette.brand[500]} />
              <Text
                style={{
                  color: theme.palette.fg.primary,
                  fontSize: theme.typography.size.lg,
                  fontWeight: theme.typography.weight.bold,
                  marginTop: theme.spacing.md,
                }}
              >
                Check your inbox
              </Text>
              <Text
                style={{
                  color: theme.palette.fg.secondary,
                  fontSize: theme.typography.size.sm,
                  marginTop: theme.spacing.sm,
                  textAlign: "center",
                  maxWidth: 280,
                }}
              >
                If an account exists for that email, we sent a password reset link. It expires in 30 minutes.
              </Text>
              <View style={{ marginTop: theme.spacing.xl, width: "100%" }}>
                <Button label="Back to sign in" variant="primary" onPress={() => router.replace("/(auth)/login")} />
              </View>
            </View>
          ) : (
            <>
              <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm }}>
                Enter the email you used to sign up. We'll send a link to set a new password.
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: theme.palette.ink[700],
                  borderRadius: theme.radius.lg,
                  borderWidth: 1,
                  borderColor: theme.palette.line.soft,
                  paddingHorizontal: theme.spacing.md,
                  height: 56,
                  gap: theme.spacing.sm,
                }}
              >
                <Ionicons name="mail-outline" size={18} color={theme.palette.fg.dim} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.palette.fg.dim}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="send"
                  onSubmitEditing={onSubmit}
                  autoFocus
                  style={{
                    flex: 1,
                    color: theme.palette.fg.primary,
                    fontSize: theme.typography.size.md,
                  }}
                />
              </View>
              {error && (
                <Text
                  style={{ color: theme.palette.status.bad, fontSize: theme.typography.size.sm, textAlign: "center" }}
                >
                  {error}
                </Text>
              )}
              <Button
                label="Send reset link"
                variant="primary"
                onPress={onSubmit}
                loading={busy}
                disabled={!email.trim()}
              />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeScreen>
  );
}
