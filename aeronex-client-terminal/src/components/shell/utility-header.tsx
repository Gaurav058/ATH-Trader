"use client";
import { Bell, LifeBuoy, Moon, Settings, Sun, Wallet } from "lucide-react";
import { useShell } from "./shell-context";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import { useSession } from "@/lib/session";
import { apiGet } from "@/lib/api-client";
import { firstValidAccountId, normalizeAccountRows, safeLabel } from "@/lib/account-options";
import { useTheme } from "@/components/theme-provider";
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
  const { account, setAccount } = useShell();
  const { theme, toggle: toggleTheme } = useTheme();
  const { user } = useSession();
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const { data: notices } = useApi<{ id: string; readAt?: string | null }[]>("/api/notices");
  const accounts: Account[] = React.useMemo(
    () => (apiAccounts ? apiAccounts.map(toAccount) : []),
    [apiAccounts]
  );
  const accountRows = React.useMemo(
    () => normalizeAccountRows(accounts, (ac) => ac.id, (ac) => [ac.currency, ac.type, ac.leverage]),
    [accounts]
  );
  const unreadCount = notices ? notices.filter((n) => !n.readAt).length : 0;
  const accountSelectRef = React.useRef<HTMLSelectElement | null>(null);

  const a = accounts.find((x) => x.id === account) ?? accounts[0] ?? null;

  const getInitials = (name: string | null | undefined, email: string | undefined): string => {
    if (name) {
      const parts = name.trim().split(/\s+/);
      if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return "U";
  };

  const getRoleLabel = (role: string | undefined): string => {
    if (!role) return "Client";
    const roleMap: Record<string, string> = { TRADER: "Trader", CLIENT_TRADER: "Trader", CLIENT_ADMIN: "Admin", CLIENT_SUPPORT: "Support" };
    return roleMap[role] || "Client";
  };

  const getDisplayName = (name: string | null | undefined, email: string | undefined): string => {
    if (name) return name.length > 20 ? name.slice(0, 17) + "..." : name;
    if (email) { const prefix = email.split("@")[0]; return prefix.length > 20 ? prefix.slice(0, 17) + "..." : prefix; }
    return "User";
  };

  React.useEffect(() => {
    if (accounts.length > 0 && !accounts.find((x) => x.id === account)) {
      const fallbackId = firstValidAccountId(accounts, (x) => x.id);
      if (fallbackId) setAccount(fallbackId);
    }
  }, [accounts, account, setAccount]);

  const [branding, setBranding] = React.useState<BrandingConfig>({ name: "ATH", subtitle: "Client Terminal", logoUrl: "" });

  React.useEffect(() => {
    apiGet<BrandingConfig>("/api/config/branding")
      .then(data => {
        if (data && data.name) setBranding({ name: data.name, subtitle: data.subtitle || "Client Terminal", logoUrl: data.logoUrl || "" });
        else { try { const stored = localStorage.getItem("aeronex.branding"); if (stored) setBranding(JSON.parse(stored)); } catch {} }
      })
      .catch(() => { try { const stored = localStorage.getItem("aeronex.branding"); if (stored) setBranding(JSON.parse(stored)); } catch {} });
  }, []);

  React.useEffect(() => {
    const onFocusAccountSwitcher = () => accountSelectRef.current?.focus();
    const onOpenLayoutPresets = () => router.push("/settings/preferences");
    window.addEventListener("focus-account-switcher", onFocusAccountSwitcher as EventListener);
    window.addEventListener("open-layout-presets", onOpenLayoutPresets as EventListener);
    return () => {
      window.removeEventListener("focus-account-switcher", onFocusAccountSwitcher as EventListener);
      window.removeEventListener("open-layout-presets", onOpenLayoutPresets as EventListener);
    };
  }, [router]);

  return (
    <header
      className="flex items-stretch gap-0 overflow-hidden border-b"
      style={{
        paddingLeft: 14,
        background: "var(--bg-0)",
        borderColor: "var(--line)",
      }}
    >
      {/* Brand */}
      <button
        data-testid="terminal-home-brand"
        onClick={() => router.push("/terminal")}
        className="mr-1 flex flex-shrink-0 items-center gap-2.5 pr-3 text-left"
        style={{ borderRight: "1px solid var(--line)" }}
        title="Go to Trading Terminal"
      >
        <div
          className="w-[22px] h-[22px] rounded-[5px] grid place-items-center text-xs font-extrabold"
          style={{
            background: "linear-gradient(135deg, var(--accent) 0%, oklch(0.62 0.18 30) 100%)",
            color: "var(--accent-fg)",
            boxShadow: "inset 0 -1px 0 rgb(0 0 0 / .25)",
          }}
        >
          A
        </div>
        <span className="text-[12.5px] font-bold tracking-[-0.01em]" style={{ color: "var(--fg-0)" }}>{branding.name}</span>
      </button>

      {/* Right side: equity + controls */}
      <div className="ml-auto flex items-center gap-2 flex-shrink-0 pr-2.5">
        {a && (
          <>
            <span className="pill env text-[11px]" style={{ height: 22, padding: "0 8px", fontSize: 11 }}>
              LIVE · {a.type.includes("STD") ? "STD" : a.type}
            </span>
            <div className="relative min-w-[150px]">
              <select
                ref={accountSelectRef}
                aria-label="Select trading account"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="pill h-[26px] w-full appearance-none pr-5 text-[12px] cursor-pointer"
                style={{ background: "var(--bg-2)", border: "1px solid var(--line)", color: "var(--fg-1)" }}
              >
                {accountRows.map((row) => (
                  <option key={row.key} value={row.value} disabled={!row.hasValidId}>
                    {row.displayId} · {safeLabel(row.account.currency, "USD")} · {safeLabel(row.account.leverage, "1:100")}
                  </option>
                ))}
              </select>
            </div>

            {/* Equity display */}
            <div className="hidden md:flex flex-col items-end leading-none gap-0.5">
              <span style={{ fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-3)" }}>Equity</span>
              <span className="font-mono text-[12.5px] font-semibold" style={{ color: "var(--fg-0)", fontVariantNumeric: "tabular-nums" }}>
                ${a.equity.toLocaleString()}
              </span>
            </div>
          </>
        )}

        {/* Icon buttons */}
        <button
          onClick={() => router.push("/funds/deposit")}
          className="w-7 h-7 grid place-items-center rounded-md cursor-pointer hover:opacity-80"
          style={{ color: "var(--fg-2)" }}
          title="Funds"
        >
          <Wallet size={14} />
        </button>
        <button
          onClick={() => router.push("/support/help")}
          className="w-7 h-7 grid place-items-center rounded-md cursor-pointer hover:opacity-80"
          style={{ color: "var(--fg-2)" }}
          title="Help & Support"
        >
          <LifeBuoy size={14} />
        </button>
        <button
          data-testid="theme-toggle"
          onClick={toggleTheme}
          className="w-7 h-7 grid place-items-center rounded-md cursor-pointer hover:opacity-80"
          style={{ color: "var(--fg-2)" }}
          title={theme === "dark" ? "Switch to soft light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          onClick={() => { window.dispatchEvent(new CustomEvent("open-bottom-tab", { detail: "Notices" })); router.push("/accounts/notices"); }}
          className="relative w-7 h-7 grid place-items-center rounded-md cursor-pointer"
          style={{ color: "var(--fg-2)" }}
          title="Notifications"
        >
          <Bell size={14} />
          {unreadCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 grid place-items-center rounded-full text-[9px] font-bold"
              style={{
                minWidth: 14, height: 14, padding: "0 3px",
                background: "var(--accent)", color: "var(--accent-fg)",
              }}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
        <button
          onClick={() => router.push("/settings")}
          className="w-7 h-7 grid place-items-center rounded-md cursor-pointer hover:opacity-80"
          style={{ color: "var(--fg-2)" }}
          title="Settings"
        >
          <Settings size={14} />
        </button>

        {/* Avatar */}
        <button
          onClick={() => router.push("/settings/profile")}
          className="hidden md:flex items-center gap-2 rounded-full py-0.5 px-1.5 pr-2"
          style={{ background: "var(--bg-2)", border: "1px solid var(--line)" }}
        >
          <div
            className="w-6 h-6 rounded-full grid place-items-center text-[10px] font-bold"
            style={{
              background: "linear-gradient(135deg, #2a3040, #151a22)",
              color: "var(--fg-1)",
            }}
          >
            {getInitials(user?.name, user?.email)}
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-semibold" style={{ color: "var(--fg-0)" }}>
              {getDisplayName(user?.name, user?.email)}
            </span>
            <span className="text-[10px]" style={{ color: "var(--fg-2)" }}>
              {getRoleLabel(user?.role)}
            </span>
          </div>
        </button>
      </div>
    </header>
  );
}
