"use client";
import { Bell, LifeBuoy, Sparkles, Wifi, ChevronDown, Lock, Sun, Moon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "./shell-context";
import { useTheme } from "@/components/theme-provider";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import { useSession } from "@/lib/session";
import type { Account as ApiAccount } from "@/lib/api-types";
import type { Account } from "@/types";
import React from "react";
import { useRouter } from "next/navigation";

interface BrandingConfig {
  name: string;
  subtitle: string;
  logoUrl: string;
}

export function UtilityHeader() {
  const router = useRouter();
  const { account, setAccount, setHelpOpen, oneClickTrading, positionMode } = useShell();
  const { theme, toggle } = useTheme();
  const { user } = useSession();
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const { data: notices } = useApi<{ id: string; readAt?: string | null }[]>("/api/notices");
  const accounts: Account[] = apiAccounts ? apiAccounts.map(toAccount) : [];
  const unreadCount = notices ? notices.filter((n) => !n.readAt).length : 0;
  const accountSelectRef = React.useRef<HTMLSelectElement | null>(null);

  const a = accounts.find((x) => x.id === account) ?? accounts[0] ?? null;

  // Helper function to derive initials from user name or email
  const getInitials = (name: string | null | undefined, email: string | undefined): string => {
    if (name) {
      const parts = name.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return name.slice(0, 2).toUpperCase();
    }
    if (email) {
      return email.slice(0, 2).toUpperCase();
    }
    return "U";
  };

  // Helper function to map role to display label
  const getRoleLabel = (role: string | undefined): string => {
    if (!role) return "Client";
    const roleMap: Record<string, string> = {
      CLIENT_TRADER: "Trader",
      CLIENT_ADMIN: "Admin",
      CLIENT_SUPPORT: "Support",
    };
    return roleMap[role] || "Client";
  };

  // Helper function to get display name with fallback
  const getDisplayName = (name: string | null | undefined, email: string | undefined): string => {
    if (name) {
      // Truncate if too long
      return name.length > 20 ? name.slice(0, 17) + "..." : name;
    }
    if (email) {
      const prefix = email.split("@")[0];
      return prefix.length > 20 ? prefix.slice(0, 17) + "..." : prefix;
    }
    return "User";
  };

  // Auto-select the first account if current selection is invalid
  React.useEffect(() => {
    if (accounts.length > 0 && !accounts.find((x) => x.id === account)) {
      setAccount(accounts[0].id);
    }
  }, [accounts, account, setAccount]);

  const [branding, setBranding] = React.useState<BrandingConfig>({
    name: "AeroNex",
    subtitle: "Client Terminal",
    logoUrl: "",
  });

  React.useEffect(() => {
    // Fetch branding from backend API (persisted per tenant), fall back to localStorage then defaults
    fetch("/api/config/branding", { credentials: "include" })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.name) {
          setBranding({ name: data.name, subtitle: data.subtitle || "Client Terminal", logoUrl: data.logoUrl || "" });
        } else {
          try {
            const stored = localStorage.getItem("aeronex.branding");
            if (stored) setBranding(JSON.parse(stored));
          } catch {}
        }
      })
      .catch(() => {
        try {
          const stored = localStorage.getItem("aeronex.branding");
          if (stored) setBranding(JSON.parse(stored));
        } catch {}
      });
  }, []);

  React.useEffect(() => {
    const onFocusAccountSwitcher = () => {
      accountSelectRef.current?.focus();
    };
    const onOpenLayoutPresets = () => {
      router.push("/settings/preferences");
    };

    window.addEventListener("focus-account-switcher", onFocusAccountSwitcher as EventListener);
    window.addEventListener("open-layout-presets", onOpenLayoutPresets as EventListener);
    return () => {
      window.removeEventListener("focus-account-switcher", onFocusAccountSwitcher as EventListener);
      window.removeEventListener("open-layout-presets", onOpenLayoutPresets as EventListener);
    };
  }, [router]);

  return (
    <header className="flex min-h-[56px] flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-gradient-to-r from-ink-900 via-ink-800 to-ink-900 px-3 py-2 text-sm shadow-panel md:min-h-[60px] md:flex-nowrap md:px-4 md:py-2.5">
      <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
        {branding.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={branding.name}
            className="h-6 w-6 rounded-sm object-contain"
          />
        ) : (
          <div className="h-6 w-6 rounded bg-gradient-to-br from-brand-400 to-brand-600 shadow-[0_0_18px_rgba(224,32,32,0.35)]" />
        )}
        <span className="truncate text-base font-semibold tracking-[0.04em] text-fg md:text-lg">{branding.name}</span>
        <span className="hidden text-fgdim md:inline">·</span>
        <span className="hidden rounded border border-line/70 bg-ink-700/70 px-1.5 py-0.5 text-xs text-fgdim md:inline">
          {branding.subtitle}
        </span>
        {oneClickTrading && <Badge tone="brand">1-CLICK</Badge>}
        {positionMode === "NETTING" && <Badge tone="info">NETTING</Badge>}
      </div>

      <div className="flex min-w-0 items-center gap-2 md:ml-auto md:gap-3">
        {a ? (
          <>
            <Badge tone={a.type.startsWith("DEMO") ? "info" : "good"}>{a.type}</Badge>
            <div className="relative min-w-[170px] max-w-[210px] flex-1 md:flex-none">
              <select
                ref={accountSelectRef}
                aria-label="Select trading account"
                title="Select trading account"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="mono-tab h-8 w-full appearance-none rounded border border-line bg-ink-700 py-1 pl-2 pr-6 text-xs md:text-sm focus:outline-none touch-friendly"
              >
                {accounts.map((ac) => (
                  <option key={ac.id} value={ac.id}>
                    {ac.id} · {ac.currency} · {ac.leverage}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 top-1.5 h-3 w-3 text-fgdim" />
            </div>
            <span className="hide-mobile mono-tab text-xs text-fgdim md:text-sm">Eq: ${a.equity.toLocaleString()}</span>
          </>
        ) : (
          <span className="text-xs text-fgdim md:text-sm">No accounts</span>
        )}
      </div>

      <div
        onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette"))}
        className="order-last hidden h-8 min-w-[260px] flex-1 cursor-text items-center gap-3 rounded border border-line bg-ink-700 px-2 md:order-none md:mx-2 md:flex md:max-w-[460px]"
      >
        <Sparkles className="h-3.5 w-3.5 text-brand-400" />
        <input
          readOnly
          onFocus={() => window.dispatchEvent(new CustomEvent("open-command-palette"))}
          placeholder="Ask the AI Help Assistant — platform, account, funds questions…"
          className="flex-1 bg-transparent text-xs placeholder:text-fgdim/70 focus:outline-none"
        />
        <kbd className="rounded border border-line bg-ink-800 px-1 text-2xs text-fgdim">⌘K</kbd>
      </div>
      <button onClick={() => setHelpOpen(true)} title="Open AI Help" aria-label="Open AI Help" className="flex items-center gap-1 rounded-md px-2 py-1.5 text-fgdim hover:bg-ink-700 hover:text-fg md:hidden">
        <Sparkles className="h-3.5 w-3.5 text-brand-400" />
      </button>
      <button onClick={() => setHelpOpen(true)} className="hidden items-center gap-1 rounded-md border border-brand-500/30 bg-brand-500/10 px-2 py-1.5 text-xs text-brand-300 hover:bg-brand-500/20 md:flex">
        <Sparkles className="h-3.5 w-3.5" /> AI Help
      </button>

      <button onClick={() => router.push("/")} className="hidden items-center gap-1 rounded-md px-2 py-1.5 text-xs text-fgdim hover:bg-ink-700 hover:text-fg md:flex md:text-sm">
        <Wifi className="h-3.5 w-3.5 text-good" /> Live
      </button>
      <button onClick={() => { window.dispatchEvent(new CustomEvent("open-bottom-tab", { detail: "Notices" })); router.push("/accounts/notices"); }} className="relative flex items-center gap-1 rounded-md px-2 py-1.5 text-fgdim hover:bg-ink-700 hover:text-fg">
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-bad px-1 text-2xs text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      <button onClick={() => router.push("/support")} className="hide-mobile flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-fgdim hover:bg-ink-700 hover:text-fg md:text-sm">
        <LifeBuoy className="h-3.5 w-3.5" /> Support
      </button>
      <button onClick={() => router.push("/settings/security")} className="hide-mobile flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-fgdim hover:bg-ink-700 hover:text-fg md:text-sm">
        <Lock className="h-3.5 w-3.5" /> Security
      </button>
      <button title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggle} className="relative rounded border border-line bg-ink-800 p-1.5 hover:bg-ink-700">
        {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={() => router.push("/settings/profile")}
        title="Open profile"
        className="hidden items-center gap-2 rounded-md px-1.5 py-1 hover:bg-ink-700 md:flex"
      >
        <div className="h-7 w-7 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-center text-2xs font-semibold leading-7 text-white shadow-[0_0_14px_rgba(62,167,255,0.2)]">
          {getInitials(user?.name, user?.email)}
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm text-fg">{getDisplayName(user?.name, user?.email)}</span>
          <span className="text-2xs text-fgdim">{getRoleLabel(user?.role)}</span>
        </div>
      </button>
    </header>
  );
}
