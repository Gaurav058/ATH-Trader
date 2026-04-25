import { cn } from "@/lib/cn";
import type { LucideIcon } from "lucide-react";

export function SummaryCard({
  label,
  value,
  sub,
  tone = "neutral",
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "brand";
  icon?: LucideIcon;
}) {
  const tones = {
    neutral: "text-fg",
    good: "text-good",
    warn: "text-warn",
    bad: "text-bad",
    brand: "text-brand-400",
  } as const;
  return (
    <div className="rounded border border-line bg-ink-800 px-3 py-2 shadow-panel panel-glow">
      <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-widest text-muted">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {label}
      </div>
      <div className={cn("mono-tab mt-1 text-xl font-semibold", tones[tone])}>{value}</div>
      {sub && <div className="text-2xs text-fgdim">{sub}</div>}
    </div>
  );
}
