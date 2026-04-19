import type { Metadata } from "next";
import "./globals.css";
import { ShellProvider } from "@/components/shell/shell-context";
import { UtilityHeader } from "@/components/shell/utility-header";
import { CommandMenu } from "@/components/shell/command-menu";
import { CommandPalette } from "@/components/shell/command-palette";
import { Sidebar } from "@/components/shell/sidebar";
import { AIHelpDrawer } from "@/components/shell/ai-help-drawer";
import { SessionProvider } from "@/lib/session";
import { RealmGuard } from "@/components/auth/realm-guard";
import { FeatureProvider } from "@/lib/features";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "AeroNex · Client Trading Terminal",
  description: "Premium chart-first client trading terminal",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-ink-900 text-fg antialiased">
        <SessionProvider>
          <ThemeProvider>
            <ShellProvider>
            <RealmGuard>
              <FeatureProvider>
              <div className="grid h-screen grid-rows-shell">
                <UtilityHeader />
                <CommandMenu />
                <div className="flex min-h-0 overflow-hidden">
                  <Sidebar />
                  <main className="flex-1 overflow-hidden bg-ink-900">{children}</main>
                  <AIHelpDrawer />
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
