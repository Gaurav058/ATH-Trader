import * as React from "react";
import { cn } from "@/lib/cn";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "terminal-input-surface h-9 w-full rounded-lg border border-line px-3 text-xs text-fg placeholder:text-[color:var(--fg-2)] input-premium transition-colors focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500/60",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";
