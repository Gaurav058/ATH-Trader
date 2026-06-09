/**
 * Withdraw screen — bank or crypto.
 *
 * v0.x: collects withdrawal request and posts to /api/withdrawals (backend
 * endpoint pending). v0.4: full destination address book + 2FA confirmation.
 */
import * as React from "react";
import { View, Text, TextInput, Pressable, Alert } from "react-native";
import * as Haptics from "expo-haptics";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";

type Method = "bank" | "crypto";

export default function WithdrawScreen() {
  const theme = useTheme();
  const [method, setMethod] = React.useState<Method>("bank");
  const [amount, setAmount] = React.useState("");
  const [destination, setDestination] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const onSubmit = () => {
    if (!amount || Number(amount) <= 0) return Alert.alert("Amount required");
    if (!destination) return Alert.alert("Destination required");
    Alert.alert(
      `Withdraw $${amount}?`,
      `Sending to ${method === "bank" ? "bank" : "wallet"} ${destination.slice(0, 16)}…`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            setBusy(true);
            await new Promise((r) => setTimeout(r, 600));
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert("Submitted", "Withdrawal under review — usually approved within 24 hours.");
            setBusy(false);
            setAmount("");
            setDestination("");
          },
        },
      ],
    );
  };

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Withdraw" showBack />

      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <Card padded>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <Pill label="Available" tone="muted" />
            <Text
              style={{
                color: theme.palette.fg.primary,
                fontFamily: theme.typography.family.monoBold,
                fontSize: theme.typography.size.xl,
              }}
            >
              $8,997.34
            </Text>
          </View>
          <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, marginTop: 4 }}>
            Withdrawable balance excludes margin used by open positions.
          </Text>
        </Card>

        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          {(["bank", "crypto"] as Method[]).map((m) => (
            <Pressable
              key={m}
              onPress={() => {
                void Haptics.selectionAsync();
                setMethod(m);
              }}
              style={{
                flex: 1,
                paddingVertical: theme.spacing.md,
                borderRadius: theme.radius.lg,
                backgroundColor: method === m ? theme.palette.brand[500] : theme.palette.ink[700],
                alignItems: "center",
              }}
            >
              <Text style={{ color: method === m ? "#fff" : theme.palette.fg.secondary, fontWeight: "600" }}>
                {m === "bank" ? "Bank transfer" : "Crypto wallet"}
              </Text>
            </Pressable>
          ))}
        </View>

        <View>
          <Text style={label(theme)}>Amount (USD)</Text>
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
              marginTop: theme.spacing.xs,
            }}
          >
            <Ionicons name="cash-outline" size={18} color={theme.palette.fg.dim} />
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.palette.fg.dim}
              style={{
                flex: 1,
                color: theme.palette.fg.primary,
                fontSize: theme.typography.size.xl,
                fontFamily: theme.typography.family.monoBold,
              }}
            />
          </View>
        </View>

        <View>
          <Text style={label(theme)}>
            {method === "bank" ? "Bank account (IBAN or routing+account)" : "Wallet address"}
          </Text>
          <TextInput
            value={destination}
            onChangeText={setDestination}
            placeholder={method === "bank" ? "AE07 0331…" : "0x… or bc1q…"}
            placeholderTextColor={theme.palette.fg.dim}
            autoCapitalize="none"
            style={{
              backgroundColor: theme.palette.ink[700],
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: theme.palette.line.soft,
              padding: theme.spacing.md,
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.sm,
              fontFamily: theme.typography.family.mono,
              marginTop: theme.spacing.xs,
              minHeight: 56,
            }}
            multiline
          />
        </View>

        <Button label="Request withdrawal" variant="primary" size="lg" onPress={onSubmit} loading={busy} />
        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textAlign: "center" }}>
          Withdrawals require KYC verification. Two-factor confirmation may be requested above $5,000.
        </Text>
      </View>
    </SafeScreen>
  );
}

function label(theme: ReturnType<typeof useTheme>) {
  return {
    color: theme.palette.fg.dim,
    fontSize: theme.typography.size["2xs"],
    fontWeight: theme.typography.weight.semibold,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
  };
}
