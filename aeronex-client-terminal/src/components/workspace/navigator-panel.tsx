"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import { useSession } from "@/lib/session";
import type { Account as ApiAccount } from "@/lib/api-types";

type NavTab = "Common" | "Favourites";

type TreeNode = {
  id: string;
  label: string;
  href?: string;
  children?: TreeNode[];
  accountId?: string;
};

const STATIC_TREE: TreeNode[] = [
  {
    id: "indicators",
    label: "Indicators",
    children: [
      {
        id: "trend",
        label: "Trend",
        children: [
          { id: "ma", label: "Moving Average", href: "/market" },
          { id: "bb", label: "Bollinger Bands", href: "/market" },
        ],
      },
      {
        id: "osc",
        label: "Oscillators",
        children: [
          { id: "rsi", label: "RSI", href: "/market" },
          { id: "macd", label: "MACD", href: "/market" },
        ],
      },
      {
        id: "custom",
        label: "Custom Indicators",
        children: [
          { id: "vroc", label: "vroc", href: "/market" },
          { id: "cho", label: "cho", href: "/market" },
        ],
      },
    ],
  },
  {
    id: "ea",
    label: "Expert Advisors",
    children: [
      { id: "ea-one-click", label: "One-Click Trading", href: "/settings/preferences" },
      { id: "ea-risk-guard", label: "Risk Guard", href: "/settings/security" },
    ],
  },
  {
    id: "scripts",
    label: "Scripts",
    children: [
      { id: "script-open", label: "Open Trade Ticket", href: "/positions" },
      { id: "script-close-all", label: "Close All", href: "/positions" },
    ],
  },
];

