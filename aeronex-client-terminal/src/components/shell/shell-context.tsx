"use client";
import * as React from "react";
import { apiGet } from "@/lib/api-client";

export type NavMode = "collapsed" | "compact" | "standard" | "wide";
const NAV_STORAGE_KEY = "aeronex.client.navMode";
const ONE_CLICK_STORAGE_KEY = "aeronex.client.oneClickTrading";
const NAV_WIDTHS: Record<NavMode, number> = {
  collapsed: 56,
  compact: 160,
  standard: 240,
  wide: 320,
};
export { NAV_WIDTHS };

type Ctx = {
  account: string;
  setAccount: (v: string) => void;
  activeSymbol: string;
  setActiveSymbol: (v: string) => void;
  timeframe: "M1" | "M5" | "M15" | "H1" | "H4" | "D1" | "W1";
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
};

const C = React.createContext<Ctx | null>(null);

function readNavMode(): NavMode {
  if (typeof window === "undefined") return "standard";
  const v = localStorage.getItem(NAV_STORAGE_KEY);
  if (v === "collapsed" || v === "compact" || v === "standard" || v === "wide") return v;
  return "standard";
}

function readOneClickTrading(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(ONE_CLICK_STORAGE_KEY) === "1";
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = React.useState("");
  const [activeSymbol, setActiveSymbol] = React.useState("XAUUSD");
  const [timeframe, setTimeframe] = React.useState<Ctx["timeframe"]>("H1");
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [oneClickTrading, setOneClickTrading] = React.useState<boolean>(readOneClickTrading);
  // positionMode is broker-controlled — read from account config, default HEDGING
  const [positionMode, setPositionModeInternal] = React.useState<
    "HEDGING" | "NETTING"
  >("HEDGING");
  const [navMode, setNavModeState] = React.useState<NavMode>(readNavMode);

  const setNavMode = React.useCallback((m: NavMode) => {
    setNavModeState(m);
    localStorage.setItem(NAV_STORAGE_KEY, m);
  }, []);

  const cycleNavMode = React.useCallback(() => {
    const order: NavMode[] = ["collapsed", "compact", "standard", "wide"];
    setNavModeState((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      localStorage.setItem(NAV_STORAGE_KEY, next);
      return next;
    });
  }, []);

  // Fetch positionMode from the selected account's broker configuration
  React.useEffect(() => {
    if (!account) return;
    apiGet<{ positionMode?: string }>(`/api/accounts/${account}`)
      .then((data) => {
        if (
          data?.positionMode === "NETTING" ||
          data?.positionMode === "HEDGING"
        ) {
          setPositionModeInternal(data.positionMode);
        }
      })
      .catch(() => {
        /* keep default */
      });
  }, [account]);

  React.useEffect(() => {
    localStorage.setItem(ONE_CLICK_STORAGE_KEY, oneClickTrading ? "1" : "0");
  }, [oneClickTrading]);

  return (
    <C.Provider
      value={{
        account,
        setAccount,
        activeSymbol,
        setActiveSymbol,
        timeframe,
        setTimeframe,
        helpOpen,
        setHelpOpen,
        oneClickTrading,
        setOneClickTrading,
        positionMode,
        navMode,
        setNavMode,
        cycleNavMode,
      }}
    >
      {children}
    </C.Provider>
  );
}
export function useShell() {
  const v = React.useContext(C);
  if (!v) throw new Error("ShellProvider missing");
  return v;
}
