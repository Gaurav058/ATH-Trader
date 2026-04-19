"use client";
import { Bell, Search, LifeBuoy, Sparkles, Wifi, ChevronDown, Lock, Sun, Moon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "./shell-context";
import { useTheme } from "@/components/theme-provider";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import type { Account as ApiAccount } from "@/lib/api-types";
import type { Account } from "@/types";
import React from "react";

interface BrandingConfig {
  name: string;
  subtitle: string;
  logoUrl: string;
}

export function UtilityHeader() {
  const { account, setAccount, setHelpOpen, oneClickTrading, positionMode } = useShell();
  const { theme, toggle } = useTheme();
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const accounts: Account[] = apiAccounts ? apiAccounts.map(toAccount) : [];

  const a = accounts.find((x) => x.id === account) ?? accounts[0] ?? null;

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

  return (
    <header className="flex items-center gap-3 border-b border-line bg-ink-900 py-2.5 px-4 text-xs">
      <div className="flex items-center gap-3">
        {branding.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={branding.name}
            className="h-5 w-5 rounded-sm object-contain"
          />
        ) : (
          <div className="h-4 w-4 rounded-sm bg-gradient-to-br from-brand-400 to-brand-600" />
        )}
        <span className="font-semibold tracking-wide">{branding.name}</span>
        <span className="text-fgdim">·</span>
        <span className="text-fgdim">{branding.subtitle}</span>
        {oneClickTrading && <Badge tone="brand">1-CLICK</Badge>}
        {positionMode === "NETTING" && <Badge tone="info">NETTING</Badge>}
      </div>

      <div className="flex items-center gap-3">
        {a ? (
          <>
            <Badge tone={a.type.startsWith("DEMO") ? "info" : "good"}>{a.type}</Badge>
            <div className="relative">
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="mono-tab appearance-none rounded border border-line bg-ink-700 py-1 pl-2 pr-6 text-xs focus:outline-none touch-friendly"
              >
                {accounts.map((ac) => (
                  <option key={ac.id} value={ac.id}>
                    {ac.id} · {ac.currency} · {ac.leverage}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 top-1.5 h-3 w-3 text-fgdim" />
            </div>
            <span className="hide-mobile mono-tab text-fgdim">Eq: ${a.equity.toLocaleString()}</span>
          </>
        ) : (
          <span className="text-fgdim">No accounts</span>
        )}
      </div>

      <div
        onClick={() => setHelpOpen(true)}
        className="mx-3 hidden md:flex h-6 flex-1 cursor-text items-center gap-3 rounded border border-line bg-ink-700 px-2"
      >
        <Sparkles className="h-3.5 w-3.5 text-brand-400" />
        <input
          placeholder="Ask the AI Help Assistant — platform, account, funds questions…"
          className="flex-1 bg-transparent text-xs placeholder:text-fgdim/70 focus:outline-none"
        />
        <kbd className="rounded border border-line bg-ink-800 px-1 text-2xs text-fgdim">⌘K</kbd>
      </div>
      <button onClick={() => setHelpOpen(true)} className="md:hidden flex items-center gap-1 text-fgdim hover:text-fg">
        <Sparkles className="h-3.5 w-3.5 text-brand-400" />
      </button>

      <button className="flex items-center gap-1 text-fgdim hover:text-fg">
        <Wifi className="h-3.5 w-3.5 text-good" /> Live
      </button>
      <button className="relative flex items-center gap-1 text-fgdim hover:text-fg">
        <Bell className="h-3.5 w-3.5" />
        <span className="absolute -right-1 -top-1 rounded-full bg-bad px-1 text-2xs text-white">2</span>
      </button>
      <button className="hide-mobile flex items-center gap-1 text-fgdim hover:text-fg">
        <LifeBuoy className="h-3.5 w-3.5" /> Support
      </button>
      <button className="hide-mobile flex items-center gap-1 text-fgdim hover:text-fg">
        <Lock className="h-3.5 w-3.5" /> Security
      </button>
      <button title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggle} className="relative rounded border border-line bg-ink-800 p-1 hover:bg-ink-700">
        {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </button>

      <div className="flex items-center gap-3">
        <div className="h-6 w-6 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-center text-2xs font-semibold leading-6 text-white">
          AM
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-fg">Arjun M.</span>
          <span className="text-2xs text-fgdim">Premium client</span>
        </div>
      </div>
    </header>
  );
}
