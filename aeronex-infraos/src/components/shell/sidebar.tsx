"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";

export function Sidebar() {
  const pathname = usePathname();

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

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-ink-900 px-2 py-3 text-sm gap-2">
      {NAV.map((group) => (
        <div key={group.label} className="rounded-md border border-line/70 bg-ink-800/60 shadow-panel">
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
            <span className="text-xs font-semibold uppercase tracking-[0.14em]">{group.label}</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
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
                      <Icon className={cn("h-4 w-4", active ? "text-brand-400" : "text-fgdim group-hover:text-fg")} />
                      <span className="flex-1 truncate text-sm">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
      <div className="mt-auto border-t border-line px-3 pt-3 pb-2 text-2xs text-fgdim">
        <div>InfraOS · v0.1.0</div>
        <div>AeroNex Platform</div>
      </div>
    </aside>
  );
}
