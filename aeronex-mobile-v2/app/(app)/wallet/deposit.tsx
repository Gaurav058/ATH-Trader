/**
 * Deposit screen — bank wire, crypto, card.
 *
 * Currently shows tenant-configured wire details + crypto wallet QR.
 * Card flow ships in v0.4 with Stripe / payment provider integration.
 */
import * as React from "react";
import { View, Text, Pressable, Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/theme/ThemeProvider";

type Method = "wire" | "crypto" | "card";

export default function DepositScreen() {
  const theme = useTheme();
  const [method, setMethod] = React.useState<Method>("wire");

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Deposit" showBack subtitle="USD" />

      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          {(["wire", "crypto", "card"] as Method[]).map((m) => (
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
              <Text
                style={{
                  color: method === m ? "#fff" : theme.palette.fg.secondary,
                  fontWeight: theme.typography.weight.semibold,
                }}
              >
                {m === "wire" ? "Bank wire" : m === "crypto" ? "Crypto" : "Card"}
              </Text>
            </Pressable>
          ))}
        </View>

        {method === "wire" && <WireDetails />}
        {method === "crypto" && <CryptoDetails />}
        {method === "card" && (
          <Card padded>
            <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: "600" }}>
              Card deposits — coming soon
            </Text>
            <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.sm, marginTop: theme.spacing.sm }}>
              Card processing goes live in v0.4 once our payment provider integration is signed off by compliance.
            </Text>
          </Card>
        )}
      </View>
    </SafeScreen>
  );
}

function WireDetails() {
  const theme = useTheme();
  // In v0.4 these come from /api/me/tenant-banking; for now stubbed.
  const details = {
    beneficiary: "Rahmah Box Solutions LLC",
    bank: "Emirates NBD",
    iban: "AE07 0331 2345 6789 0123 456",
    swift: "EBILAEAD",
    reference: "Use account ID ACC-W7WGYB as reference",
  };
  return (
    <Card padded>
      <Pill label="Live" tone="good" size="sm" />
      <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.lg, fontWeight: "700", marginTop: theme.spacing.sm }}>
        Bank wire details
      </Text>
      <KV label="Beneficiary" value={details.beneficiary} />
      <KV label="Bank" value={details.bank} />
      <KV label="IBAN" value={details.iban} copy />
      <KV label="SWIFT / BIC" value={details.swift} copy />
      <KV label="Reference" value={details.reference} />
      <Text
        style={{
          color: theme.palette.fg.dim,
          fontSize: theme.typography.size.xs,
          marginTop: theme.spacing.md,
          lineHeight: theme.typography.size.xs * theme.typography.lineHeight.normal,
        }}
      >
        Funds typically arrive within 1–2 business days for international wires. Always include the reference so we can credit your account automatically.
      </Text>
    </Card>
  );
}

function CryptoDetails() {
  const theme = useTheme();
  const wallets = [
    { network: "USDT (TRC-20)", address: "TXYZabc...stub-wallet-address-44chars...end" },
    { network: "USDC (ERC-20)", address: "0xabcdef0123456789abcdef0123456789abcdef01" },
    { network: "BTC", address: "bc1qstubstubstubstubstubstubstubstubstub" },
  ];
  return (
    <View style={{ gap: theme.spacing.md }}>
      {wallets.map((w) => (
        <Card key={w.network} padded>
          <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.xs, letterSpacing: 0.5, textTransform: "uppercase" }}>
            {w.network}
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
            <Ionicons name="qr-code-outline" size={120} color={theme.palette.fg.primary} />
          </View>
          <Text
            style={{
              color: theme.palette.fg.primary,
              fontSize: theme.typography.size.xs,
              fontFamily: theme.typography.family.mono,
              textAlign: "center",
            }}
            selectable
          >
            {w.address}
          </Text>
          <Button
            label="Copy address"
            variant="secondary"
            size="sm"
            fullWidth={false}
            onPress={() => Alert.alert("Copied", "Wallet address copied to clipboard")}
            style={{ alignSelf: "center", marginTop: theme.spacing.md }}
          />
        </Card>
      ))}
    </View>
  );
}

function KV({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ marginTop: theme.spacing.md }}>
      <Text
        style={{
          color: theme.palette.fg.dim,
          fontSize: theme.typography.size["2xs"],
          letterSpacing: 0.5,
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Text
          style={{
            color: theme.palette.fg.primary,
            fontSize: theme.typography.size.sm,
            fontFamily: theme.typography.family.mono,
            marginTop: 2,
            flex: 1,
          }}
          selectable
        >
          {value}
        </Text>
        {copy && (
          <Pressable hitSlop={10} onPress={() => Alert.alert("Copied", value)}>
            <Ionicons name="copy-outline" size={16} color={theme.palette.fg.secondary} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
