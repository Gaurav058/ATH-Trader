"use client";
/**
 * MobileNavDrawer — Patch 24 (M7 part 2)
 *
 * Slide-over navigation for screens < `md`. Mirrors the desktop Sidebar
 * items but opens as a full-height left drawer with a backdrop. Closes
 * on:
 *   - tap on the backdrop
 *   - tap on any nav item (after navigation)
 *   - Escape key
 *   - window resize to ≥ md (desktop sidebar reappears)
 *
 * The drawer is mounted from ShellFrame and reads/writes
 * `mobileNavOpen` from ShellContext. On desktop it returns null.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { NAV, isNavItemActive } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useFeatureMap } from "@/lib/features";
import { useShell } from "./shell-context";

export function MobileNavDrawer() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const features = useFeatureMap();
  const { mobileNavOpen, setMobileNavOpen } = useShell();

  const visibleNav = React.useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !(item.featureKey && features?.map?.[item.featureKey] === "HIDDEN")
        ),
      })).filter((group) => group.items.length > 0),
    [features]
  );

  // Escape to close.
  React.useEffect(() => {
    if (!mobileNavOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mobileNavOpen, setMobileNavOpen]);

  // Close on resize up to desktop.
  React.useEffect(() => {
    const handler = () => {
      if (window.innerWidth >= 768) setMobileNavOpen(false);
    };
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, [setMobileNavOpen]);

  // Lock body scroll while open.
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = mobileNavOpen ? "hidden" : prev;
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  // md:hidden on the root so the drawer is dead code on desktop.
  return (
    <div
      className={cn(
        "fixed inset-0 z-50 md:hidden",
        mobileNavOpen ? "pointer-events-auto" : "pointer-events-none"
      )}
      aria-hidden={!mobileNavOpen}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close navigation"
        onClick={() => setMobileNavOpen(false)}
        className={cn(
          "absolute inset-0 bg-black/60 transition-opacity duration-200",
          mobileNavOpen ? "opacity-100" : "opacity-0"
        )}
      />
      {/* Panel */}
      <aside
        className={cn(
          "portal-sidebar-surface absolute inset-y-0 left-0 w-[280px] max-w-[85vw] border-r border-line",
          "flex flex-col gap-2 overflow-y-auto py-3 text-sm shadow-xl",
          "transition-transform duration-200 ease-in-out",
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Main navigation"
      >
        <div className="flex items-center justify-between px-3 pb-2">
          <span className="text-2xs uppercase tracking-widest text-fgdim">Menu</span>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1.5 text-fgdim hover:text-fg hover:bg-ink-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex flex-col gap-3 px-2">
          {visibleNav.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              {group.title && (
                <div className="px-2.5 py-1 text-2xs uppercase tracking-widest text-fgdim">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item, pathname, searchParams);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      "sidebar-nav-item group flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2.5",
                      active ? "sidebar-nav-item-active" : "sidebar-nav-item-idle"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-brand-400" : "sidebar-nav-icon"
                      )}
                    />
                    <span className="flex-1 truncate text-sm">{item.label}</span>
                    {item.badge && (
                      <span className="rounded bg-brand-500/20 px-1.5 py-0.5 text-2xs text-brand-400">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </div>
  );
}
