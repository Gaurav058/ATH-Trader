/**
 * Bottom tab navigator.
 *
 * Tabs are picked to match MT5 and modern broker apps:
 *   - Trade (chart + market watch + ticket entry) — primary destination
 *   - Positions (open + pending orders, swipe-close)
 *   - History (closed trades, transactions)
 *   - Wallet (deposit, withdraw, transfer)
 *   - Profile (KYC, security, preferences, support)
 *
 * Order is deliberate: Trade in the center as the most-tapped destination.
 */
import { Tabs } from "expo-router";
import { useTheme } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.palette.ink[800],
          borderTopColor: theme.palette.line.soft,
          height: 64,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: theme.palette.brand[500],
        tabBarInactiveTintColor: theme.palette.fg.dim,
        tabBarLabelStyle: { fontSize: theme.typography.size["2xs"], fontWeight: theme.typography.weight.medium },
      }}
    >
      <Tabs.Screen
        name="trade"
        options={{
          title: "Trade",
          tabBarIcon: ({ color, size }) => <Ionicons name="pulse" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="positions"
        options={{
          title: "Positions",
          tabBarIcon: ({ color, size }) => <Ionicons name="layers-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size }) => <Ionicons name="time-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "Wallet",
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
