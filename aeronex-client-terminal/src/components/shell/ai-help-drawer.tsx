"use client";
import * as React from "react";
import { Sparkles, Send, ShieldCheck, X, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useShell } from "./shell-context";
import { useApi } from "@/lib/use-api";
import { useRouter } from "next/navigation";
import { isSafeLocalPath } from "@/lib/safe-path";
import { resolveSupportReply, SUPPORT_SUGGESTIONS, type AccountSnapshot, type PositionLite, type TransactionLite } from "@/lib/ai-support";

type ApiAccount = {
  id: string;
  leverage: string;
  balance: number;
  equity: number;
  freeMargin: number;
  marginLevel: number | null;
};

type ApiPosition = {
  id: string;
  symbol: string;
  side: string;
  volume: number;
};

type ChatMessage = {
  role: "user" | "ai";
  text: string;
  tone?: "normal" | "unsafe" | "command";
};

export function AIHelpDrawer() {
  const router = useRouter();
  const { helpOpen, setHelpOpen, account } = useShell();
  const [prompt, setPrompt] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [status, setStatus] = React.useState<"idle" | "success" | "error">("idle");
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      role: "ai",
      text: "AI Support is ready. Ask platform FAQ, run safe commands like 'Open deposit page', or request account summaries such as balance, recent transactions, and open positions.",
    },
  ]);

  const { data: accounts } = useApi<ApiAccount[]>("/api/accounts");
  const selected = (accounts ?? []).find((a) => a.id === account) ?? (accounts ?? [])[0] ?? null;

  const positionPath = selected ? `/api/trades?status=OPEN&accountId=${selected.id}` : null;
  const txPath = selected ? `/api/transactions?accountId=${selected.id}&limit=5` : null;

  const { data: positions } = useApi<ApiPosition[]>(positionPath);
  const { data: transactions } = useApi<TransactionLite[]>(txPath);

  const ctx = React.useMemo(
    () => ({
      account: selected as AccountSnapshot | null,
      positions: (positions ?? []) as PositionLite[],
      transactions: transactions ?? [],
    }),
    [selected, positions, transactions]
  );

  if (!helpOpen) return null;

  function openRoute(path: string) {
    if (!isSafeLocalPath(path)) return;
    setHelpOpen(false);
    router.push(path);
  }

  async function send(text: string) {
    const input = text.trim();
    if (!input) return;

    setIsLoading(true);
    setStatus("idle");
    try {
      const reply = resolveSupportReply(input, ctx);
      await Promise.resolve();
      setMessages((m) => [
        ...m,
        { role: "user", text: input },
        {
          role: "ai",
          text: reply.text,
          tone: reply.mode === "unsafe" ? "unsafe" : reply.mode === "command" ? "command" : "normal",
        },
      ]);

      if (reply.navigateTo) {
        openRoute(reply.navigateTo);
      }
      setStatus("success");
      setPrompt("");
    } catch {
      setStatus("error");
      setMessages((m) => [
        ...m,
        { role: "user", text: input },
        { role: "ai", text: "Assistant temporarily unavailable. Please try again.", tone: "unsafe" },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  const usedMargin = selected ? Math.max(0, Number(selected.equity) - Number(selected.freeMargin)) : 0;

  return (
    <aside className="flex w-[380px] max-w-[92vw] shrink-0 flex-col border-l border-line bg-ink-900">
      <div className="flex items-center justify-between border-b border-line bg-ink-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-brand-400" />
          <span className="text-xs font-semibold">AI Support</span>
          <Badge tone="brand">FAQ · Commands · Account</Badge>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => openRoute("/ai-help")} className="rounded border border-line px-2 py-1 text-2xs text-fgdim hover:bg-ink-700 hover:text-fg">Open Full Page</button>
          <button title="Close AI Help" aria-label="Close AI Help" onClick={() => setHelpOpen(false)} className="text-fgdim hover:text-fg">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        <div className="rounded border border-good/30 bg-good/5 p-2 text-2xs text-good">
          <ShieldCheck className="mr-1 inline h-3 w-3" />
          Compliance-safe: no market advice, no directional signals, no trade recommendations.
        </div>

        <div className="space-y-2">
          {messages.map((m, i) => (
            <div
              key={i}
              className={
                m.role === "user"
                  ? "ml-8 rounded border border-brand-500/30 bg-brand-500/10 p-2"
                  : m.tone === "unsafe"
                  ? "mr-8 rounded border border-warn/30 bg-warn/10 p-2 text-warn"
                  : m.tone === "command"
                  ? "mr-8 rounded border border-brand-500/25 bg-brand-500/10 p-2 text-brand-300"
                  : "mr-8 rounded border border-line bg-ink-800 p-2"
              }
            >
              {m.text}
            </div>
          ))}
        </div>

        {selected ? (
          <section>
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Account snapshot</div>
            <div className="grid grid-cols-2 gap-2 rounded border border-line bg-ink-800 p-2 text-2xs">
              <div><div className="text-fgdim">Account</div><div className="mono-tab">{selected.id}</div></div>
              <div><div className="text-fgdim">Leverage</div><div className="mono-tab">{selected.leverage}</div></div>
              <div><div className="text-fgdim">Balance</div><div className="mono-tab">${selected.balance?.toLocaleString() ?? "—"}</div></div>
              <div><div className="text-fgdim">Equity</div><div className="mono-tab">${selected.equity?.toLocaleString() ?? "—"}</div></div>
              <div><div className="text-fgdim">Used Margin</div><div className="mono-tab">${usedMargin.toLocaleString()}</div></div>
              <div><div className="text-fgdim">Margin Level</div><div className="mono-tab">{selected.marginLevel != null ? `${selected.marginLevel}%` : "—"}</div></div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-2xs">
              <button onClick={() => openRoute(`/accounts/${selected.id}`)} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open account details</button>
              <button onClick={() => openRoute("/positions")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open positions</button>
              <button onClick={() => openRoute("/funds/history")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open transactions</button>
              <button onClick={() => openRoute("/support/tickets")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open support tickets</button>
            </div>
          </section>
        ) : (
          <section>
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Account snapshot</div>
            <div className="rounded border border-line bg-ink-800 p-2 text-2xs text-fgdim">No accounts are currently available on this profile.</div>
          </section>
        )}

        <section>
          <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Suggested prompts</div>
          <div className="space-y-1">
            {SUPPORT_SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => void send(s)}
                className="flex w-full items-center justify-between rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-2xs text-fgdim hover:bg-ink-700 hover:text-fg"
              >
                <span>{s}</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="border-t border-line bg-ink-800 p-2">
        <div className="mb-1 text-2xs" data-testid="ai-drawer-status">
          {isLoading && <span className="text-brand-300">Processing request...</span>}
          {!isLoading && status === "success" && <span className="text-good">Response ready.</span>}
          {!isLoading && status === "error" && <span className="text-warn">Request failed. Retry in a moment.</span>}
        </div>
        <div className="flex items-center gap-2 rounded border border-line bg-ink-700 px-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void send(prompt)}
            placeholder="Ask FAQ, run a command, or request account help…"
            className="h-7 flex-1 bg-transparent text-xs text-fg focus:outline-none"
            disabled={isLoading}
          />
          <Button variant="brand" size="sm" onClick={() => void send(prompt)} disabled={isLoading}>
            <Send className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
