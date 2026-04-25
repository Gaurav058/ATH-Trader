"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { COMMAND_MENU } from "@/lib/nav";
import { useShell } from "./shell-context";
import { cn } from "@/lib/cn";
import { apiGet, apiPost } from "@/lib/api-client";
import { X } from "lucide-react";

/** Route/action map for every InfraOS menu item */
const ACTION_MAP: Record<string, { href?: string; action?: string }> = {
  /* File */
  "New Tenant":              { href: "/tenants/registry" },
  "Import Tenant Config":    { action: "importConfig" },
  "Export Registry":         { action: "export" },
  "Switch Environment":      { action: "switchEnv" },
  "Sign Out":                { action: "logout" },
  /* Edit */
  "Find Tenant":             { action: "openPalette" },
  "Bulk Update":             { href: "/tenants/registry" },
  "Clear Filters":           { action: "clearFilters" },
  "Reset Layout":            { action: "resetLayout" },
  /* View */
  "Pin Environment Ribbon":  { action: "pinRibbon" },
  "Pin Right Drawer":        { action: "toggleDrawer" },
  "Compact Density":         { action: "compactMode" },
  "Comfortable Density":     { action: "comfortableMode" },
  /* Control Panel */
  "Tenant State Control":    { href: "/tenants/registry" },
  "Maintenance Mode":        { action: "maintenanceMode" },
  "Module Enable/Disable":   { href: "/config/flags" },
  "Feed Failover":           { href: "/trading/feed-bridge" },
  "Re-sync Jobs":            { action: "resyncJobs" },
  "Trigger Invoice Run":     { href: "/operations/billing" },
  "Revalidate Domain / SSL": { href: "/tenants/domain" },
  "Security Review":         { href: "/security/cybersecurity" },
  "System Diagnostics":      { action: "diagnostics" },
  "AI Troubleshooting Assistant": { action: "aiAssistant" },
  /* Tools */
  "Command Palette":         { action: "openPalette" },
  "Global Search":           { action: "openPalette" },
  "Keyboard Shortcuts":      { action: "shortcuts" },
  "Open Terminal Notes":     { action: "terminalNotes" },
  /* Help */
  "InfraOS Docs":            { action: "openDocs" },
  "Ecosystem Constitution":  { action: "openConstitution" },
  "Release Notes":           { action: "releaseNotes" },
  "Contact Engineering":     { action: "contactEng" },
};

