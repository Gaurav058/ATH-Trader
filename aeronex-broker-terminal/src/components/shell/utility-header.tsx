"use client";
import { Bell, Search, ShieldCheck, Activity, ChevronDown, Sun, Moon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "./shell-context";
import { useTheme } from "@/components/theme-provider";
import { useState, useEffect } from "react";

interface BrandingConfig {
  name: string;
  subtitle: string;
  logoUrl: string;
}

export function UtilityHeader() {
  const { role, setRole, env } = useShell();
  const { theme, toggle } = useTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [branding, setBranding] = useState<BrandingConfig>({
    name: "AeroNex",
    subtitle: "Broker Terminal",
    logoUrl: "",
  });

  useEffect(() => {
    // Fetch branding from backend API (persisted per tenant), fall back to localStorage then defaults
    fetch("/api/config/branding", { credentials: "include" })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.name) {
          setBranding({ name: data.name, subtitle: data.subtitle || "Broker Terminal", logoUrl: data.logoUrl || "" });
        } else {
          // Fallback to localStorage for backward compatibility during migration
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

  const handleSearch = async (query: string) => {
    if (!query.trim()) return;
    setIsSearching(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (response.ok) {
        const results = await response.json();
        console.log("Search results:", results);
      }
    } catch (e) {
      console.error("Search failed:", e);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSearch(searchQuery);
    }
  };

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
      </div>

      <Badge tone={env === "LIVE" ? "bad" : env === "DEMO" ? "info" : "warn"}>{env}</Badge>
      <span className="text-fgdim">Tenant:</span>
      <span className="font-mono text-fg">aeronex-prime-01</span>

      <div className="mx-3 flex h-6 flex-1 items-center gap-2 rounded border border-line bg-ink-700 px-2">
        <Search className="h-3.5 w-3.5 text-fgdim" />
        <input
          placeholder="Command or search — accounts, trades, clients, actions…"
          className="flex-1 bg-transparent text-xs text-fg placeholder:text-fgdim/70 focus:outline-none"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          disabled={isSearching}
        />
        <kbd className="rounded border border-line bg-ink-800 px-1 text-2xs text-fgdim">⌘K</kbd>
      </div>

      <button className="flex items-center gap-1 text-fgdim hover:text-fg">
        <Activity className="h-3.5 w-3.5 text-good" />
        <span>Health</span>
      </button>
      <button className="relative flex items-center gap-1 text-fgdim hover:text-fg">
        <Bell className="h-3.5 w-3.5" />
        <span className="absolute -right-1 -top-1 rounded-full bg-bad px-1 text-2xs text-white">5</span>
      </button>
      <button title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggle} className="relative rounded border border-line bg-ink-800 p-1 hover:bg-ink-700">
        {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </button>

      <button
        onClick={() => setRole(role === "Admin" ? "Manager" : "Admin")}
        className="flex items-center gap-1 rounded border border-line bg-ink-700 px-2 py-1 text-2xs uppercase tracking-wider text-fg hover:bg-ink-600"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-brand-400" />
        {role} Mode
        <ChevronDown className="h-3 w-3 text-fgdim" />
      </button>

      <div className="flex items-center gap-2">
        <div className="h-6 w-6 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-center text-2xs font-semibold leading-6 text-white">
          AT
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-fg">admin.arya</span>
          <span className="text-2xs text-fgdim">{role}</span>
        </div>
      </div>
    </header>
  );
}
