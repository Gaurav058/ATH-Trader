"use client";
/**
 * ShellFrame — conditionally renders the full shell (header/sidebar/drawers)
 * only for authenticated app pages. Auth pages (/login, /register, /change-password)
 * render as full-screen overlays without the shell background.
 * Fullscreen routes (/terminal) render as dedicated workspaces without the main shell layer.
 */
import { usePathname } from "next/navigation";
import { UtilityHeader } from "./utility-header";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { AIHelpDrawer } from "./ai-help-drawer";
import { PanelErrorBoundary } from "@/components/ui/error-boundary";

const AUTH_PATHS = ["/login", "/register", "/change-password"];
const FULLSCREEN_PATHS = ["/terminal"];

export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuth = AUTH_PATHS.includes(pathname);
  const isFullscreen = FULLSCREEN_PATHS.includes(pathname);

  if (isAuth || isFullscreen) {
    // Auth pages and fullscreen routes render without shell chrome
    return <>{children}</>;
  }

  return (
    <>
      <div className="grid h-screen grid-rows-shell">
        <UtilityHeader />
        <div className="flex min-h-0 overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-hidden bg-ink-900">
            <PanelErrorBoundary label="Workspace">{children}</PanelErrorBoundary>
          </main>
          <AIHelpDrawer />
        </div>
      </div>
      <CommandPalette />
    </>
  );
}
