import { cn } from "@/lib/cn";

export function Card({ className, elevated, children }: { className?: string; elevated?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn(
      "portal-card-surface overflow-hidden rounded-xl border border-line shadow-[var(--panel-glow)] animate-fade-in",
      elevated && "card-elevated",
      className
    )}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, right }: { title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="portal-card-header flex items-start justify-between gap-3 border-b border-line/70 px-5 py-3.5">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold tracking-[0.01em] text-fg">{title}</div>
        {subtitle && <div className="mt-1 text-xs leading-5 text-[color:var(--fg-1)]">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}
