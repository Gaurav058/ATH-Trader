"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="flex h-full w-[232px] shrink-0 flex-col overflow-y-auto border-r border-line bg-ink-900 text-xs">
      {NAV.map((group) => (
        <div key={group.label} className="py-1">
          <div className="px-3 py-1 text-2xs uppercase tracking-widest text-fgdim">{group.label}</div>
          <nav className="flex flex-col">
            {group.items.map((item) => {
              const active = pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "mx-1.5 my-0.5 flex items-center gap-2 rounded px-2 py-1 transition-colors",
                    active ? "bg-brand-500/15 text-brand-300" : "text-fg hover:bg-ink-800"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
      <div className="mt-auto border-t border-line p-3 text-2xs text-fgdim">
        <div>InfraOS · v0.1.0</div>
        <div>AeroNex Platform</div>
      </div>
    </aside>
  );
}
