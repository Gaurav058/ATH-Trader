import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";

/**
 * Root route. Decides where to land based on session state.
 *
 *   authenticated -> /(app)/(tabs)/trade
 *   locked        -> /(auth)/unlock
 *   anything else -> /(auth)/login   (unknown, loading, anonymous)
 *
 * This file exists so `/` resolves to a real screen instead of expo-router's
 * "Page could not be found" sitemap fallback on cold start.
 */
export default function Index() {
  const { state } = useSession();
  if (state.kind === "authenticated") {
    return <Redirect href="/(app)/(tabs)/trade" />;
  }
  if (state.kind === "locked") {
    return <Redirect href="/(auth)/unlock" />;
  }
  return <Redirect href="/(auth)/login" />;
}
