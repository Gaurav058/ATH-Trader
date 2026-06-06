"use client";
import * as React from "react";

// Mirror of the feature provider's helper — keep in sync. The shell's
// account/positionMode fetches should not fire on public routes for the
// same reasons (401 noise, no functional benefit).
function isPublicRoute(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password")
  );
}
import { apiGet } from "@/lib/api-client";

export type NavMode = "collapsed" | "compact" | "standard" | "wide";
const NAV_STORAGE_KEY = "aeronex.client.navMode";
const ACCOUNT_STORAGE_KEY = "aeronex.client.account";
const NAV_WIDTHS: Record<NavMode, number> = {
  collapsed: 56,
  compact: 160,
  standard: 220,
  wide: 300,
};
export { NAV_WIDTHS };

type Ctx = {
  account: string;
  setAccount: (v: string) => void;
  activeSymbol: string;
  setActiveSymbol: (v: string) => void;
  timeframe: "M1"|"M5"|"M15"|"H1"|"H4"|"D1"|"W1";
  setTimeframe: (v: Ctx["timeframe"]) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  oneClickTrading: boolean;
  setOneClickTrading: (v: boolean) => void;
  /** Read-only — set by broker, not changeable by client */
  positionMode: "HEDGING" | "NETTING";
  navMode: NavMode;
  setNavMode: (m: NavMode) => void;
  cycleNavMode: () => void;
  /**
   * Patch 24 (M7 part 2) — mobile slide-over nav. Desktop ignores this.
   * The hamburger button in UtilityHeader toggles it; MobileNavDrawer reads it.
   */
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;
};

const C = React.createContext<Ctx | null>(null);

function readNavMode(): NavMode {
  if (typeof window === "undefined") return "standard";
  const v = localStorage.getItem(NAV_STORAGE_KEY);
  if (v === "collapsed" || v === "compact" || v === "standard" || v === "wide") return v;
  return "standard";
}

function readAccount(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(ACCOUNT_STORAGE_KEY) ?? "";
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccountState] = React.useState(readAccount);
  const [activeSymbol, setActiveSymbol] = React.useState("XAUUSD");
  const [timeframe, setTimeframe] = React.useState<Ctx["timeframe"]>("H1");
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [oneClickTrading, setOneClickTrading] = React.useState(false);
  // positionMode is broker-controlled — read from account config, default HEDGING
  const [positionMode, setPositionModeInternal] = React.useState<"HEDGING" | "NETTING">("HEDGING");
  const [navMode, setNavModeState] = React.useState<NavMode>(readNavMode);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  const setNavMode = React.useCallback((m: NavMode) => {
    setNavModeState(m);
    localStorage.setItem(NAV_STORAGE_KEY, m);
  }, []);

  const setAccount = React.useCallback((v: string) => {
    setAccountState(v);
    localStorage.setItem(ACCOUNT_STORAGE_KEY, v);
  }, []);

  const cycleNavMode = React.useCallback(() => {
    const order: NavMode[] = ["collapsed", "compact", "standard", "wide"];
    setNavModeState((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      localStorage.setItem(NAV_STORAGE_KEY, next);
      return next;
    });
  }, []);

  // Resolve an initial valid account from API list to avoid stale/hardcoded IDs.
  React.useEffect(() => {
    if (typeof window !== "undefined" && isPublicRoute(window.location.pathname)) return;
    apiGet<Array<{ id: string }>>("/api/accounts")
      .then((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return;
        const list = rows.filter((x): x is { id: string } => typeof x?.id === "string" && x.id.length > 0);
        if (list.length === 0) return;
        const exists = account && list.some((x) => x.id === account);
        if (!exists) setAccount(list[0].id);
      })
      .catch(() => {
        // Keep current selection if account lookup fails.
      });
  }, [account, setAccount]);

  // Fetch positionMode from the selected account's broker configuration
  React.useEffect(() => {
    if (!account) return;
    if (typeof window !== "undefined" && isPublicRoute(window.location.pathname)) return;
    apiGet<{ positionMode?: "NETTING" | "HEDGING" }>(`/api/accounts/${account}`)
      .then((data) => {
        if (data?.positionMode === "NETTING" || data?.positionMode === "HEDGING") {
          setPositionModeInternal(data.positionMode);
        }
      })
      .catch(() => { /* keep default */ });
  }, [account]);

  return (
    <C.Provider value={{ account, setAccount, activeSymbol, setActiveSymbol, timeframe, setTimeframe, helpOpen, setHelpOpen, oneClickTrading, setOneClickTrading, positionMode, navMode, setNavMode, cycleNavMode, mobileNavOpen, setMobileNavOpen }}>
      {children}
    </C.Provider>
  );
}
export function useShell() {
  const v = React.useContext(C);
  if (!v) throw new Error("ShellProvider missing");
  return v;
}
