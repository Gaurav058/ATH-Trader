"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, FileText, User, TrendingUp, Wallet, Bell, LifeBuoy, Building2 } from "lucide-react";
import { apiGet, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { useShell } from "@/components/shell/shell-context";

type Hit = { kind: string; id: string; title: string; subtitle?: string; href: string; badge?: string };
type Resp = { query: string; results: Hit[] };

const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  tenant: Building2,
  client: User,
  account: Wallet,
  trade: TrendingUp,
  symbol: TrendingUp,
  notice: Bell,
  ticket: LifeBuoy,
};

export function CommandPalette() {
  const router = useRouter();
  const { cmdOpen, setCmdOpen } = useShell();
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState<Hit[]>([]);
  const [err, setErr] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Global ⌘K / Ctrl+K hotkey
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen(!cmdOpen);
      } else if (e.key === "Escape" && cmdOpen) {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cmdOpen, setCmdOpen]);

  React.useEffect(() => {
    if (cmdOpen) setTimeout(() => inputRef.current?.focus(), 10);
    else { setQ(""); setHits([]); setActive(0); setErr(null); }
  }, [cmdOpen]);

  // Debounced search
  React.useEffect(() => {
    if (!cmdOpen) return;
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    setLoading(true); setErr(null);
    const handle = setTimeout(() => {
      apiGet<Resp>(`/api/search?q=${encodeURIComponent(term)}&limit=6`)
        .then((r) => { setHits(r.results); setActive(0); })
        .catch((e) => setErr(e instanceof ApiError ? e.message : "Search failed"))
        .finally(() => setLoading(false));
    }, 160);
    return () => clearTimeout(handle);
  }, [q, cmdOpen]);

  function pick(hit: Hit) {
    setCmdOpen(false);
    router.push(hit.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && hits[active]) { e.preventDefault(); pick(hits[active]); }
  }

  if (!cmdOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 p-6 pt-[12vh]" onMouseDown={() => setCmdOpen(false)}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-md border border-line bg-ink-800 shadow-drop panel-glow"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line bg-ink-900 px-3 py-2">
          <Search className="h-4 w-4 text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search tenants, symbols, tickets, notices, clients, trades…"
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
          />
          <span className="rounded border border-line px-1.5 py-0.5 text-2xs text-muted">ESC</span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {err && <div className="px-3 py-2 text-xs text-bad">{err}</div>}
          {loading && <div className="px-3 py-2 text-xs text-fgdim">Searching…</div>}
          {!loading && q.trim().length >= 2 && hits.length === 0 && !err && (
            <div className="px-3 py-6 text-center text-xs text-fgdim">No matches for &ldquo;{q}&rdquo;</div>
          )}
          {q.trim().length < 2 && (
            <div className="space-y-2 px-3 py-3 text-xs text-fgdim">
              <div className="font-semibold uppercase tracking-wider">Quick jumps</div>
              <Shortcut label="⌘K" desc="Toggle this palette" />
              <Shortcut label="⌘]" desc="Toggle right drawer" />
              <Shortcut label="⌘/" desc="Focus search" />
              <Shortcut label="⌘J" desc="AI command console" />
            </div>
          )}
          {hits.map((h, i) => {
            const Icon = KIND_ICON[h.kind] ?? FileText;
            return (
              <button
                key={`${h.kind}:${h.id}`}
                onClick={() => pick(h)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex w-full items-center gap-3 border-t border-line px-3 py-2 text-left text-xs",
                  i === active ? "bg-ink-700" : "hover:bg-ink-700/60",
                )}
              >
                <Icon className="h-4 w-4 text-fgdim" />
                <div className="flex-1">
                  <div className="font-medium text-fg">{h.title}</div>
                  {h.subtitle && <div className="text-2xs text-fgdim">{h.subtitle}</div>}
                </div>
                <span className="rounded border border-line px-1.5 py-0.5 text-2xs uppercase text-fgdim">{h.kind}</span>
                {h.badge && <span className="rounded bg-ink-900 px-1.5 py-0.5 text-2xs text-fgdim">{h.badge}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Shortcut({ label, desc }: { label: string; desc: string }) {
  return (
    <div className="flex items-center justify-between">
      <span>{desc}</span>
      <span className="rounded border border-line px-1.5 py-0.5 font-mono text-2xs">{label}</span>
    </div>
  );
}
