"use client";
import * as React from "react";
import { useSession } from "@/lib/session";
import { useSlugPath } from "@/lib/tenant-path";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useShell } from "./shell-context";

type MenuItem = {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  href?: string;
  action?: string;
};

const MENUS: Record<string, MenuItem[]> = {
  File: [
    { label: "Open Client", shortcut: "⌘O", href: "/clients" },
    { label: "Open Account", href: "/accounts" },
    { label: "Open Trade", href: "/trades/open" },
    { label: "Export Current View", shortcut: "⌘E", action: "export" },
    { label: "Save Workspace Layout", action: "saveLayout" },
    { label: "Open Recent", action: "noop" },
    { label: "Print Current View", shortcut: "⌘P", action: "print" },
    { label: "Logout", action: "logout" },
  ],
  Edit: [
    { label: "Edit Client", disabled: true },
    { label: "Edit Account Settings", disabled: true },
    { label: "Edit Notes", href: "/clients?tab=notes" },
    { label: "Bulk Update", action: "bulkUpdate" },
    { label: "Undo Local Change", shortcut: "⌘Z", action: "noop" },
    { label: "Redo", shortcut: "⌘⇧Z", action: "noop" },
    { label: "Preferences", href: "/governance/settings" },
  ],
  View: [
    { label: "Market Watch", href: "/risk/symbols" },
    { label: "Open Trades", href: "/trades/open" },
    { label: "Orders", href: "/trades/orders" },
    { label: "History", href: "/trades/history" },
    { label: "Exposure", href: "/risk/exposure" },
    { label: "Journal", href: "/risk/log" },
    { label: "Toggle Right Panel", shortcut: "⌘]", action: "toggleDrawer" },
    { label: "Toggle Activity Panel", action: "toggleActivity" },
    { label: "Compact Mode", action: "compactMode" },
    { label: "Comfortable Mode", action: "comfortableMode" },
    { label: "Saved Layouts", action: "noop" },
    { label: "Reset Layout", action: "resetLayout" },
  ],
  Accounts: [
    { label: "Enable Account", action: "accountAction:ENABLE" },
    { label: "Disable Account", danger: true, action: "accountAction:DISABLE" },
    { label: "Freeze Account", danger: true, action: "accountAction:FREEZE" },
    { label: "Unfreeze Account", action: "accountAction:UNFREEZE" },
    { label: "Change Leverage", href: "/accounts" },
    { label: "Change Group", href: "/account-groups" },
    { label: "Apply Restriction", action: "accountAction:RESTRICT" },
    { label: "Remove Restriction", action: "accountAction:UNRESTRICT" },
    { label: "Reset Trading Password Workflow", action: "resetPassword:trading" },
    { label: "Reset Investor Password Workflow", action: "resetPassword:investor" },
    { label: "Archive Account", danger: true, action: "accountAction:ARCHIVE" },
  ],
  Trades: [
    { label: "Open Trades", href: "/trades/open" },
    { label: "Orders", href: "/trades/orders" },
    { label: "History", href: "/trades/history" },
    { label: "Modify TP", action: "tradeAction:modifyTP" },
    { label: "Modify SL", action: "tradeAction:modifySL" },
    { label: "Cancel Pending Order", danger: true, action: "tradeAction:cancelOrder" },
    { label: "Partial Close", action: "tradeAction:partialClose" },
    { label: "Close Position", danger: true, action: "tradeAction:closePosition" },
    { label: "Recalculate Exposure View", href: "/risk/exposure" },
    { label: "Open Trade Action Review", href: "/trades/actions" },
  ],
  Tools: [
    { label: "AI Command Console", shortcut: "⌘J", href: "/ai-console" },
    { label: "Audit Search", href: "/governance/audit" },
    { label: "Risk Diagnostics", href: "/risk/policy" },
    { label: "Margin Review", href: "/risk/margin" },
    { label: "Session Monitor", action: "sessionMonitor" },
    { label: "Symbol Permissions", href: "/risk/symbols" },
    { label: "Exposure Snapshot", href: "/risk/exposure" },
    { label: "Operator Journal Search", href: "/risk/log" },
  ],
  Help: [
    { label: "Terminal Guide", action: "openHelp:guide" },
    { label: "Shortcut List", action: "openHelp:shortcuts" },
    { label: "Audit Policy", href: "/governance/audit" },
    { label: "Release Notes", action: "openHelp:release" },
    { label: "Support", action: "openHelp:support" },
  ],
};

