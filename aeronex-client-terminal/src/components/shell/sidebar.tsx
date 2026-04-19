"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useFeatureMap } from "@/lib/features";

export function Sidebar() {
  const pathname = usePathname();
  const features = useFeatureMap();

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

  return (
    <aside className="hidden md:flex md:w-60 shrink-0 overflow-y-auto border-r border-line bg-ink-900 px-2 py-3 text-sm flex-col gap-2">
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
            <span className="text-xs font-semibold uppercase tracking-[0.14em]">{group.title}</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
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
                      <Icon className={cn("h-4 w-4", active ? "text-brand-400" : "text-fgdim group-hover:text-fg")} />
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
    </aside>
  );
}
