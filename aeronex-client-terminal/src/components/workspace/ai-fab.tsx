"use client";
import * as React from "react";
import { HelpCircle, X, Send, ChevronRight, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { isSafeLocalPath } from "@/lib/safe-path";
import { useApi } from "@/lib/use-api";
import { useShell } from "@/components/shell/shell-context";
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
  role: "user" | "assistant";
  text: string;
  tone?: "normal" | "unsafe" | "command";
};

export function AIFab() {
  const router = useRouter();
  const { helpOpen, setHelpOpen, account } = useShell();
  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [status, setStatus] = React.useState<"idle" | "success" | "error">("idle");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);

  const { data: accounts } = useApi<ApiAccount[]>("/api/accounts");
  const selected = (accounts ?? []).find((a) => a.id === account) ?? (accounts ?? [])[0] ?? null;
  const { data: positions } = useApi<ApiPosition[]>(selected ? `/api/trades?status=OPEN&accountId=${selected.id}` : null);
  const { data: transactions } = useApi<TransactionLite[]>(selected ? `/api/transactions?accountId=${selected.id}&limit=5` : null);

  const context = React.useMemo(
    () => ({
      account: selected as AccountSnapshot | null,
      positions: (positions ?? []) as PositionLite[],
      transactions: transactions ?? [],
    }),
    [selected, positions, transactions]
  );

  const send = React.useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setIsLoading(true);
    setStatus("idle");
    try {
      const reply = resolveSupportReply(text, context);
      await Promise.resolve();
      setMessages((prev) => [
        ...prev,
        { role: "user", text },
        {
          role: "assistant",
          text: reply.text,
          tone: reply.mode === "unsafe" ? "unsafe" : reply.mode === "command" ? "command" : "normal",
        },
      ]);
      if (reply.navigateTo && isSafeLocalPath(reply.navigateTo)) {
        setHelpOpen(false);
        router.push(reply.navigateTo);
      }
      setInput("");
      setStatus("success");
    } catch {
      setStatus("error");
      setMessages((prev) => [
        ...prev,
        { role: "user", text },
        { role: "assistant", text: "Assistant temporarily unavailable. Please retry.", tone: "unsafe" },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [context, router, setHelpOpen]);

  return (
    <>
      {helpOpen && (
        <div
          className="absolute bottom-[96px] right-[18px] z-40 flex h-[min(560px,calc(100%-120px))] w-[380px] max-w-[94vw] flex-col overflow-hidden rounded-[14px] border border-line bg-ink-800 shadow-[0_30px_80px_-10px_rgba(0,0,0,0.6)]"
          role="dialog"
          aria-label="AI Support"
        >
          <div className="flex items-center gap-2 border-b border-line bg-ink-700 px-3 py-2">
            <HelpCircle className="h-4 w-4 text-brand-400" />
            <span className="text-xs font-semibold">AI Support</span>
            <span className="text-2xs font-semibold text-good">FAQ · Commands · Account</span>
            <span className="flex-1" />
            <button
              onClick={() => {
                setHelpOpen(false);
                router.push("/ai-help");
              }}
              className="rounded border border-line px-2 py-1 text-2xs text-fgdim hover:bg-ink-600 hover:text-fg"
            >
              Full Page
            </button>
            <button onClick={() => setHelpOpen(false)} className="text-fgdim hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="border-b border-line px-3 py-2 text-2xs text-fgdim">
            <ShieldCheck className="mr-1 inline h-3 w-3 text-good" />
            Compliance-safe: no market advice, no directional signals.
          </div>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
            {messages.length === 0 ? (
              <div className="rounded border border-line bg-ink-700 px-3 py-2 text-xs text-fgdim">Ask a FAQ, request account help, or run a safe navigation command.</div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={`${m.role}-${idx}`}
                  className={
                    m.role === "user"
                      ? "ml-8 rounded border border-brand-500/40 bg-brand-500/10 px-3 py-2 text-xs"
                      : m.tone === "unsafe"
                      ? "mr-8 rounded border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn"
                      : m.tone === "command"
                      ? "mr-8 rounded border border-brand-500/30 bg-brand-500/10 px-3 py-2 text-xs text-brand-300"
                      : "mr-8 rounded border border-line bg-ink-700 px-3 py-2 text-xs"
                  }
                >
                  {m.text}
                </div>
              ))
            )}

            <div className="mt-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Suggested prompts</div>
            {SUPPORT_SUGGESTIONS.slice(0, 6).map((q) => (
              <button
                key={q}
                onClick={() => void send(q)}
                className="flex items-center justify-between rounded-md border border-line bg-ink-700 px-3 py-1.5 text-left text-xs text-fgdim hover:bg-ink-600 hover:text-fg"
              >
                <span>{q}</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
          <div className="border-t border-line px-2 pt-2 text-2xs" data-testid="ai-fab-status">
            {isLoading && <span className="text-brand-300">Processing request...</span>}
            {!isLoading && status === "success" && <span className="text-good">Response ready.</span>}
            {!isLoading && status === "error" && <span className="text-warn">Request failed. Retry in a moment.</span>}
          </div>
          <div className="flex gap-2 p-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void send(input)}
              placeholder="Ask a platform or account question…"
              className="h-7 flex-1 rounded-md border border-line bg-ink-700 px-2 text-xs focus:outline-none"
              disabled={isLoading}
            />
            <button
              onClick={() => void send(input)}
              disabled={isLoading}
              className="grid h-7 w-7 place-items-center rounded-md bg-brand-500 text-ink-900 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setHelpOpen(!helpOpen)}
        title="AI Support"
        className="absolute bottom-[16px] right-[16px] z-40 grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-ink-900 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),0_0_0_1px_rgba(249,115,22,0.35)] transition-transform hover:scale-105"
      >
        {helpOpen ? <X className="h-4 w-4" /> : <span className="text-[14px] font-bold">@</span>}
        <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-good ring-2 ring-ink-800" />
      </button>
    </>
  );
}
