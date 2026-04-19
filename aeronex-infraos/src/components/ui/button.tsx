import * as React from "react";
import { cn } from "@/lib/cn";

type Variant = "default" | "ghost" | "danger" | "outline" | "brand";
type Size = "sm" | "md" | "lg";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(({ className, variant = "default", size = "sm", ...props }, ref) => {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.98]";
  const sizes: Record<Size, string> = {
    sm: "h-7 px-2.5 text-xs",
    md: "h-8 px-3.5 text-sm",
    lg: "h-9 px-5 text-sm",
  };
  const variants: Record<Variant, string> = {
    default: "bg-ink-600 border-line text-fg hover:bg-ink-500 hover:border-ink-400",
    ghost: "bg-transparent border-transparent text-fgdim hover:text-fg hover:bg-ink-600/60",
    outline: "bg-transparent border-line text-fg hover:bg-ink-700 hover:border-ink-500",
    brand: "bg-gradient-to-r from-brand-600 to-brand-500 border-brand-500/50 text-white hover:from-brand-500 hover:to-brand-400 shadow-sm",
    danger: "bg-bad/10 border-bad/30 text-bad hover:bg-bad/20 hover:border-bad/50",
  };
  return (
    <button
      ref={ref}
      className={cn(base, sizes[size], variants[variant], className)}
      {...props}
    />
  );
});
Button.displayName = "Button";
