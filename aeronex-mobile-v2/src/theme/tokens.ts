/**
 * AeroNex Mobile — Design Tokens
 *
 * These tokens MUST match the web client portal's CSS variables
 * (see aeronex-client-terminal/src/styles/globals.css).
 *
 * Brand:
 *   - Primary red: #e02020 (logo accent, BUY actions, danger states)
 *   - Pure black ink: #0a0a0c (app background)
 *   - Layered greys for surface depth
 *   - Tabular monospace for prices (JetBrains Mono / SF Mono)
 *
 * Designed for OLED-friendly dark mode by default.
 */

export const palette = {
  // Brand
  brand: {
    50: "#fff1f1",
    100: "#ffd6d6",
    200: "#ffadad",
    300: "#ff8080",
    400: "#ff5252",
    500: "#e02020",  // primary AeroNex red
    600: "#b81818",
    700: "#8f1212",
    800: "#660e0e",
    900: "#3d0808",
  },

  // Trading semantics — BUY (long) is green, SELL (short) is red. Mirror MT5.
  buy: {
    400: "#22d39c",
    500: "#16a974",
    600: "#0d8059",
  },
  sell: {
    400: "#ff5a5a",
    500: "#e83a3a",
    600: "#b82828",
  },

  // Ink / surface — dark mode primary
  ink: {
    900: "#0a0a0c",   // app background
    800: "#111114",   // card / surface
    700: "#171a1f",   // elevated surface (modals, sheets)
    600: "#1f242c",   // input field bg
    500: "#2a3038",
    400: "#3a4150",
  },

  // Foreground
  fg: {
    primary: "#f5f6f8",
    secondary: "#9aa3b2",
    dim: "#6b7280",
    inverse: "#0a0a0c",
  },

  // Lines
  line: {
    soft: "#1f242c",
    strong: "#2a3038",
    focus: "#e02020",
  },

  // Status
  status: {
    good: "#16a974",      // FEED LIVE pill, success
    warn: "#f5a623",      // FEED LAG, warnings
    bad: "#e02020",       // FEED DOWN, errors
    info: "#3a8aff",      // info banners
    muted: "#6b7280",
  },
} as const;

export const spacing = {
  px: 1,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
  "4xl": 64,
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 6,
  lg: 8,
  xl: 12,
  "2xl": 16,
  full: 9999,
} as const;

export const typography = {
  family: {
    sans: "System",                       // -apple-system on iOS, Roboto on Android
    mono: "JetBrainsMono-Regular",        // bundled in assets/fonts/
    monoBold: "JetBrainsMono-Bold",
    monoTab: "JetBrainsMono-Regular",     // tabular numerals for price columns
  },
  size: {
    "2xs": 10,
    xs: 11,
    sm: 12,
    base: 14,
    md: 15,
    lg: 17,
    xl: 20,
    "2xl": 24,
    "3xl": 32,
    "4xl": 40,
  },
  weight: {
    regular: "400" as const,
    medium: "500" as const,
    semibold: "600" as const,
    bold: "700" as const,
  },
  lineHeight: {
    tight: 1.15,
    normal: 1.4,
    relaxed: 1.6,
  },
} as const;

export const shadows = {
  // iOS shadows + Android elevation are different — use both
  sm: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 4,
  },
  lg: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.30,
    shadowRadius: 14,
    elevation: 8,
  },
} as const;

export const motion = {
  fast: 120,
  normal: 200,
  slow: 320,
} as const;

// Touch target minimums per Apple HIG (44pt) + Material (48dp)
export const touch = {
  min: 44,
  comfortable: 48,
} as const;

export type Theme = {
  palette: typeof palette;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  shadows: typeof shadows;
  motion: typeof motion;
  touch: typeof touch;
  mode: "dark" | "light";
};

export const darkTheme: Theme = {
  palette,
  spacing,
  radius,
  typography,
  shadows,
  motion,
  touch,
  mode: "dark",
};

/**
 * Per-tenant branding override applied at runtime from Tenant.brandingHints.
 * White-label brokers can override only the brand primary + accent.
 */
export type TenantBrandingHints = {
  brandPrimary?: string;
  brandAccent?: string;
  logoUrl?: string;
};

export function applyTenantBranding(base: Theme, hints?: TenantBrandingHints | null): Theme {
  if (!hints?.brandPrimary) return base;
  return {
    ...base,
    palette: {
      ...base.palette,
      brand: {
        ...base.palette.brand,
        500: hints.brandPrimary as typeof base.palette.brand[500],
      },
    },
  };
}
