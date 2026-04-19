import { cn } from "@/lib/cn";

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded border border-line bg-ink-800 shadow-panel", className)}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, right }: { title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-3 py-2">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-fgdim">{title}</div>
        {subtitle && <div className="mt-0.5 text-2xs text-fgdim">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function CardBody({ className, children, style }: { className?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return <div className={cn("p-3", className)} style={style}>{children}</div>;
}
