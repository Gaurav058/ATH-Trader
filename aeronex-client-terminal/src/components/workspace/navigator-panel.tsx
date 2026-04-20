"use client";
/**
 * NavigatorPanel
 * ──────────────
 * Simple "Navigator" tree for the bottom of the left sidebar — accounts,
 * indicators, expert advisors. Swap out `groups` for your real data.
 *
 * Put at:
 *   src/components/workspace/navigator-panel.tsx
 */
import * as React from "react";
import { ChevronRight, Folder, TrendingUp, Cpu, RefreshCw, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { apiGet } from "@/lib/api-client";

type Node =
  | { kind: "group"; label: string; icon?: React.ComponentType<{ className?: string }>; children: Node[] }
  | { kind: "leaf"; label: string; tone?: "live" | "demo" | "copy" };

interface ApiAccount {
  id: string;
  code: string;
  currency: string;
  type: string;
}

const STATIC_BRANCHES: Node[] = [
  {
    kind: "group",
    label: "Indicators",
    icon: TrendingUp,
    children: [
      { kind: "leaf", label: "Trend" },
      { kind: "leaf", label: "Oscillators" },
      { kind: "leaf", label: "Volatility" },
      { kind: "leaf", label: "Volume" },
    ],
  },
  {
    kind: "group",
    label: "Expert Advisors",
    icon: Cpu,
    children: [{ kind: "leaf", label: "None installed" }],
  },
];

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

  const accountNodes: Node[] = accounts.map((a) => ({
    kind: "leaf" as const,
    label: `${a.code} · ${a.currency} · ${a.type}`,
    tone: toneFor(a.type),
  }));

  const tree: Node[] = [
    {
      kind: "group",
      label: "My Accounts",
      icon: Folder,
      children: loading
        ? [{ kind: "leaf", label: "Loading…" }]
        : accountNodes.length
          ? accountNodes
          : [{ kind: "leaf", label: "No accounts" }],
    },
    ...STATIC_BRANCHES,
  ];

  return (
    <div className="flex h-full flex-col bg-ink-900">
      <div className="flex h-[28px] items-center gap-2 border-b border-line bg-ink-700 px-2">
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
      <div className="flex-1 overflow-y-auto p-1 text-xs">
        {tree.map((n) => (
          <NodeView key={n.kind === "group" ? n.label : n.label} node={n} depth={0} />
        ))}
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
          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-fg hover:bg-ink-700"
          style={{ paddingLeft: 4 + depth * 10 }}
        >
          <ChevronRight
            className={cn("h-3 w-3 text-fgdim transition-transform", open && "rotate-90")}
          />
          <Icon className="h-3 w-3 text-fgdim" />
          <span className="font-medium">{node.label}</span>
        </button>
        {open && node.children.map((c) => (
          <NodeView key={c.kind === "group" ? c.label : c.label} node={c} depth={depth + 1} />
        ))}
      </div>
    );
  }
  const dotColor =
    node.tone === "live" ? "bg-good" : node.tone === "demo" ? "bg-warn" : node.tone === "copy" ? "bg-brand-400" : "bg-fgdim";
  return (
    <div
      className="flex items-center gap-2 rounded px-1.5 py-1 text-fgdim hover:bg-ink-700 hover:text-fg"
      style={{ paddingLeft: 18 + depth * 10 }}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />
      <span className="truncate">{node.label}</span>
    </div>
  );
}
