"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useFeatureMap } from "@/lib/features";
import { useShell } from "./shell-context";

const SIDEBAR_WIDTH_CLASS = {
  collapsed: "w-[56px]",
  compact: "w-[160px]",
  standard: "w-[220px]",
  wide: "w-[300px]",
} as const;

export function Sidebar() {
  const pathname = usePathname();
  const features = useFeatureMap();
  const { navMode, setNavMode, cycleNavMode } = useShell();
  const isCollapsed = navMode === "collapsed";

  const visibleNav = React.useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) => !(item.featureKey && features?.map?.[item.featureKey] === "HIDDEN")),
      })).filter((group) => group.items.length > 0),
    [features]
  );
  const flatNav = React.useMemo(() => visibleNav.flatMap((group) => group.items), [visibleNav]);

  // Keyboard shortcut: Ctrl+B to toggle collapse
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "b") {
        e.preventDefault();
        setNavMode(isCollapsed ? "standard" : "collapsed");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isCollapsed, setNavMode]);

  return (
    <aside
      className={cn(
        "portal-sidebar-surface hidden md:flex shrink-0 overflow-y-auto overflow-x-hidden border-r border-line py-3 text-sm flex-col gap-2 transition-[width] duration-200 ease-in-out",
        SIDEBAR_WIDTH_CLASS[navMode]
      )}
    >
      {/* Collapse / expand toggle */}
      <div className={cn("flex items-center mb-1", isCollapsed ? "justify-center px-1" : "justify-end px-2")}>
        <button
          type="button"
          onClick={() => setNavMode(isCollapsed ? "standard" : "collapsed")}
          className="rounded p-1 text-fgdim hover:text-fg hover:bg-ink-700 transition-colors"
          title={isCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
        >
          {isCollapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
        {!isCollapsed && (
          <button
            type="button"
            onClick={cycleNavMode}
            className="ml-1 rounded px-1.5 py-0.5 text-2xs text-fgdim hover:text-fg hover:bg-ink-700 transition-colors uppercase tracking-wide"
            title={`Current: ${navMode} — Click to cycle`}
          >
            {navMode[0].toUpperCase()}
          </button>
        )}
      </div>

      {/* Collapsed mode — icon rail */}
      {isCollapsed ? (
        <div className="flex flex-col items-center gap-1 px-1">
          {flatNav.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-md transition-colors",
                  active
                    ? "bg-brand-500/10 text-brand-400 ring-1 ring-brand-500/40"
                    : "text-fgdim hover:bg-ink-700 hover:text-fg"
                )}
                title={item.label}
              >
                <Icon className="h-4 w-4" />
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="px-2 flex flex-col gap-0.5">
          {flatNav.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  "group flex items-center gap-2 rounded-md px-2.5 py-2 transition-colors",
                  active
                    ? "bg-brand-500/10 text-fg ring-1 ring-brand-500/40"
                    : "text-fgdim hover:bg-ink-700 hover:text-fg"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand-400" : "text-fgdim group-hover:text-fg")} />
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
      )}
    </aside>
  );
}
