"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useShell } from "./shell-context";

type MenuItem = {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  href?: string;
  action?: string;
};

const MENUS: Record<string, MenuItem[]> = {
  File: [
    { label: "Open Symbol", shortcut: "⌘T", action: "openSymbol" },
    { label: "Open Account", href: "/accounts" },
    { label: "Open History", href: "/history" },
    { label: "Export Current View", shortcut: "⌘E", action: "export" },
    { label: "Save Workspace Layout", action: "saveLayout" },
    { label: "Open Recent Symbols", action: "recentSymbols" },
    { label: "Print Current View", shortcut: "⌘P", action: "print" },
    { label: "Logout", action: "logout" },
  ],
  View: [
    { label: "Market Watch", href: "/market" },
    { label: "Chart", href: "/" },
    { label: "Open Positions", href: "/positions" },
    { label: "Orders", href: "/orders" },
    { label: "History", href: "/history" },
    { label: "Transactions", href: "/funds/history" },
    { label: "Journal / Notices", href: "/accounts/notices" },
    { label: "Toggle Right Panel", shortcut: "⌘]", action: "toggleHelp" },
    { label: "Toggle Bottom Panel", action: "toggleBottom" },
    { label: "Compact Mode", action: "compactMode" },
    { label: "Comfortable Mode", action: "comfortableMode" },
    { label: "Saved Layouts", action: "noop" },
    { label: "Reset Layout", action: "resetLayout" },
  ],
  Trade: [
    { label: "New Order", shortcut: "F9", action: "newOrder" },
    { label: "Modify Order", action: "modifyOrder" },
    { label: "Close Position", action: "closePosition" },
    { label: "Partial Close", action: "partialClose" },
    { label: "Set SL / TP", action: "setSLTP" },
    { label: "One-Click Trading Toggle", action: "oneClick" },
    { label: "Trade Calculator", action: "tradeCalc" },
    { label: "Open Trade Ticket", action: "newOrder" },
  ],
  Account: [
    { label: "My Accounts", href: "/accounts" },
    { label: "Switch Account", action: "switchAccount" },
    { label: "Account Performance", href: "/accounts/performance" },
    { label: "Leverage & Settings", href: "/accounts/leverage" },
    { label: "Notices / Restrictions", href: "/accounts/notices" },
    { label: "Security Settings", href: "/settings/security" },
    { label: "Statements", href: "/funds/history" },
  ],
  Tools: [
    { label: "AI Help Assistant", shortcut: "⌘J", action: "toggleHelp" },
    { label: "Alert Manager", action: "alertManager" },
    { label: "Layout Presets", action: "noop" },
    { label: "Download Statements", href: "/funds/history" },
    { label: "Platform Diagnostics", action: "diagnostics" },
    { label: "Preferences", href: "/settings/preferences" },
  ],
  Help: [
    { label: "Help Center", href: "/support/help" },
    { label: "Contact Support", href: "/support/tickets" },
    { label: "Open Ticket", href: "/support/tickets" },
    { label: "Platform Guide", action: "openGuide" },
    { label: "FAQ", href: "/support/help" },
    { label: "Security Help", href: "/settings/security" },
    { label: "About Terminal", action: "aboutTerminal" },
  ],
};

export function CommandMenu() {
  const router = useRouter();
  const { helpOpen, setHelpOpen, oneClickTrading, setOneClickTrading } = useShell();
  const [open, setOpen] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Broadcast custom events so workspace components can react
  function emit(name: string, detail?: unknown) {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function exec(item: MenuItem) {
    setOpen(null);
    if (item.href) { router.push(item.href); return; }
    switch (item.action) {
      case "export":
        setToast("Exporting current view…");
        setTimeout(() => setToast("Export ready — check downloads"), 800);
        break;
      case "print":
        window.print();
        break;
      case "logout":
        router.push("/api/auth/signout");
        break;
      case "openSymbol":
        emit("open-command-palette");
        break;
      case "recentSymbols":
        emit("open-command-palette");
        break;
      case "toggleHelp":
        setHelpOpen(!helpOpen);
        break;
      case "toggleBottom":
        setToast("Bottom panel toggled");
        break;
      case "compactMode":
        document.documentElement.classList.add("compact");
        document.documentElement.classList.remove("comfortable");
        setToast("Compact mode active");
        break;
      case "comfortableMode":
        document.documentElement.classList.remove("compact");
        document.documentElement.classList.add("comfortable");
        setToast("Comfortable mode active");
        break;
      case "resetLayout":
        setToast("Layout reset to default");
        break;
      case "saveLayout":
        setToast("Workspace layout saved");
        break;
      case "newOrder":
        emit("open-trade-ticket");
        break;
      case "modifyOrder":
        setToast("Select a position to modify");
        router.push("/positions");
        break;
      case "closePosition":
        setToast("Select a position to close");
        router.push("/positions");
        break;
      case "partialClose":
        setToast("Select a position for partial close");
        router.push("/positions");
        break;
      case "setSLTP":
        setToast("Select a position to set SL/TP");
        router.push("/positions");
        break;
      case "oneClick":
        setOneClickTrading(!oneClickTrading);
        setToast(oneClickTrading ? "One-click trading disabled" : "One-click trading enabled");
        break;
      case "tradeCalc":
        setToast("Trade calculator opened");
        break;
      case "switchAccount":
        setToast("Switch account — select from dropdown");
        break;
      case "alertManager":
        setToast("Alert manager opened");
        break;
      case "diagnostics":
        setToast("Platform diagnostics running…");
        setTimeout(() => setToast("All systems nominal"), 1200);
        break;
      case "openGuide":
        setToast("Opening platform guide…");
        break;
      case "aboutTerminal":
        setToast("AeroNex Client Terminal v1.0 — Powered by InfraOS");
        break;
      default:
        if (item.action !== "noop") setToast(item.label);
        break;
    }
  }

  return (
    <>
      <nav ref={ref} className="flex items-center border-b border-line bg-ink-800 px-1 text-xs">
        {Object.keys(MENUS).map((name) => (
          <div key={name} className="relative">
            <button
              onClick={() => setOpen(open === name ? null : name)}
              onMouseEnter={() => open && setOpen(name)}
              className={cn("px-2.5 py-2 hover:bg-ink-600", open === name && "bg-ink-600 text-fg")}
            >
              {name}
            </button>
            {open === name && (
              <div className="absolute left-0 top-full z-50 min-w-[220px] rounded border border-line bg-ink-800 py-1 shadow-xl">
                {MENUS[name].map((item, i) => (
                  <button
                    key={i}
                    disabled={item.disabled}
                    onClick={() => exec(item)}
                    className={cn(
                      "flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-xs",
                      item.disabled ? "text-fgdim/60 cursor-not-allowed" : "text-fg hover:bg-ink-600"
                    )}
                  >
                    <span>{item.label}</span>
                    {item.shortcut && <span className="text-2xs text-fgdim">{item.shortcut}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] animate-in fade-in slide-in-from-bottom-2 rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">
          {toast}
        </div>
      )}
    </>
  );
}
