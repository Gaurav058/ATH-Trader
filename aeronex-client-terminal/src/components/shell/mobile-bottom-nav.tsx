"use client";
/**
 * MobileBottomNav — G9 (Phase 2D)
 *
 * Fixed bottom tab bar shown on screens below the `md` breakpoint. The
 * desktop client terminal hides the sidebar at narrow widths and relies on
 * the MobileNavDrawer for full navigation. The drawer is good for deep
 * routes but slow for primary moves (Trade → Positions → History), so this
 * bar pins the five most-used client destinations to the bottom edge.
 *
 * Constraints from the Phase 2D spec:
 *   - 5 items only — too many tabs makes the row unreadable on small phones
 *   - 44px minimum hit target (WCAG 2.1 AA tap-target rule)
 *   - safe-area-inset-bottom padding so it clears notched device home bars
 *   - md:hidden — dead code on desktop, the Sidebar takes over
 *   - Hidden on auth routes so /login etc. stay clean overlays
 *
 * The active state uses a startsWith match so deep links like
 * /positions/abc or /settings/profile still highlight the right tab.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LineChart, ListChecks, History, Wallet, UserCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";

type Item = {
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /**
   * activePrefixes: extra route prefixes that should highlight this tab.
   * Lets us collapse the deeper Funds sub-tree (deposit/withdraw/transfer)
   * under a single "Wallet" tab without showing five sub-tabs.
   */
  activePrefixes?: string[];
};

const ITEMS: Item[] = [
  // Trade is the primary destination — clients spend most of their session
  // on the chart-first /terminal workspace.
  { href: "/terminal",          label: "Trade",     Icon: LineChart },
  { href: "/positions",         label: "Positions", Icon: ListChecks },
  { href: "/history",           label: "History",   Icon: History },
  {
    href: "/funds/deposit",
    label: "Wallet",
    Icon: Wallet,
    activePrefixes: ["/funds", "/transactions"],
  },
  {
    href: "/settings/profile",
    label: "Profile",
    Icon: UserCircle2,
    activePrefixes: ["/settings", "/accounts"],
  },
];

const HIDDEN_PREFIXES = [
  "/login",
  "/register",
  "/change-password",
  "/forgot-password",
  "/reset-password",
];

function isActive(pathname: string, item: Item) {
  if (pathname === item.href) return true;
  if (pathname.startsWith(item.href + "/")) return true;
  for (const p of item.activePrefixes ?? []) {
    if (pathname === p) return true;
    if (pathname.startsWith(p + "/")) return true;
  }
  return false;
}

export function MobileBottomNav() {
  const pathname = usePathname() || "/";

  // Hide on auth pages so the bar doesn't overlap login overlays.
  for (const p of HIDDEN_PREFIXES) {
    if (pathname === p || pathname.startsWith(p + "/")) return null;
  }

  return (
    <nav
      className={cn(
        "fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5",
        "border-t border-line bg-ink-900/95 backdrop-blur md:hidden"
      )}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      {ITEMS.map(({ href, label, Icon, activePrefixes }) => {
        const active = isActive(pathname, { href, label, Icon, activePrefixes });
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] leading-none",
              "transition-colors",
              active ? "text-brand-400" : "text-fgdim hover:text-fg"
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