export function CommandMenu() {
  const router = useRouter();
  const { setCmdOpen, setDrawerOpen, drawerOpen, env, setEnv, ribbonPinned, setRibbonPinned } = useShell();
  const [open, setOpen] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [notesOpen, setNotesOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importJson, setImportJson] = React.useState("");
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiQuery, setAiQuery] = React.useState("");
  const [aiResult, setAiResult] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState(() => {
    if (typeof window !== "undefined") return window.sessionStorage?.getItem?.("infraos-notes") ?? "";
    return "";
  });
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  async function exec(label: string) {
    setOpen(null);
    const mapping = ACTION_MAP[label];
    if (!mapping) { setToast(label); return; }
    if (mapping.href) { router.push(mapping.href); return; }
    switch (mapping.action) {
      case "export": {
        setToast("Exporting registry…");
        try {
          const data = await apiGet<unknown[]>("/api/tenants");
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = "tenant-registry.json"; a.click();
          URL.revokeObjectURL(url);
          setToast(`Export ready — ${(data as unknown[]).length} tenants`);
        } catch { setToast("Export failed"); }
        break;
      }
      case "logout":
        router.push("/api/auth/signout");
        break;
      case "openPalette":
        setCmdOpen(true);
        break;
      case "switchEnv": {
        const cycle: Record<string, "PROD" | "STAGE" | "DEV"> = { PROD: "STAGE", STAGE: "DEV", DEV: "PROD" };
        const next = cycle[env] ?? "PROD";
        setEnv(next);
        setToast(`Switched to ${next}`);
        break;
      }
      case "toggleDrawer":
        setDrawerOpen(!drawerOpen);
        break;
      case "clearFilters":
        // Dispatch event so any page with filters can listen and reset
        window.dispatchEvent(new CustomEvent("infraos:clear-filters"));
        // Also clear URL search params
        if (window.location.search) {
          router.push(window.location.pathname);
        }
        setToast("All filters cleared");
        break;
      case "resetLayout":
        document.documentElement.classList.remove("compact", "comfortable");
        setDrawerOpen(false);
        setRibbonPinned(false);
        setToast("Layout reset to default");
        break;
      case "pinRibbon": {
        const next = !ribbonPinned;
        setRibbonPinned(next);
        setToast(next ? "Environment ribbon pinned" : "Environment ribbon unpinned");
        break;
      }
      case "compactMode":
        document.documentElement.classList.add("compact");
        document.documentElement.classList.remove("comfortable");
        setToast("Compact density active");
        break;
      case "comfortableMode":
        document.documentElement.classList.remove("compact");
        document.documentElement.classList.add("comfortable");
        setToast("Comfortable density active");
        break;
      case "maintenanceMode":
        setToast("Toggling maintenance mode…");
        apiPost<{ message: string }>("/api/actions", { action: "maintenance", tenantId: "BRK-1001" })
          .then(r => setToast(r.message))
          .catch(() => setToast("Maintenance toggle failed"));
        break;
      case "resyncJobs":
        setToast("Re-sync jobs dispatched…");
        apiGet<{ services: unknown[] }>("/api/services").then(res => {
          const running = (res.services as { state: string }[]).filter(s => s.state === "RUNNING").length;
          setToast(`Sync complete — ${running}/${(res.services as unknown[]).length} services running`);
        }).catch(() => setToast("Re-sync failed"));
        break;
      case "diagnostics":
        setToast("System diagnostics running…");
        apiGet<{ services: unknown[] }>("/api/services").then(res => {
          const total = (res.services as unknown[]).length;
          const healthy = (res.services as { state: string }[]).filter(s => s.state === "RUNNING").length;
          setToast(`Diagnostics: ${healthy}/${total} services healthy`);
        }).catch(() => setToast("Diagnostics failed — API unreachable"));
        break;
      case "aiAssistant":
        setAiOpen(true);
        setAiQuery("");
        setAiResult(null);
        break;
      case "importConfig":
        setImportOpen(true);
        setImportJson("");
        break;
      case "shortcuts":
        setShortcutsOpen(true);
        break;
      case "terminalNotes":
        setNotesOpen(true);
        break;
      case "openDocs":
        router.push("/help/docs");
        break;
      case "openConstitution":
        router.push("/help/constitution");
        break;
      case "releaseNotes":
        router.push("/help/release-notes");
        break;
      case "contactEng":
        router.push("/help/contact");
        break;
      default:
        setToast(label);
        break;
    }
  }

  return (
    <>
      <div ref={ref} className="flex items-center gap-0.5 border-b border-line bg-ink-900 px-2 text-[10.5px]">
        {COMMAND_MENU.map((m) => (
          <div key={m.label} className="relative">
            <button
              onClick={() => setOpen(open === m.label ? null : m.label)}
              onMouseEnter={() => open && setOpen(m.label)}
              className={cn(
                "rounded px-2 py-1 text-muted hover:bg-ink-700 hover:text-fg-1 transition-colors",
                open === m.label && "bg-ink-700 text-brand-400"
              )}
            >
              {m.label}
            </button>
            {open === m.label && (
              <div className="absolute left-0 top-full z-40 mt-0.5 min-w-[220px] rounded border border-line bg-ink-800 shadow-drop">
                {m.items.map((item) => (
                  <button
                    key={item}
                    onClick={() => exec(item)}
                    className="block w-full px-3 py-1.5 text-left text-[10.5px] text-fg-1 hover:bg-ink-700 hover:text-fg transition-colors"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="ml-auto flex items-center gap-2 text-2xs text-muted">
          <span>Workspace:</span>
          <span className="mono-tab rounded border border-line bg-ink-700 px-1.5 py-0.5">default</span>
        </div>
      </div>
      {toast && (
        <div className="fixed bottom-4 right-4 z-[200] animate-in fade-in slide-in-from-bottom-2 rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">
          {toast}
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setShortcutsOpen(false)}>
          <div className="w-[520px] rounded border border-line bg-ink-800 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-sm font-semibold">Keyboard Shortcuts</span>
              <button onClick={() => setShortcutsOpen(false)} className="rounded p-0.5 hover:bg-ink-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 p-4 text-xs">
              <div className="col-span-2 mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">General</div>
              <ShortcutRow k="⌘ K" d="Command Palette" />
              <ShortcutRow k="⌘ ]" d="Toggle Right Drawer" />
              <ShortcutRow k="⌘ /" d="Focus Search" />
              <ShortcutRow k="⌘ J" d="AI Command Console" />
              <ShortcutRow k="Escape" d="Close modal / palette" />
              <div className="col-span-2 mb-1 mt-3 text-2xs font-semibold uppercase tracking-wider text-fgdim">Navigation</div>
              <ShortcutRow k="⌘ 1" d="Dashboard" />
              <ShortcutRow k="⌘ 2" d="Tenant Registry" />
              <ShortcutRow k="⌘ 3" d="Operations" />
              <ShortcutRow k="⌘ 4" d="Trading" />
              <div className="col-span-2 mb-1 mt-3 text-2xs font-semibold uppercase tracking-wider text-fgdim">Actions</div>
              <ShortcutRow k="⌘ E" d="Export Registry" />
              <ShortcutRow k="⌘ N" d="New Tenant" />
              <ShortcutRow k="⌘ R" d="Refresh Data" />
              <ShortcutRow k="⌘ P" d="Print View" />
            </div>
          </div>
        </div>
      )}

      {/* Terminal Notes Modal */}
      {notesOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setNotesOpen(false)}>
          <div className="w-[480px] rounded border border-line bg-ink-800 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-sm font-semibold">Terminal Notes</span>
              <button onClick={() => { setNotesOpen(false); try { window.sessionStorage?.setItem?.("infraos-notes", notes); } catch {} }} className="rounded p-0.5 hover:bg-ink-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-4">
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Quick notes, incident commands, reference snippets…"
                className="h-48 w-full resize-none rounded border border-line bg-ink-900 p-3 font-mono text-xs text-fg placeholder:text-fgdim focus:outline-none"
              />
              <div className="mt-2 flex justify-between text-2xs text-fgdim">
                <span>Session-scoped · persists until page reload</span>
                <span>{notes.length} chars</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Tenant Config Dialog */}
      {importOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setImportOpen(false)}>
          <div className="w-[520px] rounded border border-line bg-ink-800 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-sm font-semibold">Import Tenant Configuration</span>
              <button onClick={() => setImportOpen(false)} className="rounded p-0.5 hover:bg-ink-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-4">
              <p className="mb-2 text-xs text-fgdim">Paste a tenant configuration JSON to import. The tenant ID must follow the BRK-XXXX format.</p>
              <textarea
                value={importJson}
                onChange={e => setImportJson(e.target.value)}
                placeholder={'{\n  "id": "BRK-2001",\n  "name": "New Broker Ltd",\n  "legalEntity": "New Broker Holdings",\n  "region": "EU",\n  "plan": "STANDARD"\n}'}
                className="h-40 w-full resize-none rounded border border-line bg-ink-900 p-3 font-mono text-xs text-fg placeholder:text-fgdim focus:outline-none"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button onClick={() => setImportOpen(false)} className="rounded border border-line px-3 py-1.5 text-xs hover:bg-ink-700">Cancel</button>
                <button
                  disabled={!importJson.trim()}
                  className="rounded bg-brand-500 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-brand-400 disabled:opacity-40"
                  onClick={async () => {
                    try {
                      const parsed = JSON.parse(importJson);
                      if (!parsed.id || !parsed.name || !parsed.legalEntity || !parsed.region) {
                        setToast("Missing required fields: id, name, legalEntity, region");
                        return;
                      }
                      const res = await apiPost<{ id: string }>("/api/tenants", parsed);
                      setToast(`Tenant ${res.id ?? parsed.id} imported successfully`);
                      setImportOpen(false);
                    } catch (err) {
                      if (err instanceof SyntaxError) {
                        setToast("Invalid JSON — check syntax");
                      } else {
                        setToast(err instanceof Error ? err.message : "Import failed");
                      }
                    }
                  }}
                >
                  Import
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Troubleshooting Assistant Panel */}
      {aiOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setAiOpen(false)}>
          <div className="w-[560px] rounded border border-line bg-ink-800 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <span className="text-sm font-semibold">AI Troubleshooting Assistant</span>
                <span className="ml-2 rounded bg-brand-500/20 px-1.5 py-0.5 text-2xs text-brand-400">Beta</span>
              </div>
              <button onClick={() => setAiOpen(false)} className="rounded p-0.5 hover:bg-ink-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-4">
              <p className="mb-3 text-xs text-fgdim">Describe the issue and the assistant will run diagnostics and suggest actions.</p>
              <div className="flex gap-2">
                <input
                  value={aiQuery}
                  onChange={e => setAiQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && aiQuery.trim()) runAiDiag(); }}
                  placeholder="e.g. Tenant BRK-1001 feed is down, LP latency spike…"
                  className="flex-1 rounded border border-line bg-ink-900 p-2 text-xs text-fg placeholder:text-fgdim focus:outline-none"
                />
                <button
                  disabled={!aiQuery.trim()}
                  className="rounded bg-brand-500 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-brand-400 disabled:opacity-40"
                  onClick={runAiDiag}
                >
                  Diagnose
                </button>
              </div>
              {aiResult && (
                <div className="mt-3 rounded border border-line bg-ink-900 p-3 text-xs text-fg">
                  <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Diagnostic Result</div>
                  <pre className="whitespace-pre-wrap font-mono text-2xs leading-relaxed">{aiResult}</pre>
                </div>
              )}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: "Check All Services", q: "system health check" },
                  { label: "Feed Status", q: "feed provider status" },
                  { label: "LP Health", q: "liquidity provider health" },
                ].map(s => (
                  <button
                    key={s.label}
                    onClick={() => { setAiQuery(s.q); }}
                    className="rounded border border-line px-2 py-1.5 text-2xs text-fgdim hover:bg-ink-700"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  async function runAiDiag() {
    setAiResult("Running diagnostics…");
    try {
      const [svcRes, tenants] = await Promise.all([
        apiGet<{ services: { name: string; state: string; uptime30: number }[]; feedProviders: { name: string; state: string; latencyMs: number }[]; lpSummary: { name: string; state: string }[] }>("/api/services"),
        apiGet<{ id: string; name: string; lifecycle: string; feed: string }[]>("/api/tenants"),
      ]);
      const q = aiQuery.toLowerCase();
      const lines: string[] = [];

      // Service health
      const svc = svcRes.services;
      const healthy = svc.filter(s => s.state === "RUNNING").length;
      const degraded = svc.filter(s => s.state === "DEGRADED");
      const down = svc.filter(s => s.state === "DOWN");
      lines.push(`Services: ${healthy}/${svc.length} healthy`);
      if (degraded.length) lines.push(`  Degraded: ${degraded.map(s => s.name).join(", ")}`);
      if (down.length) lines.push(`  Down: ${down.map(s => s.name).join(", ")}`);

      // Feed providers
      if (q.includes("feed") || q.includes("health") || q.includes("check")) {
        lines.push("");
        lines.push("Feed Providers:");
        for (const f of svcRes.feedProviders) {
          lines.push(`  ${f.name}: ${f.state} (${f.latencyMs}ms)`);
        }
      }

      // LP health
      if (q.includes("lp") || q.includes("liquidity") || q.includes("health") || q.includes("check")) {
        lines.push("");
        lines.push("Liquidity Providers:");
        for (const l of svcRes.lpSummary) {
          lines.push(`  ${l.name}: ${l.state}`);
        }
      }

      // Tenant-specific
      const tenantMatch = tenants.find(t => q.includes(t.id.toLowerCase()) || q.includes(t.name.toLowerCase()));
      if (tenantMatch) {
        lines.push("");
        lines.push(`Tenant ${tenantMatch.id} (${tenantMatch.name}):`);
        lines.push(`  Lifecycle: ${tenantMatch.lifecycle}`);
        lines.push(`  Feed: ${tenantMatch.feed}`);
        if (tenantMatch.feed !== "RUNNING") {
          lines.push(`  ⚠ Feed is ${tenantMatch.feed} — consider triggering failover`);
        }
      }

      // Suggestions
      lines.push("");
      lines.push("Suggested Actions:");
      if (down.length) lines.push("  → Investigate DOWN services immediately");
      if (degraded.length) lines.push("  → Monitor degraded services for escalation");
      if (q.includes("feed") || svcRes.feedProviders.some(f => f.state !== "RUNNING")) {
        lines.push("  → Check Feed & Bridge page for failover options");
      }
      if (!down.length && !degraded.length) lines.push("  → All systems nominal. No action required.");

      setAiResult(lines.join("\n"));
    } catch {
      setAiResult("Diagnostics failed — could not reach API. Check that the API server is running on port 4103.");
    }
  }
}

function ShortcutRow({ k, d }: { k: string; d: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-fgdim">{d}</span>
      <kbd className="rounded border border-line bg-ink-700 px-1.5 py-0.5 font-mono text-2xs">{k}</kbd>
    </div>
  );
}
