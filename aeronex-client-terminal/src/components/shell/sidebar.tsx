"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useFeatureMap } from "@/lib/features";

export function Sidebar() {
  const pathname = usePathname();
  const features = useFeatureMap();
  return (
    <aside className="hidden md:flex md:w-52 shrink-0 overflow-y-auto border-r border-line bg-ink-900 py-2 text-xs flex-col">
      {NAV.map((group) => (
        <div key={group.title} className="mb-2">
          <div className="px-3 py-1 text-2xs font-semibold uppercase tracking-wider text-fgdim/80">
            {group.title}
          </div>
          <ul>
            {group.items.map((item) => {
              if (item.featureKey && features?.map?.[item.featureKey] === "HIDDEN") return null;
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 transition-colors",
                      active
                        ? "bg-brand-500/10 text-fg border-l-2 border-brand-500"
                        : "text-fgdim hover:bg-ink-700 hover:text-fg border-l-2 border-transparent"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="rounded bg-brand-500/20 px-1 text-2xs text-brand-400">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </aside>
  );
}
