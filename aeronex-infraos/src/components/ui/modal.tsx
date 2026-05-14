"use client";
import * as React from "react";
import { X } from "lucide-react";

export function Modal({
  open, onClose, title, children, width = 480,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      // The outer overlay scrolls on overflow so even the tallest modal body is
      // reachable on short / zoomed-in viewports. We also cap the inner panel
      // to 90vh and make its body region the scroll container so the header
      // stays pinned while the form contents scroll.
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 backdrop-blur-sm p-6 pt-16"
      onClick={onClose}
    >
      <div
        className="flex w-full max-h-[90vh] flex-col rounded-lg border border-line bg-ink-800 shadow-drop animate-slide-up panel-glow"
        style={{ maxWidth: width }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-1">{title}</div>
          <button onClick={onClose} className="text-fgdim hover:text-fg"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
