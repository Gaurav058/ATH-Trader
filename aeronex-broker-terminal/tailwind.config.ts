import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // AeroNex institutional palette — premium dark operator shell
        ink: {
          900: "#080a0e",
          800: "#0d1017",
          700: "#131820",
          600: "#1a2029",
          500: "#222a34",
          400: "#2e3744",
        },
        line: "#1a1f2e",
        "line-2": "#242d3c",
        muted: "#434b56",
        fg: "#e4e7eb",
        fgdim: "#6b7380",
        "fg-1": "#adb5bf",
        brand: {
          400: "#f05050",
          500: "#e02020",
          600: "#b81a1a",
        },
        good: "#19c37d",
        warn: "#f5a524",
        bad: "#ef4457",
        info: "#5aa2ff",
      },
      fontFamily: {
        sans: ["InterVariable", "Inter", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        "2xs": "0.6875rem",
      },
      boxShadow: {
        panel:
          "0 1px 0 0 rgba(255,255,255,0.025) inset, 0 1px 2px rgba(0,0,0,0.6)",
        drop: "0 2px 8px rgba(0,0,0,0.4)",
      },
      borderRadius: {
        panel: "8px",
      },
      animation: {
        "fade-in": "fadeIn 0.15s ease-out",
        "slide-up": "slideUp 0.2s ease-out",
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        slideUp: { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "translateY(0)" } },
      },
    },
  },
  plugins: [],
};
export default config;
