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
  title: "AVORA CAPITAL · InfraOS",
  description: "Provider control plane for the AVORA CAPITAL trading ecosystem.",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="h-screen overflow-hidden bg-ink-900 text-fg antialiased">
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
