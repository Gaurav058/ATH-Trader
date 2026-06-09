/**
 * Root layout — all providers wrap here.
 *
 * Order matters:
 *   ThemeProvider — must wrap session so tenant branding can be applied
 *   QueryClientProvider — caches API responses
 *   SessionProvider — supplies auth state + tenant + biometric
 *   Sentry — wraps the whole tree to catch unhandled errors
 *
 * Once the session resolves, we render the (auth) or (app) stack based
 * on session.kind. While loading, splash stays up via expo-splash-screen.
 */
import * as React from "react";
import { View, Text } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { SessionProvider, useSession } from "@/lib/session";
import { quoteStream } from "@/lib/quotes";
import { StatusBar } from "expo-status-bar";
import { Redirect } from "expo-router";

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

quoteStream.attachQueryClient(queryClient);

export default function RootLayout() {
  // Skip blocking on fonts entirely — 0-byte TTF stubs never resolve.
  // System fonts used as fallback until real JetBrainsMono files are added.
  React.useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <>
      <View style={{ position: "absolute", top: 50, left: 10, right: 10, padding: 12, backgroundColor: "red", zIndex: 9999, borderRadius: 8 }}>
        <Text style={{ color: "white", fontWeight: "bold", textAlign: "center" }}>DEBUG: React mounted</Text>
      </View>
      <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="light" />
          <RootGate />
        </SessionProvider>
      </QueryClientProvider>
    </ThemeProvider>
    </>
  );
}

/**
 * Top-level router gate. Picks (auth) or (app) based on session state.
 * Renders nothing while session is loading so splash stays up.
 */
function RootGate() {
  const { state } = useSession();

  // During unknown/loading (cold start, transient), redirect to login as
  // the safe default. If session resolves to "authenticated" later, the
  // gate re-runs and renders the (app) stack.
  if (state.kind === "unknown" || state.kind === "loading") {
    return <Redirect href="/(auth)/login" />;
  }

  if (state.kind === "locked") return <Redirect href="/(auth)/unlock" />;
  if (state.kind === "anonymous") return <Redirect href="/(auth)/login" />;

  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
      <Stack.Screen name="(app)" />
      <Stack.Screen name="(auth)" />
    </Stack>
  );
}
