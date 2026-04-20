"use client";
import * as React from "react";
import type { Environment, RoleMode } from "@/types";

export type NavMode = "collapsed" | "compact" | "standard" | "wide";
const NAV_STORAGE_KEY = "aeronex.broker.navMode";
const NAV_WIDTHS: Record<NavMode, number> = {
  collapsed: 56,
  compact: 160,
  standard: 240,
  wide: 320,
};
export { NAV_WIDTHS };

type Ctx = {
  role: RoleMode;
  setRole: (r: RoleMode) => void;
  env: Environment;
  setEnv: (e: Environment) => void;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  drawerEntity: { kind: string; id: string; title: string } | null;
  setDrawerEntity: (e: Ctx["drawerEntity"]) => void;
  navMode: NavMode;
  setNavMode: (m: NavMode) => void;
  cycleNavMode: () => void;
};

const ShellCtx = React.createContext<Ctx | null>(null);

function readNavMode(): NavMode {
  if (typeof window === "undefined") return "standard";
  const v = localStorage.getItem(NAV_STORAGE_KEY);
  if (v === "collapsed" || v === "compact" || v === "standard" || v === "wide") return v;
  return "standard";
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = React.useState<RoleMode>("Admin");
  const [env, setEnv] = React.useState<Environment>("LIVE");
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [drawerEntity, setDrawerEntity] = React.useState<Ctx["drawerEntity"]>(null);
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

  return (
    <ShellCtx.Provider
      value={{ role, setRole, env, setEnv, drawerOpen, setDrawerOpen, drawerEntity, setDrawerEntity, navMode, setNavMode, cycleNavMode }}
    >
      {children}
    </ShellCtx.Provider>
  );
}

export function useShell() {
  const v = React.useContext(ShellCtx);
  if (!v) throw new Error("ShellProvider missing");
  return v;
}
