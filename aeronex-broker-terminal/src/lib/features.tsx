"use client";
import * as React from "react";
import { apiGet, ApiError } from "@/lib/api-client";

// Public/unauthenticated broker-portal routes. The slug-prefixed clones
// (e.g. /{slug}/login) are normalized by middleware to the unslugged
// path before this code runs, so checking the slug-less form is enough.
function isPublicRoute(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password")
  );
}

export type FeatureState = "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN";
export type FeatureMap = Record<string, FeatureState>;

const FeatureCtx = React.createContext<{ map: FeatureMap; loading: boolean; error: string | null } | null>(null);

export function FeatureProvider({ children }: { children: React.ReactNode }) {
  const [map, setMap] = React.useState<FeatureMap>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    // Skip the fetch on public/unauthenticated broker-portal routes.
    // Calling /api/me/* before the user has a session would 401 noisily
    // without any functional benefit. The provider safely renders an
    // empty map until the user authenticates and navigates into a
    // private route (which lives under /{slug}/...).
    if (typeof window !== "undefined" && isPublicRoute(window.location.pathname)) {
      setLoading(false);
      return;
    }
    apiGet<FeatureMap>("/api/me/features")
      .then((m) => { setMap(m); setLoading(false); })
      .catch((e) => { setError(e instanceof ApiError ? e.message : "Load failed"); setLoading(false); });
  }, []);
  return <FeatureCtx.Provider value={{ map, loading, error }}>{children}</FeatureCtx.Provider>;
}

export function useFeature(key: string): FeatureState {
  const ctx = React.useContext(FeatureCtx);
  if (!ctx) return "DISABLED";
  return ctx.map[key] ?? "DISABLED";
}

// useFeatureMap removed — was exported but never imported anywhere

export function FeatureGate({
  feature,
  children,
  fallback,
  allow = ["ENABLED", "RESTRICTED"],
}: {
  feature: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  allow?: FeatureState[];
}) {
  const state = useFeature(feature);
  if (allow.includes(state)) return <>{children}</>;
  if (state === "HIDDEN") return null;
  return <>{fallback ?? null}</>;
}
