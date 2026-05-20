"use client";
import * as React from "react";
import { useSlugPath } from "@/lib/tenant-path";
import { useRouter } from "next/navigation";
import { X, Pin } from "lucide-react";
import { useShell } from "./shell-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function RightDrawer() {
  const router = useRouter();
  const slugPath = useSlugPath();
  const { drawerOpen, setDrawerOpen, drawerEntity } = useShell();
  const [pinned, setPinned] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); } }, [toast]);

  if (!drawerOpen) return null;

  function navigate() {
    if (!drawerEntity) return;
    const kind = drawerEntity.kind.toLowerCase();
    if (kind.includes("trade")) router.push(slugPath(`/trades/${drawerEntity.id}`));
    else if (kind.includes("client")) router.push(slugPath(`/clients/${drawerEntity.id}`));
    else if (kind.includes("account") || kind.includes("margin")) router.push(slugPath(`/accounts/${drawerEntity.id}`));
    else if (kind.includes("audit")) router.push(slugPath("/governance/audit"));
    else if (kind.includes("help")) setToast(drawerEntity.title);
    else router.push(slugPath("/"));
    if (!pinned) setDrawerOpen(false);
  }

  return (
    <aside className="flex w-[400px] shrink-0 flex-col border-l border-line bg-ink-900 panel-glow">
      {toast && <div className="border-b border-line bg-good/10 px-3 py-1.5 text-xs text-good">{toast}</div>}
      <div className="flex items-center justify-between border-b border-line bg-ink-800 px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-1">{drawerEntity?.title ?? "Preview"}</span>
          {drawerEntity?.kind && <Badge tone="brand">{drawerEntity.kind}</Badge>}
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => { setPinned(!pinned); setToast(pinned ? "Drawer unpinned" : "Drawer pinned"); }} aria-label={pinned ? "Unpin drawer" : "Pin drawer"}>
            <Pin className={`h-3 w-3 ${pinned ? "text-brand-400" : ""}`} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDrawerOpen(false)} aria-label="Close drawer">
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {!drawerEntity && (
          <p className="text-fgdim">
            Click a row to preview here. Double-click to open the full workspace.
          </p>
        )}
        {drawerEntity && (
          <div className="space-y-4">
            <section>
              <div className="mb-1 text-[9px] font-semibold uppercase tracking-widest text-muted">
                Summary
              </div>
              <div className="rounded border border-line bg-ink-800 p-2">
                <div className="mono-tab">ID: {drawerEntity.id}</div>
                <div className="text-fgdim">Kind: {drawerEntity.kind}</div>
              </div>
            </section>
            <section>
              <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">
                Warnings & Restrictions
              </div>
              <div className="flex flex-wrap gap-1">
                <Badge tone="warn">Soft watch</Badge>
                <Badge tone="neutral">No holds</Badge>
              </div>
            </section>
            <section>
              <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">
                Quick Actions
              </div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" onClick={navigate}>Open Workspace</Button>
                <Button size="sm" variant="outline" onClick={() => router.push(slugPath("/governance/audit"))}>Audit</Button>
                <Button size="sm" variant="danger" onClick={() => setToast(`Freeze action — confirm for ${drawerEntity.id}`)}>Freeze</Button>
              </div>
            </section>
            <section>
              <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">
                Recent Audit
              </div>
              <ul className="mono-tab space-y-1 text-2xs text-fgdim">
                <li>11:42:14 · APPLY_RESTRICTION</li>
                <li>11:33:51 · FREEZE</li>
                <li>11:29:11 · DISABLE</li>
              </ul>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
