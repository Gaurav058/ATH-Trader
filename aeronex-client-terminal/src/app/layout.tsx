import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ShellProvider } from "@/components/shell/shell-context";
import { ShellFrame } from "@/components/shell/shell-frame";
import { SessionProvider } from "@/lib/session";
import { RealmGuard } from "@/components/auth/realm-guard";
import { FeatureProvider } from "@/lib/features";
import { ThemeProvider } from "@/components/theme-provider";
import { DevBypassBanner } from "@/components/dev-bypass-banner";
import { SwRegister } from "@/components/sw-register";
import { MobileBottomNav } from "@/components/shell/mobile-bottom-nav";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "AVORA CAPITAL · Client Trading Terminal",
  description: "Institutional chart-first client trading terminal by AVORA CAPITAL.",
  // Patch 18 (M7) — PWA manifest reference. Manifest content is
  // served by src/app/manifest.ts at /manifest.webmanifest.
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AVORA CAPITAL",
  },
  // G8 (Phase 2D) — iOS Safari reads `apple-touch-icon` to render the
  // home-screen icon when a user picks "Add to Home Screen". 180×180 is
  // the canonical size (iOS auto-downscales for older devices). The
  // standard `icon` entries cover Android Chrome WebAPK install and the
  // browser tab favicon.
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

// Patch 18 (M7) — Theme + viewport. Next.js 15 splits these out of
// `metadata`. The theme-color is also surfaced by the PWA manifest.
export const viewport: Viewport = {
  themeColor: "#05070B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} dark`} suppressHydrationWarning>
      <body className="min-h-screen bg-ink-900 text-fg antialiased">
        <DevBypassBanner />
        <SwRegister />
        <SessionProvider>
          <ThemeProvider>
            <ShellProvider>
              <RealmGuard>
                <FeatureProvider>
                  <ShellFrame>{children}</ShellFrame>
                  {/* G9 (Phase 2D) — fixed bottom tab bar shown only on
                      screens below `md`. The component is self-gating:
                      it returns null on auth routes and uses md:hidden
                      to stay invisible on desktop. Mounted as a sibling
                      of ShellFrame so it overlays whatever route is
                      active, including the fullscreen /terminal. */}
                  <MobileBottomNav />
                </FeatureProvider>
              </RealmGuard>
            </ShellProvider>
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
