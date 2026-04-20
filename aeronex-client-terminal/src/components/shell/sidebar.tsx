"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useFeatureMap } from "@/lib/features";
import { useShell, NAV_WIDTHS } from "./shell-context";

export function Sidebar() {
  const pathname = usePathname();
  const features = useFeatureMap();
  const { navMode, setNavMode, cycleNavMode } = useShell();
  const isCollapsed = navMode === "collapsed";
  const width = NAV_WIDTHS[navMode];

  const visibleNav = React.useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) => !(item.featureKey && features?.map?.[item.featureKey] === "HIDDEN")),
      })).filter((group) => group.items.length > 0),
    [features]
  );

  const activeGroups = React.useMemo(
    () =>
      visibleNav.reduce<Record<string, boolean>>((acc, group) => {
        acc[group.title] = group.items.some((item) =>
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
        );
        return acc;
      }, {}),
    [pathname, visibleNav]
  );

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setOpenGroups((prev) => {
      const next: Record<string, boolean> = {};
      for (const group of visibleNav) {
        next[group.title] = prev[group.title] ?? activeGroups[group.title] ?? false;
      }
      if (visibleNav[0] && next[visibleNav[0].title] === undefined) {
        next[visibleNav[0].title] = true;
      }
      return next;
    });
  }, [activeGroups, visibleNav]);

  const toggleGroup = (title: string) => {
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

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
      className="hidden md:flex shrink-0 overflow-y-auto overflow-x-hidden border-r border-line bg-ink-900 py-3 text-sm flex-col gap-2 transition-[width] duration-200 ease-in-out"
      style={{ width }}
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
          {visibleNav.flatMap((group) =>
            group.items.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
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
            })
          )}
        </div>
      ) : (
        /* Expanded modes — accordion groups */
        <div className="px-2 flex flex-col gap-2">
          {visibleNav.map((group) => (
            <div key={group.title} className="rounded-md border border-line/70 bg-ink-800/60 shadow-panel">
              <button
                type="button"
                onClick={() => toggleGroup(group.title)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors",
                  activeGroups[group.title]
                    ? "bg-gradient-to-r from-brand-500/15 via-brand-500/5 to-transparent text-fg"
                    : "text-fgdim hover:text-fg"
                )}
              >
                <span className="text-xs font-semibold uppercase tracking-[0.14em] truncate">{group.title}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform",
                    openGroups[group.title] ? "rotate-0" : "-rotate-90"
                  )}
                />
              </button>

              {openGroups[group.title] && (
                <ul className="mb-1 space-y-0.5 px-1 pb-2">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <li key={item.href}>
                        <Link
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
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
