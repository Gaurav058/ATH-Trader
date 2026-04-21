"use client";
import * as React from "react";
import { Plus, Target } from "lucide-react";
import { useShell } from "@/components/shell/shell-context";

type ToolbarAction = "buy" | "sell" | "newOrder";

function emit(name: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function WorkspaceToolbar() {
  const { oneClickTrading, activeSymbol, account } = useShell();

  React.useEffect(() => {
    const check = async () => {
      const start = performance.now();
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const elapsed = Math.round(performance.now() - start);
        const value = res.ok ? elapsed : null;
        window.dispatchEvent(new CustomEvent("health-ping", { detail: { ping: value, ok: res.ok } }));
      } catch {
        window.dispatchEvent(new CustomEvent("health-ping", { detail: { ping: null, ok: false } }));
      }
    };

    check();
    const t = setInterval(check, 10_000);
    return () => clearInterval(t);
  }, []);

  const runAction = (action: ToolbarAction) => {
    if (action === "buy") {
      if (oneClickTrading) {
        emit("one-click-trade", { side: "BUY", symbol: activeSymbol, accountId: account || undefined });
        return;
      }
      emit("open-trade-ticket", { side: "buy" });
      return;
    }
    if (action === "sell") {
      if (oneClickTrading) {
        emit("one-click-trade", { side: "SELL", symbol: activeSymbol, accountId: account || undefined });
        return;
      }
      emit("open-trade-ticket", { side: "sell" });
      return;
    }
    if (action === "newOrder") {
      emit("open-trade-ticket");
      return;
    }
  };

  return (
    <div
      data-testid="execution-toolbar"
      className="relative z-10 flex items-center gap-[3px] overflow-hidden px-2"
      style={{ background: "var(--bg-1)", borderBottom: "1px solid var(--line)", boxShadow: "var(--panel-glow)" }}
    >
      <button onClick={() => runAction("buy")} className="t-btn buy-btn" title="Buy">
        <Plus size={13} />
        <span className="hidden md:inline">Buy</span>
      </button>
      <button onClick={() => runAction("sell")} className="t-btn sell-btn" title="Sell">
        <Plus size={13} />
        <span className="hidden md:inline">Sell</span>
      </button>
      <button onClick={() => runAction("newOrder")} className="t-btn ghost" title="New Order">
        <Target size={13} />
        <span className="hidden md:inline">New Order</span>
      </button>

      <div style={{ flex: 1 }} />
    </div>
  );
}
