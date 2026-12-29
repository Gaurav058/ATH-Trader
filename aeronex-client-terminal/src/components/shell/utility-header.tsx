"use client";
import { Bell, Sun, Moon, Menu } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import React from "react";
import { useRouter, usePathname } from "next/navigation";
import { useShell } from "./shell-context";

interface BrandingConfig {
  name: string;
  logoUrl: string;
}

export function UtilityHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const { setMobileNavOpen } = useShell();
  const [branding, setBranding] = React.useState<BrandingConfig>({
    name: "AVORA CAPITAL",
    logoUrl: "",
  });

  React.useEffect(() => {
    fetch("/api/config/branding", { credentials: "include" })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.name) {
          setBranding({ name: data.name, logoUrl: data.logoUrl || "" });
        } else {
          try {
            const stored = localStorage.getItem("aeronex.branding");
            if (stored) {
              const parsed = JSON.parse(stored);
              setBranding({ name: parsed.name || "AVORA CAPITAL", logoUrl: parsed.logoUrl || "" });
            }
          } catch {}
        }
      })
      .catch(() => {
        try {
          const stored = localStorage.getItem("aeronex.branding");
          if (stored) {
            const parsed = JSON.parse(stored);
            setBranding({ name: parsed.name || "AeroNex", logoUrl: parsed.logoUrl || "" });
          }
        } catch {}
      });
  }, []);

  const isDashboard = pathname.startsWith("/accounts/performance");
  const isTerminal = pathname.startsWith("/terminal");

  return (
    <header
      className="terminal-header-surface h-[63px] flex items-center justify-between border-b border-line px-2 sm:px-4 text-sm"
      style={{ background: "linear-gradient(90deg, var(--header-bg-start) 0%, var(--header-bg-mid) 48%, var(--header-bg-end) 100%)" }}
    >
      {/* LEFT: Mobile hamburger + Brand + Navigation Tabs */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        {/* Hamburger — mobile only. Patch 24 (M7 part 2). */}
        <button
          type="button"
          aria-label="Open navigation"
          onClick={() => setMobileNavOpen(true)}
          className="md:hidden flex items-center justify-center rounded-md p-2 text-fgdim hover:bg-ink-700 hover:text-fg transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
        {/* Brand Logo + Name */}
        <button
          type="button"
          data-testid="terminal-home-brand"
          title="Open terminal home"
          onClick={() => router.push("/terminal")}
          className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-ink-700 transition-colors"
        >
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.name}
              className="h-6 w-auto max-w-[120px] rounded-sm object-contain"
            />
          ) : (
            <img
              src="/avora-mark.png"
              alt="AVORA CAPITAL"
              className="h-6 w-auto object-contain"
            />
          )}
          <span className="text-[16px] sm:text-[20px] font-semibold tracking-tight text-fg truncate max-w-[120px] sm:max-w-none">
            {branding.name}
          </span>
        </button>

        {/* Navigation Tabs — hidden on mobile, the hamburger drawer covers these */}
        <div className="hidden md:flex items-center gap-1 border-l border-line pl-4 ml-2">
          <button
            onClick={() => router.push("/accounts/performance")}
            className={`px-3 py-1.5 text-[13px] rounded-md transition-colors ${
              isDashboard
                ? "text-fg font-medium bg-ink-700"
                : "text-fgdim hover:bg-ink-700/50"
            }`}
            title="Dashboard"
          >
            Dashboard
          </button>
          <button
            onClick={() => router.push("/terminal")}
            className={`px-3 py-1.5 text-[13px] rounded-md transition-colors ${
              isTerminal
                ? "text-fg font-medium bg-ink-700"
                : "text-fgdim hover:bg-ink-700/50"
            }`}
            title="Trading Terminal"
          >
            Trading Terminal
          </button>
        </div>
      </div>

      {/* RIGHT: Theme Toggle + Notifications + Profile */}
      <div className="flex items-center gap-1 sm:gap-3">
        {/* Notifications */}
        <button
          onClick={() => window.dispatchEvent(new CustomEvent("open-bottom-tab", { detail: "Notices" }))}
          title="Notifications"
          className="relative flex items-center justify-center rounded-md p-1.5 text-fgdim hover:bg-ink-700 hover:text-fg transition-colors"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute -right-0.5 -top-0.5 rounded-full bg-bad w-2 h-2 animate-pulse" />
        </button>

        {/* Theme Toggle */}
        <button
          data-testid="theme-toggle"
          title={theme === "dark" ? "Light mode" : "Dark mode"}
          onClick={toggle}
          className="flex items-center justify-center rounded-md border border-line bg-ink-800 p-1.5 hover:bg-ink-700 transition-colors"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Profile Menu */}
        <button
          type="button"
          onClick={() => router.push("/settings/profile")}
          title="Profile settings"
          className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-ink-700 transition-colors"
        >
          <div className="h-7 w-7 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-center text-2xs font-semibold leading-7 text-white shadow-[0_0_14px_rgba(62,167,255,0.2)]">
            AM
          </div>
        </button>
      </div>
    </header>
  );
}
