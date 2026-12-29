import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // AVORA CAPITAL institutional palette — dark operator shell
        ink: {
          900: "#05070B",
          800: "#0B0F17",
          700: "#101622",
          600: "#161E2E",
          500: "#1D273B",
          400: "#2C3A54",
        },
        line: "#202938",
        muted: "#7D889B",
        fg: "#FFFFFF",
        fgdim: "#A7B0C0",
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
          "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 1px 2px rgba(0,0,0,0.6)",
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
