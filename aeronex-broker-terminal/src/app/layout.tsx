import type { Metadata } from "next";
import "./globals.css";
import { ShellProvider } from "@/components/shell/shell-context";
import { ShellFrame } from "@/components/shell/shell-frame";
import { SessionProvider } from "@/lib/session";
import { RealmGuard } from "@/components/auth/realm-guard";
import { FeatureProvider } from "@/lib/features";
import { ThemeProvider } from "@/components/theme-provider";
import { DevBypassBanner } from "@/components/dev-bypass-banner";

export const metadata: Metadata = {
  title: "AeroNex · Broker Terminal",
  description: "Unified broker admin and manager workstation",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-ink-900 text-fg antialiased">
        <DevBypassBanner />
        <SessionProvider>
          <ThemeProvider>
            <ShellProvider>
              <RealmGuard>
                <FeatureProvider>
                  <ShellFrame>{children}</ShellFrame>
                </FeatureProvider>
              </RealmGuard>
            </ShellProvider>
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
