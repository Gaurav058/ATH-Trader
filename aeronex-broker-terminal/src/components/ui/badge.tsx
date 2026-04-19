import { cn } from "@/lib/cn";

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "info" | "brand";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-ink-600/80 text-fgdim border-line/50",
    good: "bg-good/8 text-good border-good/20",
    warn: "bg-warn/8 text-warn border-warn/20",
    bad: "bg-bad/8 text-bad border-bad/20",
    info: "bg-info/8 text-info border-info/20",
    brand: "bg-brand-500/10 text-brand-400 border-brand-500/20",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium tracking-wide",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
