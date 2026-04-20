"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
    const paddingLeft =
      depth <= 0 ? 6 :
      depth === 1 ? 16 :
      depth === 2 ? 28 : 40;
    const [isHovered, setIsHovered] = React.useState(false);
    return (
      <div key={node.id}>
        <button
          onClick={() => onNodeClick(node)}
          onContextMenu={(e) => {
            if (!node.accountId) return;
            e.preventDefault();
            setCtx({ accountId: node.accountId });
          }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="tree node"
          style={{
            display: "flex",
            width: "100%",
            alignItems: "center",
            gap: "4px",
            paddingLeft: `${paddingLeft}px`,
            paddingRight: "4px",
            paddingTop: "2px",
            paddingBottom: "2px",
            textAlign: "left",
            color: "var(--fg-2)",
            backgroundColor: isHovered ? "var(--bg-2)" : "transparent",
            border: "none",
            cursor: "pointer",
            fontSize: "12px",
            transition: "background-color 0.15s ease",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              width: "12px",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "10px",
              color: "var(--fg-2)",
            }}
          >
            {hasChildren ? (isOpen ? "-" : "+") : "•"}
          </span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{node.label}</span>
          {!hasChildren && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                toggleFavourite(node.label);
              }}
              style={{
                marginLeft: "auto",
                fontSize: "10px",
                color: isFav ? "var(--accent)" : "var(--fg-3)",
                cursor: "pointer",
              }}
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

  const [ctxHoveredBtn, setCtxHoveredBtn] = React.useState<string | null>(null);

  return (
    <section className="panel" style={{ position: "relative", display: "flex", minHeight: 0, flexDirection: "column", borderTop: "1px solid var(--line)", background: "var(--bg-0)" }}>
      <div className="p-head" style={{ borderBottom: "1px solid var(--line)", background: "var(--bg-1)", paddingLeft: "8px", paddingRight: "8px", paddingTop: "4px", paddingBottom: "4px", fontSize: "12px", fontWeight: "600" }}>Navigator</div>
      <div style={{ flex: 1, overflow: "auto", padding: "6px", fontSize: "12px" }}>
        {tab === "Common" && (
          <div style={{ borderRadius: "4px", border: "1px solid oklch(0.25 0.005 250 / .25)", background: "oklch(0.06 0.01 250 / .6)", paddingTop: "4px", paddingBottom: "4px" }}>
            {TREE.map((group) => renderNode(group))}
          </div>
        )}
        {tab === "Favourites" && (
          <div style={{ borderRadius: "4px", border: "1px solid oklch(0.25 0.005 250 / .25)", background: "oklch(0.06 0.01 250 / .6)", padding: "4px" }}>
            {favourites.length === 0 ? (
              <div style={{ paddingLeft: "8px", paddingRight: "8px", paddingTop: "12px", paddingBottom: "12px", fontSize: "10px", color: "var(--fg-2)" }}>No favourites yet.</div>
            ) : (
              favourites.map((fav) => {
                const [favHovered, setFavHovered] = React.useState(false);
                return (
                  <div
                    key={fav}
                    style={{
                      display: "flex",
                      width: "100%",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingLeft: "8px",
                      paddingRight: "8px",
                      paddingTop: "4px",
                      paddingBottom: "4px",
                      color: "var(--fg-2)",
                      backgroundColor: favHovered ? "var(--bg-2)" : "transparent",
                      transition: "background-color 0.15s ease",
                    }}
                    onMouseEnter={() => setFavHovered(true)}
                    onMouseLeave={() => setFavHovered(false)}
                  >
                    <button
                      onClick={() => setToast(`Opened favourite: ${fav}`)}
                      style={{ flex: 1, textAlign: "left", background: "none", border: "none", color: "var(--fg-2)", cursor: "pointer", fontSize: "12px" }}
                    >
                      {fav}
                    </button>
                    <button
                      onClick={() => setFavourites((prev) => prev.filter((x) => x !== fav))}
                      style={{
                        marginLeft: "8px",
                        color: "var(--accent)",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontSize: "12px",
                      }}
                      title="Remove from favourites"
                    >
                      ★
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
      <div style={{ display: "flex", borderTop: "1px solid var(--line)", background: "var(--bg-1)", fontSize: "10px" }}>
        {(["Common", "Favourites"] as NavTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              borderRight: "1px solid var(--line)",
              paddingLeft: "12px",
              paddingRight: "12px",
              paddingTop: "6px",
              paddingBottom: "6px",
              background: tab === t ? "var(--bg-0)" : "transparent",
              color: tab === t ? "var(--fg-0)" : "var(--fg-2)",
              border: "none",
              cursor: "pointer",
              fontSize: "10px",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => {
              if (tab !== t) {
                (e.currentTarget as HTMLButtonElement).style.color = "var(--fg-0)";
              }
            }}
            onMouseLeave={(e) => {
              if (tab !== t) {
                (e.currentTarget as HTMLButtonElement).style.color = "var(--fg-2)";
              }
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {ctx && (
        <div style={{ position: "absolute", right: "8px", top: "48px", zIndex: 220, minWidth: "210px", borderRadius: "4px", border: "1px solid var(--line)", background: "var(--bg-1)", paddingTop: "4px", paddingBottom: "4px", fontSize: "12px", boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1)" }} onClick={(e) => e.stopPropagation()}>
          {[
            { label: "Open an Account", action: () => { router.push("/accounts/new"); setCtx(null); setToast("Opening new account form…"); } },
            { label: "Login to Trade Account", action: () => { openAccountAction("login", ctx.accountId); setCtx(null); } },
            { label: "Change Password", action: () => { openAccountAction("changePassword", ctx.accountId); setCtx(null); } },
            { label: "Delete Account", action: () => { openAccountAction("delete", ctx.accountId); setCtx(null); } },
            { label: "Register a Virtual Server", action: () => { openAccountAction("registerVps", ctx.accountId); setCtx(null); } },
          ].map((item) => (
            <button
              key={item.label}
              onClick={item.action}
              onMouseEnter={() => setCtxHoveredBtn(item.label)}
              onMouseLeave={() => setCtxHoveredBtn(null)}
              style={{
                display: "block",
                width: "100%",
                paddingLeft: "12px",
                paddingRight: "12px",
                paddingTop: "6px",
                paddingBottom: "6px",
                textAlign: "left",
                color: "var(--fg-0)",
                background: ctxHoveredBtn === item.label ? "var(--bg-2)" : "transparent",
                border: "none",
                cursor: "pointer",
                fontSize: "12px",
                transition: "background-color 0.15s ease",
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {toast && (
        <div style={{ pointerEvents: "none", position: "absolute", bottom: "28px", left: "8px", right: "8px", borderRadius: "4px", border: "1px solid var(--line)", background: "var(--bg-2)", paddingLeft: "8px", paddingRight: "8px", paddingTop: "4px", paddingBottom: "4px", fontSize: "10px", color: "var(--fg-0)", boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1)" }}>
          {toast}
        </div>
      )}
    </section>
  );
}
