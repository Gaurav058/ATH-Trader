import * as React from "react";
import * as SecureStore from "expo-secure-store";
import {
  darkTheme,
  lightTheme,
  applyTenantBranding,
  type Theme,
  type TenantBrandingHints,
} from "./tokens";

/**
 * Theme provider with persistent light/dark mode (Phase 5B — P0 from the
 * MT5 audit). Defaults to dark. User preference persists across launches
 * via expo-secure-store under key `aeronex.themeMode`.
 *
 * Why SecureStore and not AsyncStorage:
 *   • We already pay the SecureStore cost for the auth Bearer token.
 *   • Encrypted-at-rest is a non-issue for theme but eliminates the
 *     async-storage import for one consumer.
 *   • Survives biometric lock just like the session token.
 *
 * Why the unmounted-flag pattern (`alive` ref) instead of useEffect
 * cleanup:
 *   • If the user toggles theme rapidly before the SecureStore read
 *     resolves, we don't want the stale read to clobber their choice.
 */
type ThemeMode = "dark" | "light";

const THEME_STORE_KEY = "aeronex.themeMode";

type ThemeContextValue = {
  theme: Theme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setTenantBranding: (hints: TenantBrandingHints | null) => void;
  // Phase 5E (2026-06-11) — separate getter for the raw branding hints so
  // chrome (ScreenHeader, AccountStrip, etc.) can render the tenant
  // logo/name without each consumer having to re-fetch.
  tenantBranding: TenantBrandingHints | null;
};

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = React.useState<TenantBrandingHints | null>(null);
  const [mode, setModeState] = React.useState<ThemeMode>("dark");
  // Once we've loaded the persisted value, mark hydrated so subsequent
  // setMode calls take precedence over the (now stale) stored read.
  const hydrated = React.useRef(false);

  // Load persisted mode on mount.
  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const stored = await SecureStore.getItemAsync(THEME_STORE_KEY);
        if (alive && !hydrated.current && (stored === "light" || stored === "dark")) {
          setModeState(stored);
        }
      } catch {
        /* SecureStore can fail on web/mock envs — silently fall back to dark */
      } finally {
        if (alive) hydrated.current = true;
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const setMode = React.useCallback((next: ThemeMode) => {
    setModeState(next);
    hydrated.current = true;
    // Fire-and-forget persistence. We don't gate UI on write success — the
    // toggle should feel instant, and the next launch will pick up the
    // persisted value if the write succeeds.
    void SecureStore.setItemAsync(THEME_STORE_KEY, next).catch(() => {
      /* swallow — theme state is in-memory regardless */
    });
  }, []);

  const toggleMode = React.useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  const theme = React.useMemo(() => {
    const base = mode === "light" ? lightTheme : darkTheme;
    return applyTenantBranding(base, branding);
  }, [mode, branding]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      setMode,
      toggleMode,
      setTenantBranding: setBranding,
      tenantBranding: branding,
    }),
    [theme, mode, setMode, toggleMode, branding],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx.theme;
}

export function useTenantBranding() {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useTenantBranding must be used inside ThemeProvider");
  return ctx.setTenantBranding;
}

/**
 * useTenantBrandingInfo — read the current tenant branding hints
 * (name, subtitle, logoUrl, brandPrimary). Returns null when no branding
 * is loaded — callers should fall back to AeroNex defaults in that case.
 *
 * Used by ScreenHeader, AccountStrip, and any other chrome that should
 * surface the tenant identity after login. The login screen must NOT
 * call this — `branding` is null there by design.
 */
export function useTenantBrandingInfo(): TenantBrandingHints | null {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useTenantBrandingInfo must be used inside ThemeProvider");
  return ctx.tenantBranding;
}

/**
 * useThemeMode — read + change the current theme mode.
 *
 *   const { mode, setMode, toggleMode } = useThemeMode();
 */
export function useThemeMode() {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useThemeMode must be used inside ThemeProvider");
  return { mode: ctx.mode, setMode: ctx.setMode, toggleMode: ctx.toggleMode };
}
