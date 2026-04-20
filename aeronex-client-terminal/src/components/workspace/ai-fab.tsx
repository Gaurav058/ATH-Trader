"use client";
/**
 * AIFab
 * ─────
 * Floating circular "AI Support" button pinned to the bottom-right of the
 * terminal frame. Click to open a 360×560 drawer that hosts your existing
 * AIHelpDrawer content — or replace with a simpler inline chat.
 *
 * Put at:
 *   src/components/workspace/ai-fab.tsx
 *
 * This uses your existing AIHelpDrawer as the drawer content. If you don't
 * want the app-wide drawer to also open at the same time, consider renaming
 * the shell flag (`shell.aiHelpOpen`) — or skip the shell context and render
 * a local chat panel. Current default: local drawer, independent of shell.
 */
import * as React from "react";
import { HelpCircle, X, Send } from "lucide-react";
import { cn } from "@/lib/cn";

export function AIFab() {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      {/* Drawer */}
      {open && (
        <div
          className={cn(
            "absolute bottom-[96px] right-[18px] z-40",
            "flex h-[min(560px,calc(100%-120px))] w-[360px] flex-col overflow-hidden rounded-[14px]",
            "border border-ink-500 bg-ink-800 shadow-[0_30px_80px_-10px_rgba(0,0,0,0.6)]"
          )}
          role="dialog"
          aria-label="AI Support"
        >
          <div className="flex items-center gap-2 border-b border-line bg-ink-700 px-3 py-2">
            <HelpCircle className="h-4 w-4 text-brand-400" />
            <span className="text-xs font-semibold">AI Support</span>
            <span className="text-2xs font-semibold text-good">● online</span>
            <span className="flex-1" />
            <button onClick={() => setOpen(false)} className="text-fgdim hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mono-tab border-b border-line px-3 py-2 text-2xs text-fgdim">
            Compliance-safe · no market advice, no signals
          </div>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
            <div className="max-w-[85%] self-start rounded-[10px_10px_10px_2px] border border-line bg-ink-700 px-3 py-2 text-xs">
              Hi — I&rsquo;m the ATH AI Assistant. I can explain platform features,
              account states, and funds workflows.
            </div>
            <div className="max-w-[85%] self-end rounded-[10px_10px_2px_10px] border border-brand-500/40 bg-brand-500/10 px-3 py-2 text-xs">
              What does margin level mean?
            </div>
            <div className="max-w-[85%] self-start rounded-[10px_10px_10px_2px] border border-line bg-ink-700 px-3 py-2 text-xs">
              Margin level = Equity ÷ Margin Used × 100%. Yours is{" "}
              <b className="mono-tab text-good">2,429.54%</b> — healthy.
            </div>
            <div className="mt-2 text-2xs uppercase tracking-wider text-fgdim">Suggested</div>
            {[
              "Why was my withdrawal delayed?",
              "Show my transactions last month",
              "How do I transfer between accounts?",
            ].map((q) => (
              <button
                key={q}
                className="rounded-md border border-line bg-ink-700 px-3 py-1.5 text-left text-xs text-fg hover:bg-ink-600"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2 border-t border-line p-2">
            <input
              placeholder="Ask a platform or account question…"
              className="h-7 flex-1 rounded-md border border-line bg-ink-700 px-2 text-xs focus:outline-none"
            />
            <button className="grid h-7 w-7 place-items-center rounded-md bg-brand-500 text-ink-900">
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* FAB */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="AI Support"
        className={cn(
          "absolute bottom-[16px] right-[16px] z-40 grid h-10 w-10 place-items-center rounded-full",
          "bg-gradient-to-br from-orange-400 to-orange-600 text-ink-900",
          "shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),0_0_0_1px_rgba(249,115,22,0.35)]",
          "transition-transform hover:scale-105"
        )}
      >
        {open ? <X className="h-4 w-4" /> : <span className="text-[14px] font-bold">@</span>}
        <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-good ring-2 ring-ink-800" />
      </button>
    </>
  );
}
