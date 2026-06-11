/**
 * Root layout — all providers wrap here.
 *
 * Order (top to bottom):
 *   SafeAreaProvider — must wrap everything so insets are available
 *   ThemeProvider — tokens + per-tenant branding override
 *   QueryClientProvider — caches API responses
 *   SessionProvider — auth state + biometric + background lock
 *   Stack — Expo Router root navigator
 */
import * as React from "react";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Sentry from "@sentry/react-native";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { SessionProvider } from "@/lib/session";

// Crash reporting. Only initializes when EXPO_PUBLIC_SENTRY_DSN is set,
// so dev / preview builds without a DSN stay quiet.
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: process.env.EXPO_PUBLIC_API_URL?.includes("aeronexsoftsolutions") ? "production" : "preview",
    enableAutoSessionTracking: true,
    tracesSampleRate: 0.2,
  });
}

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        const status = (error as { status?: number } | undefined)?.status;
        if (status === 401 || status === 403) return false;
        return failureCount < 2;
      },
      staleTime: 30_000,
    },
  },
});

export default function RootLayout() {
  React.useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <ThemedRootStack />
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * ThemedRootStack — inner component so we can call useTheme() (which
 * requires being inside ThemeProvider). Drives StatusBar content style
 * and the Stack's contentStyle background colour off the active theme,
 * so toggling light/dark in Profile flips them live without a remount.
 */
function ThemedRootStack() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: theme.palette.ink[900] },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
      </Stack>
    </>
  );
}
