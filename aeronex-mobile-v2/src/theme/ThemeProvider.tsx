import * as React from "react";
import { darkTheme, applyTenantBranding, type Theme, type TenantBrandingHints } from "./tokens";

type ThemeContextValue = {
  theme: Theme;
  setTenantBranding: (hints: TenantBrandingHints | null) => void;
};

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = React.useState<TenantBrandingHints | null>(null);

  const theme = React.useMemo(() => applyTenantBranding(darkTheme, branding), [branding]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, setTenantBranding: setBranding }),
    [theme],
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
