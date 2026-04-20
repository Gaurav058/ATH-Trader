import { cn } from "@/lib/cn";

export function Card({ className, elevated, children }: { className?: string; elevated?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn(
      "rounded-lg border border-line bg-ink-800 shadow-panel animate-fade-in",
      elevated && "card-elevated",
      className
    )}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, right }: { title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line/70 px-4 py-2.5">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-widest text-muted">{title}</div>
        {subtitle && <div className="mt-0.5 text-2xs text-fgdim/80">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function CardBody({ className, children, style }: { className?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return <div className={cn("p-4", className)} style={style}>{children}</div>;
}
