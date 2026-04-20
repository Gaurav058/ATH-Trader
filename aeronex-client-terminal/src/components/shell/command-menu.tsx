"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useShell } from "./shell-context";

type MenuItem = {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  disabledReason?: string;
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
    { label: "Saved Layouts", action: "savedLayouts" },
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
    { label: "Layout Presets", action: "layoutPresets" },
    { label: "Download Statements", href: "/funds/history" },
    { label: "Platform Diagnostics", action: "diagnostics" },
    { label: "Preferences", href: "/settings/preferences" },
  ],
  Window: [
    { label: "Single Chart", action: "windowSingle" },
    { label: "Tile Windows", action: "windowTile" },
    { label: "Cascade Windows", action: "windowCascade" },
    { label: "Maximize Active", shortcut: "Alt+Up", action: "windowMax" },
    { label: "Restore Windows", shortcut: "Alt+Down", action: "windowRestore" },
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
  const [activeIndex, setActiveIndex] = React.useState<number>(0);
  const [toast, setToast] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);
  const menuButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const menuNames = React.useMemo(() => Object.keys(MENUS), []);

  React.useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Keep the menubar keyboard-friendly and deterministic.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        const map: Record<string, string> = {
          f: "File",
          v: "View",
          t: "Trade",
          a: "Account",
          o: "Tools",
          w: "Window",
          h: "Help",
        };
        const target = map[key];
        if (target && MENUS[target]) {
          e.preventDefault();
          setOpen(target);
          setActiveIndex(0);
        }
      }
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
  }, [open]);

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
    if (item.disabled) return;
    setOpen(null);
    if (item.href) { router.push(item.href); return; }
    switch (item.action) {
      case "export": {
        const payload = {
          exportedAt: new Date().toISOString(),
          route: window.location.pathname,
          oneClickTrading,
          helpPanelOpen: helpOpen,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `aeronex-view-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setToast("Current view exported");
        break;
      }
      case "print":
        window.print();
        break;
      case "logout":
        window.location.href = "/api/auth/signout?callbackUrl=/login";
        break;
      case "openSymbol":
        emit("open-command-palette");
        break;
      case "recentSymbols":
        router.push("/market");
        break;
      case "toggleHelp":
        setHelpOpen(!helpOpen);
        break;
      case "toggleBottom":
        emit("toggle-bottom-panel");
        setToast("Bottom panel toggled");
        break;
      case "compactMode":
        document.documentElement.classList.add("compact");
        document.documentElement.classList.remove("comfortable");
        localStorage.setItem("aeronex.density", "compact");
        setToast("Compact mode active");
        break;
      case "comfortableMode":
        document.documentElement.classList.remove("compact");
        document.documentElement.classList.add("comfortable");
        localStorage.setItem("aeronex.density", "comfortable");
        setToast("Comfortable mode active");
        break;
      case "savedLayouts":
        router.push("/settings/preferences");
        break;
      case "resetLayout":
        localStorage.removeItem("aeronex.density");
        localStorage.removeItem("aeronex.client.prefs");
        document.documentElement.classList.remove("compact");
        document.documentElement.classList.remove("comfortable");
        emit("reset-layout");
        setToast("Layout reset to default");
        break;
      case "saveLayout":
        localStorage.setItem("aeronex.layout", JSON.stringify({
          savedAt: Date.now(),
          route: window.location.pathname,
          oneClickTrading,
          helpOpen,
        }));
        setToast("Workspace layout saved");
        break;
      case "newOrder":
        emit("open-trade-ticket");
        break;
      case "modifyOrder":
        emit("open-bottom-tab", "Positions");
        emit("open-position-action", "modify");
        router.push("/positions");
        break;
      case "closePosition":
        emit("open-bottom-tab", "Positions");
        emit("open-position-action", "close");
        router.push("/positions");
        break;
      case "partialClose":
        emit("open-bottom-tab", "Positions");
        emit("open-position-action", "partial");
        router.push("/positions");
        break;
      case "setSLTP":
        emit("open-bottom-tab", "Positions");
        emit("open-position-action", "sltp");
        router.push("/positions");
        break;
      case "oneClick":
        setOneClickTrading(!oneClickTrading);
        setToast(oneClickTrading ? "One-click trading disabled" : "One-click trading enabled");
        break;
      case "tradeCalc":
        emit("open-trade-calculator");
        setToast("Trade calculator opened");
        break;
      case "switchAccount":
        emit("focus-account-switcher");
        router.push("/accounts");
        setToast("Switched to accounts panel");
        break;
      case "alertManager":
        emit("open-alert-manager");
        emit("open-bottom-tab", "Notices");
        setToast("Alert manager opened");
        break;
      case "layoutPresets":
        emit("open-layout-presets");
        router.push("/settings/preferences");
        break;
      case "windowSingle":
        emit("window-layout", "single");
        setToast("Window mode: single");
        break;
      case "windowTile":
        emit("window-layout", "tile");
        setToast("Window mode: tile");
        break;
      case "windowCascade":
        emit("window-layout", "cascade");
        setToast("Window mode: cascade");
        break;
      case "windowMax":
        emit("window-maximize-active");
        setToast("Active chart maximized");
        break;
      case "windowRestore":
        emit("window-restore-all");
        setToast("Windows restored");
        break;
      case "diagnostics":
        setToast("Platform diagnostics running…");
        fetch("/api/health")
          .then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
          .then((data: { ok?: boolean; ts?: string }) => {
            setToast(data.ok ? "Diagnostics: API reachable" : "Diagnostics: API unhealthy");
          })
          .catch(() => setToast("Diagnostics failed — API unreachable"));
        break;
      case "openGuide":
        router.push("/support/help");
        break;
      case "aboutTerminal":
        router.push("/settings");
        setToast("AeroNex Client Terminal v1.0");
        break;
      default:
        if (item.action !== "noop") setToast(item.label);
        break;
    }
  }

  const focusMenuByOffset = React.useCallback((fromName: string, offset: number) => {
    const current = menuNames.indexOf(fromName);
    if (current < 0) return;
    const next = (current + offset + menuNames.length) % menuNames.length;
    const nextName = menuNames[next];
    setOpen(nextName);
    menuButtonRefs.current[next]?.focus();
  }, [menuNames]);

  const onMenuButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, name: string) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusMenuByOffset(name, 1);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusMenuByOffset(name, -1);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen(name);
      setActiveIndex(0);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(null);
    }
  };

  const onMenuItemKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, menuName: string, idx: number) => {
    const items = MENUS[menuName];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((idx + 1) % items.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((idx - 1 + items.length) % items.length);
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(items.length - 1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusMenuByOffset(menuName, 1);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusMenuByOffset(menuName, -1);
      return;
    }
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(null);
    }
  };

  return (
    <>
      <nav ref={ref} role="menubar" aria-label="Main terminal menu" className="relative z-[120] flex h-full items-center overflow-x-auto px-2 text-[10.5px]" style={{ background: "var(--bg-1)", borderBottom: "1px solid var(--line)", color: "var(--fg-2)" }}>
        {menuNames.map((name, menuIdx) => (
          <div key={name} className="relative">
            <button
              type="button"
              ref={(el) => { menuButtonRefs.current[menuIdx] = el; }}
              role="menuitem"
              aria-haspopup="true"
              aria-controls={`menu-${name.toLowerCase()}`}
              onMouseDown={(e) => {
                // Prevent focus/selection side-effects from suppressing click in dense layouts.
                e.preventDefault();
                setOpen((prev) => (prev === name ? null : name));
              }}
              onMouseEnter={(e) => {
                if (open) {
                  setOpen(name);
                  setActiveIndex(0);
                } else {
                  (e.currentTarget as HTMLButtonElement).style.background = "var(--bg-3)";
                  (e.currentTarget as HTMLButtonElement).style.color = "var(--fg-0)";
                }
              }}
              onMouseLeave={(e) => {
                if (open !== name) {
                  (e.currentTarget as HTMLButtonElement).style.background = "";
                  (e.currentTarget as HTMLButtonElement).style.color = "";
                }
              }}
              onKeyDown={(e) => onMenuButtonKeyDown(e, name)}
              className="whitespace-nowrap px-2.5 py-1 h-full grid place-items-center outline-none cursor-default"
              style={open === name ? { background: "var(--bg-3)", color: "var(--fg-0)" } : undefined}
            >
              {name}
            </button>
            {open === name && (
              <div
                id={`menu-${name.toLowerCase()}`}
                role="menu"
                aria-label={name}
                className="absolute left-0 top-full z-50 min-w-[220px] rounded py-1 shadow-xl"
                style={{ background: "var(--bg-1)", border: "1px solid var(--line)" }}
              >
                {MENUS[name].map((item, i) => (
                  <button
                    type="button"
                    key={i}
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => exec(item)}
                    onMouseEnter={(e) => {
                      setActiveIndex(i);
                      if (!item.disabled && i !== activeIndex) {
                        (e.currentTarget as HTMLButtonElement).style.background = "var(--bg-3)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (i !== activeIndex) {
                        (e.currentTarget as HTMLButtonElement).style.background = "";
                      }
                    }}
                    onFocus={(e) => {
                      if (!item.disabled) {
                        (e.currentTarget as HTMLButtonElement).style.background = "var(--bg-3)";
                        setActiveIndex(i);
                      }
                    }}
                    onBlur={(e) => {
                      if (i !== activeIndex) {
                        (e.currentTarget as HTMLButtonElement).style.background = "";
                      }
                    }}
                    onKeyDown={(e) => onMenuItemKeyDown(e, name, i)}
                    title={item.disabledReason}
                    className="flex w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm outline-none"
                    style={
                      i === activeIndex && !item.disabled
                        ? { background: "var(--bg-3)", color: "var(--fg-0)" }
                        : item.disabled
                          ? { cursor: "not-allowed", color: "var(--fg-3)" }
                          : { color: "var(--fg-0)" }
                    }
                  >
                    <span>{item.label}</span>
                    {item.shortcut && <span style={{ fontSize: "10px", color: "var(--fg-2)" }}>{item.shortcut}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] animate-in fade-in slide-in-from-bottom-2 rounded px-4 py-2 text-xs shadow-xl" style={{ background: "var(--bg-2)", border: "1px solid var(--line)", color: "var(--fg-0)" }}>
          {toast}
        </div>
      )}
    </>
  );
}
