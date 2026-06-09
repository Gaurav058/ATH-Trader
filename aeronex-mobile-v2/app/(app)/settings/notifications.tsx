/**
 * Notification preferences — per-channel toggles.
 *
 * Channels mirror MOBILE-PUSH-SPEC.md taxonomy.
 * Save calls PATCH /api/me/notification-prefs (server endpoint pending).
 */
import * as React from "react";
import { View, Text, Switch } from "react-native";
import { SafeScreen } from "@/components/ui/SafeScreen";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { useTheme } from "@/theme/ThemeProvider";

const CHANNELS = [
  { key: "order-fills", title: "Order fills", help: "Market, limit, stop orders filled" },
  { key: "price-alerts", title: "Price alerts", help: "Your custom alerts trigger" },
  { key: "margin-warnings", title: "Margin warnings", help: "Critical — bypasses quiet hours" },
  { key: "position-events", title: "Position events", help: "SL/TP hit, position auto-closed" },
  { key: "money", title: "Deposits & withdrawals", help: "Status updates on your money flows" },
  { key: "kyc", title: "KYC updates", help: "Approved, rejected, additional documents requested" },
  { key: "news", title: "News & announcements", help: "Broker news, market updates" },
  { key: "system", title: "System & maintenance", help: "Scheduled maintenance, terms updates" },
] as const;

export default function NotificationsScreen() {
  const theme = useTheme();
  const [prefs, setPrefs] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(CHANNELS.map((c) => [c.key, true])),
  );

  return (
    <SafeScreen scroll>
      <ScreenHeader title="Notifications" showBack subtitle="Per-channel preferences" />
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Card padded={false}>
          {CHANNELS.map((c, i) => (
            <View key={c.key}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: theme.spacing.lg,
                  paddingVertical: theme.spacing.md,
                  gap: theme.spacing.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.palette.fg.primary, fontSize: theme.typography.size.md, fontWeight: theme.typography.weight.medium }}>
                    {c.title}
                  </Text>
                  <Text style={{ color: theme.palette.fg.secondary, fontSize: theme.typography.size.xs, marginTop: 2 }}>
                    {c.help}
                  </Text>
                </View>
                <Switch
                  value={prefs[c.key]}
                  onValueChange={(v) => setPrefs((p) => ({ ...p, [c.key]: v }))}
                  trackColor={{ true: theme.palette.brand[500], false: theme.palette.ink[600] }}
                />
              </View>
              {i < CHANNELS.length - 1 && (
                <View style={{ height: 1, backgroundColor: theme.palette.line.soft, marginLeft: theme.spacing.lg }} />
              )}
            </View>
          ))}
        </Card>

        <Text style={{ color: theme.palette.fg.dim, fontSize: theme.typography.size.xs, textAlign: "center", marginTop: theme.spacing.md }}>
          Critical margin alerts always come through regardless of quiet hours.
        </Text>
      </View>
    </SafeScreen>
  );
}
