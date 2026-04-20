import { ChevronRight } from "lucide-react";

export function PageHeader({
  crumbs,
  title,
  actions,
}: {
  crumbs: string[];
  title: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <div>
        <div className="flex items-center text-[9px] font-medium uppercase tracking-widest text-muted">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center">
              {i > 0 && <ChevronRight className="mx-1 h-3 w-3" />}
              {c}
            </span>
          ))}
        </div>
        <h1 className="mt-1 text-2xl font-semibold text-fg md:text-[1.85rem]">{title}</h1>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
