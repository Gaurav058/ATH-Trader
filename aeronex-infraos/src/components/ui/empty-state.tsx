"use client";
import * as React from "react";
import { Inbox, RefreshCw } from "lucide-react";

/**
 * Honest empty-state primitive. Use whenever a fetch returns 0 rows,
 * instead of falling back to mock data. Keeps the truthful UI law
 * (FINAL_GTM_HARDENING_REPORT_2026-04-25 / mock-fallback sweep).
 */
export function EmptyState({
  title = "No records yet",
  hint,
  onRetry,
  icon: Icon = Inbox,
  compact = false,
}: {
  title?: string;
  hint?: string;
  onRetry?: () => void;
  icon?: React.ElementType;
  compact?: boolean;
}) {
  return (
    <div
      className={
        "flex flex-col items-center justify-center gap-1 text-center text-fgdim " +
        (compact ? "p-3" : "p-6")
      }
    >
      <Icon className={compact ? "h-4 w-4 opacity-50" : "h-6 w-6 opacity-50"} />
      <div className={compact ? "text-2xs" : "text-xs"}>{title}</div>
      {hint && <div className="text-2xs opacity-70">{hint}</div>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-2xs text-fg hover:border-brand-500/40 hover:bg-brand-500/5"
        >
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      )}
    </div>
  );
}
