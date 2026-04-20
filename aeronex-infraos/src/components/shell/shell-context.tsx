"use client";
import * as React from "react";
import type { Environment } from "@/types";
import { ShellEnvContext } from "@/lib/shell-env";

export type NavMode = "collapsed" | "compact" | "standard" | "wide";
const NAV_STORAGE_KEY = "aeronex.infraos.navMode";
const NAV_WIDTHS: Record<NavMode, number> = {
  collapsed: 56,
  compact: 160,
  standard: 240,
  wide: 320,
};
export { NAV_WIDTHS };

type Role = "PROVIDER_ADMIN" | "SUPPORT" | "SECURITY" | "BILLING" | "READ_ONLY";

type DrawerEntity =
  | { kind: "tenant"; id: string }
  | { kind: "feed"; id: string }
  | { kind: "lp"; id: string }
  | { kind: "symbol"; code: string }
  | { kind: "ticket"; id: string }
  | { kind: "incident"; id: string }
  | null;

type ShellState = {
  env: Environment;
  setEnv: (e: Environment) => void;
  role: Role;
  setRole: (r: Role) => void;
  pinnedTenant: string | null;
  setPinnedTenant: (id: string | null) => void;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  drawerEntity: DrawerEntity;
  openEntity: (e: DrawerEntity) => void;
  cmdOpen: boolean;
  setCmdOpen: (v: boolean) => void;
  ribbonPinned: boolean;
  setRibbonPinned: (v: boolean) => void;
  navMode: NavMode;
  setNavMode: (m: NavMode) => void;
  cycleNavMode: () => void;
};

const Ctx = React.createContext<ShellState | null>(null);

function readNavMode(): NavMode {
  if (typeof window === "undefined") return "standard";
  const v = localStorage.getItem(NAV_STORAGE_KEY);
  if (v === "collapsed" || v === "compact" || v === "standard" || v === "wide") return v;
  return "standard";
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [env, setEnv] = React.useState<Environment>("PROD");
  const [role, setRole] = React.useState<Role>("PROVIDER_ADMIN");
  const [pinnedTenant, setPinnedTenant] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [drawerEntity, setDrawerEntity] = React.useState<DrawerEntity>(null);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [ribbonPinned, setRibbonPinned] = React.useState(false);
  const [navMode, setNavModeState] = React.useState<NavMode>(readNavMode);

  const openEntity = React.useCallback((e: DrawerEntity) => {
    setDrawerEntity(e);
    setDrawerOpen(Boolean(e));
  }, []);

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
    <ShellEnvContext.Provider value={env}>
      <Ctx.Provider value={{
        env, setEnv, role, setRole, pinnedTenant, setPinnedTenant,
        drawerOpen, setDrawerOpen, drawerEntity, openEntity, cmdOpen, setCmdOpen,
        ribbonPinned, setRibbonPinned, navMode, setNavMode, cycleNavMode,
      }}>
        {children}
      </Ctx.Provider>
    </ShellEnvContext.Provider>
  );
}

export function useShell() {
  const ctx = React.useContext(Ctx);
  if (!ctx) throw new Error("useShell must be used inside ShellProvider");
  return ctx;
}
