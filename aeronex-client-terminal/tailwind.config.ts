import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // ATH terminal palette — mapped from design prototype
        ink: {
          900: "#0b0d10",  // --bg-0: app background
          800: "#101317",  // --bg-1: panel
          700: "#161a1f",  // --bg-2: panel header / input
          600: "#1d2228",  // --bg-3: hover
          500: "#252b33",  // --bg-4: active
          400: "#3a4a67",
        },
        line: "#21262d",
        "line-2": "#2b3139",
        muted: "#5b636c",
        fg: "#e6e8eb",
        fgdim: "#8a9199",
        "fg-1": "#c2c7cd",
        brand: {
          400: "#f05050",
          500: "#e02020",
          600: "#b81a1a",
        },
        good: "#19c37d",
        warn: "#f5a524",
        bad: "#ef4457",
        info: "#5aa2ff",
        // Trading colors
        buy: "oklch(0.72 0.17 145)",
        sell: "oklch(0.66 0.2 25)",
        accent: {
          DEFAULT: "oklch(0.72 0.17 45)",
          dim: "oklch(0.72 0.17 45 / 0.15)",
          fg: "#0b0d10",
        },
        teal: {
          DEFAULT: "oklch(0.72 0.11 200)",
          dim: "oklch(0.72 0.11 200 / 0.15)",
        },
      },
      fontFamily: {
        sans: ["'Geist'", "system-ui", "-apple-system", "Segoe UI", "Helvetica", "Arial", "sans-serif"],
        mono: ["'Geist Mono'", "ui-monospace", "Menlo", "Consolas", "monospace"],
        serif: ["'Instrument Serif'", "Georgia", "serif"],
      },
      fontSize: {
        "2xs": "0.6875rem",
        "3xs": "0.5625rem",
      },
      boxShadow: {
        panel:
          "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 1px 2px rgba(0,0,0,0.6)",
        "app-frame":
          "0 30px 80px -20px rgb(0 0 0 / .55), 0 0 0 1px rgb(255 255 255 / .02) inset",
      },
      borderRadius: {
        panel: "8px",
        app: "14px",
      },
      animation: {
        "fade-in": "fadeIn 0.15s ease-out",
        "slide-up": "slideUp 0.2s ease-out",
        "drawer-in": "drawerIn 0.18s ease",
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        slideUp: { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        drawerIn: { from: { opacity: "0", transform: "scale(.95) translateY(8px)" }, to: { opacity: "1", transform: "none" } },
      },
    },
  },
  plugins: [],
};
export default config;
