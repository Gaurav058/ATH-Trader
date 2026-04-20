"use client";
/**
 * ShellFrame — conditionally renders the full shell (header/sidebar/drawers)
 * only for authenticated app pages. Auth pages (/login, /register, /change-password)
 * render as full-screen overlays without the shell background.
 *
 * Terminal layout (design v2):
 *   TopBar (44px) | MenuBar (26px) | Toolbar (40px)
 *   ─────────────────────────────────────────────────
 *   Quotes (240px) │ Chart + Strip + Blotter (1fr)
 *   ─────────────────────────────────────────────────
 *   StatusBar (22px)
 */
import { usePathname } from "next/navigation";
import { UtilityHeader } from "./utility-header";
import { CommandMenu } from "./command-menu";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { AIHelpDrawer } from "./ai-help-drawer";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";

const AUTH_PATHS = ["/login", "/register", "/change-password"];

export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuth = AUTH_PATHS.includes(pathname);

  if (isAuth) {
    return <>{children}</>;
  }

  // Terminal workspace uses full-screen grid layout (no sidebar)
  const isTerminal = pathname === "/";

  if (isTerminal) {
    return (
      <>
        <div className="grid h-screen" style={{ gridTemplateRows: "44px 26px 40px 1fr 22px" }}>
          <UtilityHeader />
          <CommandMenu />
          <PanelErrorBoundary label="Workspace">
            {children}
          </PanelErrorBoundary>
        </div>
        <CommandPalette />
      </>
    );
  }

  // Non-terminal pages keep the sidebar layout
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
