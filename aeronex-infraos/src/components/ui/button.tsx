import * as React from "react";
import { cn } from "@/lib/cn";

type Variant = "default" | "ghost" | "danger" | "outline" | "brand";
type Size = "sm" | "md";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(({ className, variant = "default", size = "sm", ...props }, ref) => {
  const base =
    "inline-flex items-center gap-1.5 rounded border font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none";
  const sizes: Record<Size, string> = {
    sm: "h-7 px-2 text-xs",
    md: "h-8 px-3 text-sm",
  };
  const variants: Record<Variant, string> = {
    default: "bg-ink-600 border-line text-fg hover:bg-ink-500",
    ghost: "bg-transparent border-transparent text-fgdim hover:text-fg hover:bg-ink-600",
    outline: "bg-transparent border-line text-fg hover:bg-ink-600",
    brand: "bg-brand-600 border-brand-500 text-white hover:bg-brand-500",
    danger: "bg-bad/10 border-bad/40 text-bad hover:bg-bad/20",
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
