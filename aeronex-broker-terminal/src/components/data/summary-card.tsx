import { cn } from "@/lib/cn";

export function SummaryCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "brand";
}) {
  const tones = {
    neutral: "text-fg",
    good: "text-good",
    warn: "text-warn",
    bad: "text-bad",
    brand: "text-brand-400",
  } as const;
  return (
    <div className="rounded border border-line bg-ink-800 px-3 py-2 shadow-panel">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">
        {label}
      </div>
      <div className={cn("mono-tab mt-1 text-xl font-semibold", tones[tone])}>{value}</div>
      {sub && <div className="text-2xs text-fgdim">{sub}</div>}
    </div>
  );
}
