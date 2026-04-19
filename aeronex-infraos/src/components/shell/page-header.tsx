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
        <div className="flex items-center text-2xs uppercase tracking-wider text-fgdim">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center">
              {i > 0 && <ChevronRight className="mx-1 h-3 w-3" />}
              {c}
            </span>
          ))}
        </div>
        <h1 className="mt-0.5 text-xl font-semibold text-fg">{title}</h1>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
