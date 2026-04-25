import { ChevronRight } from "lucide-react";

export function PageHeader({
  crumbs, title, subtitle, actions,
}: { crumbs: string[]; title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="portal-page-header mb-4 flex flex-col gap-3 border-b border-line/70 pb-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--fg-2)] leading-none">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center">
              {i > 0 && <ChevronRight className="mx-1 h-3 w-3" />}
              {c}
            </span>
          ))}
        </div>
        <h1 className="mt-2 text-[1.55rem] font-semibold leading-tight text-fg md:text-[1.85rem]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm leading-5 text-[color:var(--fg-1)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2 md:self-start">{actions}</div>}
    </div>
  );
}
