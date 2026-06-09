/**
 * Internal transfer screen — move funds between user's own accounts.
 *
 * Multi-account UI is stubbed (single LIVE account today). When multi-account
 * lands (Section F.2), replace the to/from pickers with real account list.
 */
import * as React from "react";
import { View, Text, TextInput, Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useTheme } from "@/theme/ThemeProvider";

export default function TransferScreen() {
  const theme = useTheme();
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = () => {
    const value = Number(amount);
    if (!value || value <= 0) return Alert.alert("Amount required");
    Alert.alert("Confirm transfer", `Move $${value.toFixed(2)} between accounts?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Confirm",
        onPress: async () => {
          setBusy(true);
          await new Promise((r) => setTimeout(r, 500));
          setBusy(false);
          setAmount("");
          setNote("");
          Alert.alert("Done", "Transfer complete.");
        },
      },
    ]);
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Internal transfer" showBack />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <Card padded>
          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], letterSpacing: 0.5, textTransform: "uppercase" }}>
            From
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, marginTop: 4 }}>
            <Pill label="LIVE" tone="brand" />
            <Text style={{ color: theme.palette.fg.primary, fontFamily: theme.typography.family.monoBold }}>
              ACC-W7WGYB
            </Text>
            <Text style={{ color: theme.palette.fg.secondary, marginLeft: "auto", fontFamily: theme.typography.family.mono }}>
              $8,997.34
            </Text>
          </View>
          <View style={{ alignItems: "center", paddingVertical: theme.spacing.md }}>
            <Ionicons name="arrow-down" size={20} color={theme.palette.fg.dim} />
          </View>
          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size["2xs"], letterSpacing: 0.5, textTransform: "uppercase" }}>
            To
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, marginTop: 4 }}>
            <Pill label="DEMO" tone="muted" />
            <Text style={{ color: theme.palette.fg.primary, fontFamily: theme.typography.family.monoBold }}>
              ACC-DEMO-12345
            </Text>
            <Text style={{ color: theme.palette.fg.secondary, marginLeft: "auto", fontFamily: theme.typography.family.mono }}>
              $0.00
            </Text>
          </View>
        </Card>

        <View>
          <Text style={fieldLabel(theme)}>Amount (USD)</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={theme.palette.fg.dim}
            style={inputStyle(theme, true)}
          />
        </View>
        <View>
          <Text style={fieldLabel(theme)}>Note (optional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. moving funds for hedging"
            placeholderTextColor={theme.palette.fg.dim}
            style={inputStyle(theme, false)}
          />
        </View>
        <Button label="Confirm transfer" variant="primary" size="lg" onPress={submit} loading={busy} />
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textAlign: "center" }}>
          Transfers between own accounts are instant and have no fees.
        </Text>
      </View>
    </SafeScreen>
  );
}

function fieldLabel(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
    marginBottom: 4,
  };
}

function inputStyle(theme: ReturnType<typeof useTheme>, big: boolean) {
  return {
    backgroundColor: theme.palette.ink[700],
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.palette.line.soft,
    padding: theme.spacing.md,
    color: theme.palette.fg.primary,
    fontSize: big ? theme.typography.size.xl : theme.typography.size.md,
    fontFamily: big ? theme.typography.family.monoBold : theme.typography.family.sans,
    minHeight: 52,
  };
}