export function NavigatorPanel() {
  const router = useRouter();
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const { user } = useSession();

  // Convert API accounts to local Account type
  const accounts = apiAccounts ? apiAccounts.map(toAccount) : [];

  // Build dynamic accounts section
  const accountsNode: TreeNode = {
    id: "accounts",
    label: "Accounts",
    children:
      accounts.length > 0
        ? accounts.map((a) => ({
            id: `acc-${a.id}`,
            label: `${a.id} · ${a.currency} · ${a.type}`,
            accountId: a.id,
          }))
        : [{ id: "no-accounts", label: "No accounts available" }],
  };

  // Build complete tree with dynamic accounts
  const TREE: TreeNode[] = [accountsNode, ...STATIC_TREE];

  const [tab, setTab] = React.useState<NavTab>("Common");
  const [expanded, setExpanded] = React.useState<Set<string>>(
    new Set(["accounts", "indicators", "trend", "ea", "scripts"])
  );
  const [favourites, setFavourites] = React.useState<string[]>([]);
  const [toast, setToast] = React.useState<string | null>(null);
  const [ctx, setCtx] = React.useState<{ accountId: string } | null>(null);

  React.useEffect(() => {
    const close = () => setCtx(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  function toggleNode(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function emit(name: string, detail?: unknown) {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function openAccountAction(action: "login" | "changePassword" | "delete" | "registerVps", accountId: string) {
    if (action === "login") {
      router.push("/accounts");
      setToast(`Login to account ${accountId}`);
      return;
    }
    if (action === "changePassword") {
      router.push("/change-password");
      setToast(`Change password for ${accountId}`);
      return;
    }
    if (action === "delete") {
      setToast(`Delete request queued for ${accountId}`);
      return;
    }
    setToast(`Virtual server setup for ${accountId}`);
  }

  function onNodeClick(node: TreeNode) {
    if (node.children && node.children.length > 0) {
      toggleNode(node.id);
      return;
    }
    if (node.href) {
      router.push(node.href);
      if (node.label === "Open Trade Ticket") emit("open-trade-ticket");
      return;
    }
    if (node.accountId) {
      setToast(`Selected account ${node.accountId}`);
      router.push("/accounts");
    }
  }

  function toggleFavourite(label: string) {
    setFavourites((prev) => {
      if (prev.includes(label)) return prev.filter((x) => x !== label);
      return [...prev, label];
    });
  }

  function renderNode(node: TreeNode, depth = 0) {
    const hasChildren = !!node.children?.length;
    const isOpen = expanded.has(node.id);
    const isFav = favourites.includes(node.label);
    const indentClass =
      depth <= 0 ? "pl-1.5" :
      depth === 1 ? "pl-4" :
      depth === 2 ? "pl-7" : "pl-10";
    return (
      <div key={node.id}>
        <button
          onClick={() => onNodeClick(node)}
          onContextMenu={(e) => {
            if (!node.accountId) return;
            e.preventDefault();
            setCtx({ accountId: node.accountId });
          }}
          className={cn("flex w-full items-center gap-1 px-1 py-0.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg", indentClass)}
        >
          <span className="inline-flex w-3 items-center justify-center text-2xs text-fgdim">
            {hasChildren ? (isOpen ? "-" : "+") : "•"}
          </span>
          <span className="truncate">{node.label}</span>
          {!hasChildren && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                toggleFavourite(node.label);
              }}
              className={cn("ml-auto text-2xs", isFav ? "text-warn" : "text-fgdim/60")}
              title={isFav ? "Remove from favourites" : "Add to favourites"}
            >
              ★
            </span>
          )}
        </button>
        {hasChildren && isOpen && (
          <div>{node.children!.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  return (
    <section className="relative flex min-h-0 flex-col border-t border-line bg-ink-900">
      <div className="border-b border-line bg-ink-800 px-2 py-1 text-xs font-semibold">Navigator</div>
      <div className="flex-1 overflow-auto p-1.5 text-xs">
        {tab === "Common" && (
          <div className="rounded border border-line/70 bg-ink-800/60 py-1">
            {TREE.map((group) => renderNode(group))}
          </div>
        )}
        {tab === "Favourites" && (
          <div className="rounded border border-line/70 bg-ink-800/60 p-1">
            {favourites.length === 0 ? (
              <div className="px-2 py-3 text-2xs text-fgdim">No favourites yet.</div>
            ) : (
              favourites.map((fav) => (
                <div key={fav} className="flex w-full items-center justify-between px-2 py-1 text-fgdim hover:bg-ink-700 hover:text-fg">
                  <button
                    onClick={() => setToast(`Opened favourite: ${fav}`)}
                    className="flex-1 text-left"
                  >
                    {fav}
                  </button>
                  <button
                    onClick={() => setFavourites((prev) => prev.filter((x) => x !== fav))}
                    className="ml-2 text-warn hover:text-bad"
                    title="Remove from favourites"
                  >
                    ★
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      <div className="flex border-t border-line bg-ink-800 text-2xs">
        {(["Common", "Favourites"] as NavTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "border-r border-line px-3 py-1.5",
              tab === t ? "bg-ink-900 text-fg" : "text-fgdim hover:text-fg"
            )}
          >
            {t}
          </button>
        ))}
      </div>
      {ctx && (
        <div className="absolute right-2 top-12 z-[220] min-w-[210px] rounded border border-line bg-ink-800 py-1 text-xs shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => { router.push("/accounts/new"); setCtx(null); setToast("Opening new account form…"); }}
            className="block w-full px-3 py-1.5 text-left text-fg hover:bg-ink-700"
          >
            Open an Account
          </button>
          <button
            onClick={() => { openAccountAction("login", ctx.accountId); setCtx(null); }}
            className="block w-full px-3 py-1.5 text-left text-fg hover:bg-ink-700"
          >
            Login to Trade Account
          </button>
          <button
            onClick={() => { openAccountAction("changePassword", ctx.accountId); setCtx(null); }}
            className="block w-full px-3 py-1.5 text-left text-fg hover:bg-ink-700"
          >
            Change Password
          </button>
          <button
            onClick={() => { openAccountAction("delete", ctx.accountId); setCtx(null); }}
            className="block w-full px-3 py-1.5 text-left text-fg hover:bg-ink-700"
          >
            Delete Account
          </button>
          <button
            onClick={() => { openAccountAction("registerVps", ctx.accountId); setCtx(null); }}
            className="block w-full px-3 py-1.5 text-left text-fg hover:bg-ink-700"
          >
            Register a Virtual Server
          </button>
        </div>
      )}
      {toast && (
        <div className="pointer-events-none absolute bottom-7 left-2 right-2 rounded border border-line bg-ink-700 px-2 py-1 text-2xs text-fg shadow-xl">
          {toast}
        </div>
      )}
    </section>
  );
}
