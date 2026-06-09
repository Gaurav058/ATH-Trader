/**
 * Change password — calls existing /api/auth/password-change.
 */
import * as React from "react";
import { View, Text, TextInput, Alert } from "react-native";
import { router } from "expo-router";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";
import { apiPost } from "@/lib/api-client";

export default function ChangePasswordScreen() {
  const theme = useTheme();
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const onSubmit = async () => {
    if (next.length < 12) return Alert.alert("Password too short", "Use at least 12 characters.");
    if (next !== confirm) return Alert.alert("Passwords don't match");
    setBusy(true);
    try {
      await apiPost("/api/auth/password-change", { currentPassword: current, newPassword: next });
      Alert.alert("Password updated", "Use the new password next time you sign in.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert("Failed", (e as Error)?.message ?? "Try again");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Change password" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <Field label="Current password" value={current} onChange={setCurrent} secure />
        <Field label="New password" value={next} onChange={setNext} secure />
        <Field label="Confirm new password" value={confirm} onChange={setConfirm} secure />
        <Button label="Update password" variant="primary" size="lg" onPress={onSubmit} loading={busy} />
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textAlign: "center" }}>
          Minimum 12 characters. Mix letters, digits, and symbols.
        </Text>
      </View>
    </SafeScreen>
  );
}

function Field({ label, value, onChange, secure }: { label: string; value: string; onChange: (s: string) => void; secure?: boolean }) {
  const theme = useTheme();
  return (
    <View>
      <Text
        style={{
          color: theme.palette.fg.dim,
          fontSize: theme.typography.size["2xs"],
          fontWeight: theme.typography.weight.semibold,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          marginBottom: 4,
        }}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          backgroundColor: theme.palette.ink[700],
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.palette.line.soft,
          padding: theme.spacing.md,
          color: theme.palette.fg.primary,
          fontSize: theme.typography.size.md,
          minHeight: 52,
        }}
      />
    </View>
  );
}
