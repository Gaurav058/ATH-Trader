import type { Metadata } from "next";
import "./globals.css";
import { ShellProvider } from "@/components/shell/shell-context";
import { UtilityHeader } from "@/components/shell/utility-header";
import { CommandMenu } from "@/components/shell/command-menu";
import { Sidebar } from "@/components/shell/sidebar";
import { RightDrawer } from "@/components/shell/right-drawer";
import { CommandPalette } from "@/components/shell/command-palette";
import { SessionProvider } from "@/lib/session";
import { RealmGuard } from "@/components/auth/realm-guard";
import { FeatureProvider } from "@/lib/features";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "AeroNex InfraOS",
  description: "Provider control plane for the AeroNex broker technology ecosystem.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="h-screen overflow-hidden bg-ink-900 text-fg antialiased">
        <SessionProvider>
          <ThemeProvider>
            <ShellProvider>
              <RealmGuard>
                <FeatureProvider>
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
                </FeatureProvider>
              </RealmGuard>
            </ShellProvider>
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