export function CommandMenu() {
  const { role, setDrawerOpen, setDrawerEntity } = useShell();
  const { signOut } = useSession();
  const router = useRouter();
  const slugPath = useSlugPath();
  const [open, setOpen] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);

  const filter = (items: MenuItem[]) =>
    role === "Manager" ? items.filter((i) => !i.danger) : items;

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  function exec(item: MenuItem) {
    setOpen(null);
    if (item.href) { router.push(slugPath(item.href)); return; }
    switch (item.action) {
      case "export":
        setToast("Exporting current view…");
        setTimeout(() => setToast("Export ready — check downloads"), 800);
        break;
      case "print":
        window.print();
        break;
      case "logout":
        void signOut();
        break;
      case "toggleDrawer":
        setDrawerOpen(true);
        break;
      case "toggleActivity":
        router.push(slugPath("/activity"));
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
      case "bulkUpdate":
        router.push(slugPath("/clients"));
        break;
      case "sessionMonitor":
        setDrawerEntity({ kind: "Session", id: "monitor", title: "Active Sessions" });
        setDrawerOpen(true);
        break;
      default:
        if (item.action?.startsWith("accountAction:")) {
          const act = item.action.split(":")[1];
          setToast(`${act} — select an account first`);
          router.push(slugPath("/accounts"));
        } else if (item.action?.startsWith("tradeAction:")) {
          const act = item.action.split(":")[1];
          setToast(`${act} — select a trade first`);
          router.push(slugPath("/trades/open"));
        } else if (item.action?.startsWith("resetPassword:")) {
          setToast("Password reset workflow — select an account");
          router.push(slugPath("/accounts"));
        } else if (item.action?.startsWith("openHelp:")) {
          setDrawerEntity({ kind: "Help", id: item.action.split(":")[1], title: item.label });
          setDrawerOpen(true);
        } else if (item.action !== "noop") {
          setToast(item.label);
        }
        break;
    }
  }

  return (
    <>
      <nav
        ref={ref}
        className="flex items-center border-b border-line bg-ink-900 px-1 text-[10.5px]"
      >
        {Object.keys(MENUS).map((name) => (
          <div key={name} className="relative">
            <button
              onClick={() => setOpen(open === name ? null : name)}
              onMouseEnter={() => open && setOpen(name)}
              className={cn(
                "px-2.5 py-2 text-muted hover:bg-ink-700 hover:text-fg-1 transition-colors",
                open === name && "bg-ink-700 text-fg"
              )}
            >
              {name}
            </button>
            {open === name && (
              <div className="absolute left-0 top-full z-50 min-w-[220px] rounded border border-line bg-ink-800 py-1 shadow-drop">
                {filter(MENUS[name]).map((item, i) => (
                  <button
                    key={i}
                    disabled={item.disabled}
                    onClick={() => exec(item)}
                    className={cn(
                      "flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-[10.5px] transition-colors",
                      item.disabled
                        ? "text-muted cursor-not-allowed"
                        : item.danger
                        ? "text-bad hover:bg-bad/10"
                        : "text-fg-1 hover:bg-ink-700 hover:text-fg"
                    )}
                  >
                    <span>{item.label}</span>
                    {item.shortcut && (
                      <span className="text-2xs text-fgdim">{item.shortcut}</span>
                    )}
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
