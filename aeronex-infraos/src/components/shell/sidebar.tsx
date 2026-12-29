"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useShell, NAV_WIDTHS } from "./shell-context";

export function Sidebar() {
  const pathname = usePathname();
  const { navMode, setNavMode, cycleNavMode } = useShell();
  const isCollapsed = navMode === "collapsed";
  const width = NAV_WIDTHS[navMode];

  const activeGroups = React.useMemo(
    () =>
      NAV.reduce<Record<string, boolean>>((acc, group) => {
        acc[group.label] = group.items.some((item) =>
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
        );
        return acc;
      }, {}),
    [pathname]
  );

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setOpenGroups((prev) => {
      const next: Record<string, boolean> = {};
      for (const group of NAV) {
        next[group.label] = prev[group.label] ?? activeGroups[group.label] ?? false;
      }
      if (NAV[0]) next[NAV[0].label] = next[NAV[0].label] ?? true;
      return next;
    });
  }, [activeGroups]);

  const toggle = (label: string) =>
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));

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
      className="flex h-full shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-line bg-ink-900 py-3 text-sm gap-1.5 transition-[width] duration-200 ease-in-out"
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
          {NAV.flatMap((group) =>
            group.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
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
        <div className="px-2 flex flex-col gap-1.5">
          {NAV.map((group) => (
            <div key={group.label} className="rounded-md border border-line/50 bg-ink-800/40 shadow-panel">
              <button
                type="button"
                onClick={() => toggle(group.label)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors",
                  activeGroups[group.label]
                    ? "bg-gradient-to-r from-brand-500/15 via-brand-500/5 to-transparent text-fg"
                    : "text-fgdim hover:text-fg"
                )}
              >
                <span className="text-2xs font-semibold uppercase tracking-[0.14em] truncate">{group.label}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform",
                    openGroups[group.label] ? "rotate-0" : "-rotate-90"
                  )}
                />
              </button>
              {openGroups[group.label] && (
                <ul className="mb-1 space-y-0.5 px-1 pb-2">
                  {group.items.map((item) => {
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    const Icon = item.icon;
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
                          <span className="flex-1 truncate text-[11.5px]">{item.label}</span>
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

      <div className="mt-auto border-t border-line px-3 pt-3 pb-2 text-2xs text-muted">
        {isCollapsed ? (
          <div className="flex justify-center">
            <img src="/avora-mark.png" alt="AVORA CAPITAL" className="h-5 w-auto object-contain" />
          </div>
        ) : (
          <>
            <div>InfraOS · v0.1.0</div>
            <div>AVORA CAPITAL</div>
          </>
        )}
      </div>
    </aside>
  );
}
