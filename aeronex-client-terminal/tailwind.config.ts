import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // AVORA CAPITAL institutional terminal palette
        ink: {
          900: "#05070B",  // --bg-0: app background
          800: "#0B0F17",  // --bg-1: panel
          700: "#101622",  // --bg-2: panel header / input
          600: "#161E2E",  // --bg-3: hover
          500: "#1D273B",  // --bg-4: active
          400: "#2C3A54",
        },
        line: "#202938",
        "line-2": "#2A364B",
        muted: "#7D889B",
        fg: "#FFFFFF",
        fgdim: "#A7B0C0",
        "fg-1": "#D6DCE6",
        brand: {
          300: "#63B0FF",
          400: "#3B9AFF",
          500: "#087BFF",
          600: "#0750B8",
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
