"use client";
import * as React from "react";
import { Sparkles, Send, ShieldCheck, X, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useShell } from "./shell-context";
import { useApi } from "@/lib/use-api";
import { useRouter } from "next/navigation";

interface ApiAccount {
  id: string;
  login: string;
  leverage: string;
  balance: number;
  equity: number;
  freeMargin: number;
  marginLevel: number | null;
}

const SUGGESTIONS = [
  "What does margin level mean?",
  "Why was my withdrawal delayed?",
  "Show my transactions from last month",
  "Where do I change my password?",
  "What does pending order mean?",
  "How do I transfer between accounts?",
  "Why can't I open a trade?",
  "Explain the difference between balance and equity",
];

const ARTICLES = [
  "Understanding margin & equity",
  "Deposit & withdrawal timelines",
  "How to enable 2FA",
  "Reading your open positions table",
  "Resolving a blocked trade",
];

export function AIHelpDrawer() {
  const router = useRouter();
  const { helpOpen, setHelpOpen, account } = useShell();
  const [prompt, setPrompt] = React.useState("");
  const [messages, setMessages] = React.useState<{ role: "user" | "ai"; text: string; refusal?: boolean }[]>([
    {
      role: "ai",
      text:
        "Hi — I'm the AeroNex Help Assistant. I can answer common questions about platform features, account states, funds workflows, and route you to the right support area. For complex issues, please open a support ticket. I do not provide trading advice, signals, or market direction.",
    },
  ]);
  const { data: apiAccounts } = useApi<ApiAccount[]>("/api/accounts");
  const accts = apiAccounts ?? [];
  const a = accts.find((x) => x.id === account) ?? accts[0];
  const usedMargin = a ? Math.max(0, Number(a.equity) - Number(a.freeMargin)) : 0;

  if (!helpOpen) return null;

  function openRoute(path: string) {
    setHelpOpen(false);
    router.push(path);
  }

  function send(text: string) {
    if (!text.trim()) return;
    const adviceRegex = /\b(buy|sell|long|short|should i|recommend|best trade|signal|price target|predict|forecast)\b/i;
    const refusal = adviceRegex.test(text);
    const answer = refusal
      ? "I can't provide directional advice, trade recommendations or signals. I can, however, explain order types, margin, position sizing, and account restrictions — or route you to support."
      : neutralAnswer(text);
    setMessages((m) => [
      ...m,
      { role: "user", text },
      { role: "ai", text: answer, refusal },
    ]);
    setPrompt("");
  }

  return (
    <aside className="flex w-[380px] max-w-[92vw] shrink-0 flex-col border-l border-line bg-ink-900">
      <div className="flex items-center justify-between border-b border-line bg-ink-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-brand-400" />
          <span className="text-xs font-semibold">AI Help Assistant</span>
          <Badge tone="brand">Help · Neutral</Badge>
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
          Compliance-safe: no market advice, no signals, no directional guidance.
        </div>

        <div className="space-y-2">
          {messages.map((m, i) => (
            <div
              key={i}
              className={
                m.role === "user"
                  ? "ml-8 rounded border border-brand-500/30 bg-brand-500/10 p-2"
                  : m.refusal
                  ? "mr-8 rounded border border-warn/30 bg-warn/10 p-2 text-warn"
                  : "mr-8 rounded border border-line bg-ink-800 p-2"
              }
            >
              {m.text}
            </div>
          ))}
        </div>

        {a ? (
          <section>
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Account snapshot</div>
            <div className="grid grid-cols-2 gap-2 rounded border border-line bg-ink-800 p-2 text-2xs">
              <div><div className="text-fgdim">Account</div><div className="mono-tab">{a.id}</div></div>
              <div><div className="text-fgdim">Leverage</div><div className="mono-tab">{a.leverage}</div></div>
              <div><div className="text-fgdim">Balance</div><div className="mono-tab">${a.balance?.toLocaleString() ?? "—"}</div></div>
              <div><div className="text-fgdim">Equity</div><div className="mono-tab">${a.equity?.toLocaleString() ?? "—"}</div></div>
              <div><div className="text-fgdim">Used Margin</div><div className="mono-tab">${usedMargin.toLocaleString()}</div></div>
              <div><div className="text-fgdim">Margin Level</div><div className="mono-tab">{a.marginLevel != null ? a.marginLevel + "%" : "—"}</div></div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-2xs">
              <button onClick={() => openRoute(`/accounts/${a.id}`)} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open account details</button>
              <button onClick={() => openRoute("/positions")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Open trade terminal</button>
              <button onClick={() => openRoute("/funds/history")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Transaction history</button>
              <button onClick={() => openRoute("/support/tickets")} className="rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-fgdim hover:bg-ink-700 hover:text-fg">Contact support</button>
            </div>
          </section>
        ) : (
          <section>
            <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Account snapshot</div>
            <div className="rounded border border-line bg-ink-800 p-2 text-2xs text-fgdim">No accounts yet. Request one from the Accounts page.</div>
          </section>
        )}

        <section>
          <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Suggested questions</div>
          <div className="space-y-1">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="flex w-full items-center justify-between rounded border border-line bg-ink-800 px-2 py-1.5 text-left text-2xs text-fgdim hover:bg-ink-700 hover:text-fg"
              >
                <span>{s}</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-fgdim">Help articles</div>
          <ul className="space-y-1 text-2xs">
            {ARTICLES.map((article) => (
              <li key={article}>
                <button onClick={() => openRoute("/support/help")} className="text-left text-brand-400 hover:underline">{article}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="border-t border-line bg-ink-800 p-2">
        <div className="flex items-center gap-2 rounded border border-line bg-ink-700 px-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(prompt)}
            placeholder="Ask a platform or account question…"
            className="h-7 flex-1 bg-transparent text-xs text-fg focus:outline-none"
          />
          <Button variant="brand" size="sm" onClick={() => send(prompt)}>
            <Send className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </aside>
  );
}

function neutralAnswer(q: string): string {
  const lower = q.toLowerCase();
  if (lower.includes("margin level"))
    return "Margin Level = Equity ÷ Used Margin × 100%. It shows how much buffer your account has before margin call or stop-out thresholds apply.";
  if (lower.includes("balance") && lower.includes("equity"))
    return "Balance is your settled cash after closed trades and transfers. Equity is Balance plus the floating P/L of your open positions, so it moves live with the market.";
  if (lower.includes("withdrawal"))
    return "Withdrawals usually go through compliance and payment-method review before release. Open Funds → Transaction History to check status, then raise a support ticket if it is stalled.";
  if (lower.includes("password"))
    return "Go to Settings → Security to update your password and manage 2FA devices.";
  if (lower.includes("pending order"))
    return "A pending order waits for the market to reach your trigger price before becoming an active trade. It stays editable until it fills, expires, or is cancelled.";
  if (lower.includes("transfer"))
    return "Use Funds → Internal Transfer, choose the source and destination accounts, and enter the amount. Transfers are normally instant between eligible accounts.";
  if (lower.includes("can't") || lower.includes("cant") || lower.includes("open a trade"))
    return "Common reasons are insufficient free margin, symbol trading session limits, read-only account state, or a restriction notice. Open the trade terminal and your account notices to find the exact blocker.";
  if (lower.includes("transactions from last month"))
    return "Open Funds → Transaction History, set the date range to last month, and export the filtered table if you need a report.";
  return "I can explain platform features, account states, margin, funds workflows, and route you to the correct screen or support queue. Tell me what task you are trying to complete.";
}
