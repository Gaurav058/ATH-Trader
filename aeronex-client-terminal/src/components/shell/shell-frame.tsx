"use client";
/**
 * ShellFrame — conditionally renders the full shell (header/sidebar/drawers)
 * only for authenticated app pages. Auth pages (/login, /register, /change-password)
 * render as full-screen overlays without the shell background.
 * Full-screen routes (/terminal) render their own chrome — bypass shell entirely.
 */
import { usePathname } from "next/navigation";
import { UtilityHeader } from "./utility-header";
import { CommandMenu } from "./command-menu";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { AIHelpDrawer } from "./ai-help-drawer";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";

const AUTH_PATHS = ["/login", "/register", "/change-password"];
const FULLSCREEN_PATHS = ["/terminal"];

export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (AUTH_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  if (FULLSCREEN_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      <div className="grid h-screen grid-rows-shell">
        <UtilityHeader />
        <CommandMenu />
        <div className="flex min-h-0 overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-hidden" style={{ background: "var(--bg-0)" }}>
            <PanelErrorBoundary label="Workspace">{children}</PanelErrorBoundary>
          </main>
          <AIHelpDrawer />
        </div>
      </div>
      <CommandPalette />
    </>
  );
}