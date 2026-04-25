"use client";
import { usePathname } from "next/navigation";
import { UtilityHeader } from "./utility-header";
import { CommandMenu } from "./command-menu";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { RightDrawer } from "./right-drawer";

const AUTH_PATHS = ["/login", "/change-password"];

export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuth = AUTH_PATHS.includes(pathname);

  if (isAuth) return <>{children}</>;

  return (
    <>
      <div className="grid h-full grid-rows-shell">
        <UtilityHeader />
        <CommandMenu />
        <div className="flex min-h-0 overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-auto">{children}</main>
          <RightDrawer />
        </div>
      </div>
      <CommandPalette />
    </>
  );
}
