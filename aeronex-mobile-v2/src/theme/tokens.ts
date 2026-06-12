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

// Widen the literal types so we can swap palette/shadows for light mode
// without TS complaining that "#ffffff" isn't assignable to "#0a0a0c".
// `as const satisfies typeof palette` still gives us full IntelliSense on
// the consumer side because the structure matches exactly.
type PaletteShape = {
  brand: Record<keyof typeof palette.brand, string>;
  buy: Record<keyof typeof palette.buy, string>;
  sell: Record<keyof typeof palette.sell, string>;
  ink: Record<keyof typeof palette.ink, string>;
  fg: Record<keyof typeof palette.fg, string>;
  line: Record<keyof typeof palette.line, string>;
  status: Record<keyof typeof palette.status, string>;
};
type ShadowsShape = {
  sm: { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number };
  md: { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number };
  lg: { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number };
};

export type Theme = {
  palette: PaletteShape;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  shadows: ShadowsShape;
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
 * Light mode palette — Phase 5B (the P0 from the MT5 audit).
 *
 * Design constraints:
 *   • WCAG AA contrast: 4.5:1 for text on background.
 *   • BUY/SELL/status colours stay the same so a trader doesn't have to
 *     re-learn that green = profit when switching modes.
 *   • Brand red stays the same so the logo + primary actions stay
 *     recognisable.
 *   • Only `ink` (surfaces), `fg` (text), `line` (dividers), and
 *     `shadows` flip. Everything else is shared via spread from the dark
 *     palette to keep maintenance cheap.
 *
 * Surface ramp (lightest to darkest):
 *   ink.900 #ffffff — app bg
 *   ink.800 #f6f7f8 — card / panel
 *   ink.700 #eef0f3 — elevated (modals, sheets)
 *   ink.600 #e3e6eb — input field bg
 *   ink.500 #d6dae1
 *   ink.400 #c2c7d0
 *
 * Foreground:
 *   fg.primary   #0a0a0c  (13.6:1 vs ink.900 — AAA)
 *   fg.secondary #404a5c  (7.5:1   — AAA)
 *   fg.dim       #6b7280  (4.6:1   — AA)
 *   fg.inverse   #f5f6f8  (white text on dark surfaces inside light mode)
 */
const lightPalette: PaletteShape = {
  ...palette,
  ink: {
    900: "#ffffff",
    800: "#f6f7f8",
    700: "#eef0f3",
    600: "#e3e6eb",
    500: "#d6dae1",
    400: "#c2c7d0",
  },
  fg: {
    primary: "#0a0a0c",
    secondary: "#404a5c",
    dim: "#6b7280",
    inverse: "#f5f6f8",
  },
  line: {
    soft: "#e3e6eb",
    strong: "#c2c7d0",
    focus: palette.line.focus, // brand red focus ring stays
  },
};

// Lighter shadow profile for light mode — dark drop-shadows look harsh on
// white surfaces; ~25% less opacity gives a softer card lift.
const lightShadows: ShadowsShape = {
  sm: { ...shadows.sm, shadowOpacity: 0.08, elevation: 1 },
  md: { ...shadows.md, shadowOpacity: 0.10, elevation: 2 },
  lg: { ...shadows.lg, shadowOpacity: 0.14, elevation: 4 },
};

export const lightTheme: Theme = {
  palette: lightPalette,
  spacing,
  radius,
  typography,
  shadows: lightShadows,
  motion,
  touch,
  mode: "light",
};

/**
 * Per-tenant branding override applied at runtime from Tenant.brandingHints
 * (legacy field, kept for backwards-compat) AND from the public branding
 * endpoint (post-Phase-5D — full name + logo + subtitle).
 *
 * Two sources, one shape:
 *   • brandPrimary / brandAccent → influence the theme palette via
 *     applyTenantBranding(). Used everywhere palette colours are read.
 *   • logoUrl / name / subtitle → consumed by chrome (ScreenHeader,
 *     AccountStrip) so the user sees the broker brand throughout the
 *     authenticated experience. NOT consumed by the login screen — see
 *     SessionProvider for the gating.
 */
export type TenantBrandingHints = {
  brandPrimary?: string;
  brandAccent?: string;
  logoUrl?: string | null;
  name?: string | null;
  subtitle?: string | null;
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
