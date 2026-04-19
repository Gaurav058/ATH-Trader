"use client";
import * as React from "react";
import type { Environment, RoleMode } from "@/types";

type Ctx = {
  role: RoleMode;
  setRole: (r: RoleMode) => void;
  env: Environment;
  setEnv: (e: Environment) => void;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  drawerEntity: { kind: string; id: string; title: string } | null;
  setDrawerEntity: (e: Ctx["drawerEntity"]) => void;
};

const ShellCtx = React.createContext<Ctx | null>(null);

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = React.useState<RoleMode>("Admin");
  const [env, setEnv] = React.useState<Environment>("LIVE");
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [drawerEntity, setDrawerEntity] = React.useState<Ctx["drawerEntity"]>(null);
  return (
    <ShellCtx.Provider
      value={{ role, setRole, env, setEnv, drawerOpen, setDrawerOpen, drawerEntity, setDrawerEntity }}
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
