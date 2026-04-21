"use client";
/**
 * NavigatorPanel
 * ──────────────
 * Simple account-focused navigator for the bottom of the left sidebar.
 *
 * Put at:
 *   src/components/workspace/navigator-panel.tsx
 */
import * as React from "react";
import { ChevronRight, Folder, RefreshCw, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { apiGet } from "@/lib/api-client";
import { normalizeAccountRows, safeLabel } from "@/lib/account-options";

type Node =
  | { kind: "group"; key: string; label: string; icon?: React.ComponentType<{ className?: string }>; children: Node[] }
  | { kind: "leaf"; key: string; label: string; tone?: "live" | "demo" | "copy" };

interface ApiAccount {
  id: string;
  code: string;
  currency: string;
  type: string;
}

export function NavigatorPanel() {
  const [accounts, setAccounts] = React.useState<ApiAccount[]>([]);
  const [loading, setLoading] = React.useState(true);

  const fetchAccounts = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<ApiAccount[]>("/api/accounts");
      setAccounts(data);
    } catch { /* silently fallback to empty */ }
    setLoading(false);
  }, []);

  React.useEffect(() => { fetchAccounts(); }, [fetchAccounts]);

  const toneFor = (type: string): "live" | "demo" | "copy" | undefined =>
    type === "LIVE" ? "live" : type === "DEMO" ? "demo" : type === "COPY" ? "copy" : undefined;

  const accountNodes: Node[] = normalizeAccountRows(accounts, (a) => a.id, (a) => [a.code, a.currency, a.type]).map((row) => ({
    kind: "leaf" as const,
    key: `account:${row.key}`,
    label: `${safeLabel(row.account.code, row.displayId)} · ${safeLabel(row.account.currency, "USD")} · ${safeLabel(row.account.type, "LIVE")}`,
    tone: toneFor(safeLabel(row.account.type, "LIVE")),
  }));

  const tree: Node[] = [
    {
      kind: "group",
      key: "group:my-accounts",
      label: "My Accounts",
      icon: Folder,
      children: loading
        ? [{ kind: "leaf", key: "my-accounts:loading", label: "Loading…" }]
        : accountNodes.length
          ? accountNodes
          : [{ kind: "leaf", key: "my-accounts:none", label: "No accounts" }],
    },
  ];

  return (
    <div className="flex h-full flex-col bg-ink-900">
      <div className="flex h-[30px] items-center gap-2 border-b border-line bg-ink-700 px-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
          Navigator
        </span>
        <span className="flex-1" />
        <button className="text-fgdim hover:text-fg" title="Refresh" onClick={fetchAccounts}>
          <RefreshCw className="h-3 w-3" />
        </button>
        <button className="text-fgdim hover:text-fg" title="More">
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 text-sm">
        {tree.map((n) => <NodeView key={n.key} node={n} depth={0} />)}
      </div>
    </div>
  );
}

function NodeView({ node, depth }: { node: Node; depth: number }) {
  const [open, setOpen] = React.useState(true);
  if (node.kind === "group") {
    const Icon = node.icon ?? Folder;
    return (
      <div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-fg hover:bg-ink-700"
          style={{ paddingLeft: 4 + depth * 10 }}
        >
          <ChevronRight
            className={cn("h-3 w-3 text-fgdim transition-transform", open && "rotate-90")}
          />
          <Icon className="h-3 w-3 text-fgdim" />
          <span className="font-semibold text-[11px] tracking-wide text-fgdim">{node.label}</span>
        </button>
        {open && node.children.map((c) => <NodeView key={c.key} node={c} depth={depth + 1} />)}
      </div>
    );
  }
  const dotColor =
    node.tone === "live" ? "bg-good" : node.tone === "demo" ? "bg-warn" : node.tone === "copy" ? "bg-brand-400" : "bg-fgdim";
  return (
    <div
      className="flex items-center gap-2.5 rounded px-2 py-1.5 text-fgdim hover:bg-ink-700 hover:text-fg"
      style={{ paddingLeft: 20 + depth * 10 }}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />
      <span className="truncate text-[11px] leading-4">{node.label}</span>
    </div>
  );
}
