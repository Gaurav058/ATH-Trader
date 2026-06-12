/**
 * Bottom tab navigator.
 *
 * Tabs match MT5 + modern broker apps:
 *   - Trade (Market Watch + chart entry)
 *   - Positions
 *   - History
 *   - Wallet
 *   - Profile
 *
 * Active tint uses brand red; inactive uses fg.dim.
 */
import * as React from "react";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/ThemeProvider";
import { vividOnDark } from "@/theme/tokens";

export default function TabsLayout() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // vividOnDark: tenant brandPrimary can be pale (low contrast on dark
        // ink). Boost saturation / clamp lightness so the active tab is
        // clearly visible. Inactive uses fg.secondary (was fg.dim) for a
        // stronger resting contrast — Gaurav UX feedback 2026-06-12.
        tabBarActiveTintColor: vividOnDark(theme.palette.brand[500]),
        tabBarInactiveTintColor: theme.palette.fg.secondary,
        tabBarStyle: {
          backgroundColor: theme.palette.ink[800],
          borderTopColor: theme.palette.line.soft,
          borderTopWidth: 1,
          height: 64,
          paddingTop: 6,
          paddingBottom: 10,
        },
        tabBarLabelStyle: {
          fontSize: theme.typography.size["2xs"],
          fontWeight: theme.typography.weight.semibold,
          letterSpacing: 0.3,
        },
      }}
    >
      <Tabs.Screen
        name="trade"
        options={{
          title: "Trade",
          tabBarIcon: ({ color, size }) => <Ionicons name="trending-up" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="positions"
        options={{
          title: "Positions",
          tabBarIcon: ({ color, size }) => <Ionicons name="briefcase" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size }) => <Ionicons name="time" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "Wallet",
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
