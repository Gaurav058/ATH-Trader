"use client";
import { Bell, Search, ShieldCheck, Activity, ChevronDown, Sun, Moon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useShell } from "./shell-context";
import { useTheme } from "@/components/theme-provider";
import { useSession } from "@/lib/session";
import { useState, useEffect, useMemo } from "react";

interface BrandingConfig {
  name: string;
  subtitle: string;
  logoUrl: string;
}

export function UtilityHeader() {
  const { role, setRole, env } = useShell();
  const { theme, toggle } = useTheme();
  const { user, status } = useSession();
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [branding, setBranding] = useState<BrandingConfig>({
    name: "AVORA CAPITAL",
    subtitle: "Broker Terminal",
    logoUrl: "",
  });

  // Tenant label: prefer human-readable Tenant.name, fall back to tenantId,
  // then to "—" when unauthenticated / loading. Avoids the hardcoded
  // `aeronex-prime-01` placeholder that earlier shipped to prod.
  const tenantLabel = useMemo(() => {
    if (status === "loading") return "…";
    if (!user) return "—";
    const name = user.tenant?.name?.trim();
    return name || user.tenantId || "—";
  }, [user, status]);

  // User label + avatar initials from the live session. Falls back to the
  // email local-part when display name is missing.
  const { userLabel, userInitials } = useMemo(() => {
    if (!user) return { userLabel: "—", userInitials: "··" };
    const label = (user.name && user.name.trim()) || user.email.split("@")[0];
    const initials = label
      .split(/[.\s_-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || label.slice(0, 2).toUpperCase();
    return { userLabel: label, userInitials: initials };
  }, [user]);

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
    <header className="flex min-h-[56px] items-center gap-3 border-b border-line bg-gradient-to-r from-ink-900 via-ink-800 to-ink-900 px-4 py-2 text-sm shadow-panel">
      <div className="flex items-center gap-3">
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
        <span className="text-base font-semibold tracking-[0.04em] text-fg">{branding.name}</span>
        <span className="hidden text-fgdim md:inline">·</span>
        <span className="hidden rounded border border-line/70 bg-ink-700/70 px-1.5 py-0.5 text-xs text-fgdim md:inline">{branding.subtitle}</span>
      </div>

      <Badge tone={env === "LIVE" ? "bad" : env === "DEMO" ? "info" : "warn"}>{env}</Badge>
      <span className="text-fgdim">Tenant:</span>
      <span className="font-mono text-fg" title={user?.tenantId ?? undefined}>{tenantLabel}</span>

      <div className="mx-2 flex h-8 flex-1 items-center gap-2 rounded border border-line bg-ink-700 px-2">
        <Search className="h-3.5 w-3.5 text-fgdim" />
        <input
          placeholder="Command or search — accounts, trades, clients, actions…"
          className="flex-1 bg-transparent text-sm text-fg placeholder:text-fgdim/70 focus:outline-none"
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
          {userInitials}
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-fg" title={user?.email ?? undefined}>{userLabel}</span>
          <span className="text-2xs text-fgdim">{user?.role ?? role}</span>
        </div>
      </div>
    </header>
  );
}
