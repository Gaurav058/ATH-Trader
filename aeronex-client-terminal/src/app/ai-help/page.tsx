"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { useShell } from "@/components/shell/shell-context";
import { useRouter } from "next/navigation";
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

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  tone?: "normal" | "unsafe" | "command";
};

export default function Page() {
  const router = useRouter();
  const { account } = useShell();
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [status, setStatus] = React.useState<"idle" | "success" | "error">("idle");
  const [statusMessage, setStatusMessage] = React.useState("");
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const { data: accounts } = useApi<ApiAccount[]>("/api/accounts");
  const selected = (accounts ?? []).find((a) => a.id === account) ?? (accounts ?? [])[0] ?? null;
  const { data: positions } = useApi<ApiPosition[]>(selected ? `/api/trades?status=OPEN&accountId=${selected.id}` : null);
  const { data: transactions } = useApi<TransactionLite[]>(selected ? `/api/transactions?accountId=${selected.id}&limit=5` : null);

  const ctx = React.useMemo(
    () => ({
      account: selected as AccountSnapshot | null,
      positions: (positions ?? []) as PositionLite[],
      transactions: transactions ?? [],
    }),
    [selected, positions, transactions]
  );

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q) return;
    setIsLoading(true);
    setStatus("idle");
    setStatusMessage("");
    try {
      const reply = resolveSupportReply(q, ctx);
      await Promise.resolve();
      setMessages((prev) => [
        ...prev,
        { id: `q-${Date.now()}`, role: "user", content: q },
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: reply.text,
          tone: reply.mode === "unsafe" ? "unsafe" : reply.mode === "command" ? "command" : "normal",
        },
      ]);
      setStatus("success");
      setStatusMessage("Assistant response ready.");
      if (reply.navigateTo) router.push(reply.navigateTo);
      setInput("");
    } catch {
      setStatus("error");
      setStatusMessage("Assistant is temporarily unavailable. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Tools", "AI Help Assistant"]}
        title="AI Help Assistant"
        actions={<Badge tone="brand">FAQ · Commands · Account</Badge>}
      />

      <Card>
        <CardHeader title="Operational Scope" />
        <CardBody className="text-xs text-fgdim">
          <p>
            This assistant handles platform FAQ, safe navigation commands, and read-only account help.
            It will refuse market advice, directional signals, and trade recommendations.
          </p>
          <div className="mt-3 flex items-center gap-1 text-good">
            <ShieldCheck className="h-3.5 w-3.5" /> Compliance-safe support assistant.
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader title="Suggested Prompts" right={<Badge tone="good">Safe</Badge>} />
          <CardBody>
            <div className="space-y-1.5 text-xs">
              {SUPPORT_SUGGESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => void ask(q)}
                  className="w-full rounded border border-line bg-ink-800 px-3 py-2 text-left text-fgdim hover:bg-ink-700 hover:text-fg"
                >
                  {q}
                </button>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Current Account" right={<Badge tone="brand">Read-only</Badge>} />
          <CardBody className="text-xs text-fgdim">
            {selected ? (
              <div className="space-y-1.5">
                <div>Account: <span className="mono-tab text-fg">{selected.id}</span></div>
                <div>Balance: <span className="mono-tab text-fg">${selected.balance.toLocaleString()}</span></div>
                <div>Equity: <span className="mono-tab text-fg">${selected.equity.toLocaleString()}</span></div>
                <div>Free Margin: <span className="mono-tab text-fg">${selected.freeMargin.toLocaleString()}</span></div>
                <div>Open Positions: <span className="mono-tab text-fg">{(positions ?? []).length}</span></div>
                <div>Recent Transactions: <span className="mono-tab text-fg">{(transactions ?? []).length}</span></div>
              </div>
            ) : (
              <div>No account selected.</div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Assistant Chat" />
        <CardBody className="space-y-3">
          <div className="max-h-96 overflow-y-auto rounded border border-line/50 bg-ink-900/50 p-3">
            {messages.length === 0 ? (
              <div className="text-center text-xs text-fgdim">Ask a question or run a safe command.</div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`mb-3 rounded px-3 py-2 text-xs ${
                      msg.role === "user"
                        ? "ml-8 bg-brand-500/20 text-fg"
                        : msg.tone === "unsafe"
                        ? "mr-8 border border-warn/30 bg-warn/10 text-warn"
                        : msg.tone === "command"
                        ? "mr-8 border border-brand-500/30 bg-brand-500/10 text-brand-300"
                        : "mr-8 bg-ink-800 text-fgdim"
                    }`}
                  >
                    <div className="mb-1 font-semibold">{msg.role === "user" ? "You" : "Assistant"}</div>
                    <div>{msg.content}</div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <div className="text-2xs" data-testid="ai-help-status">
            {isLoading && <span className="text-brand-300">Thinking...</span>}
            {!isLoading && status === "success" && <span className="text-good">{statusMessage}</span>}
            {!isLoading && status === "error" && <span className="text-warn">{statusMessage}</span>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a FAQ, command, or account-help request..."
              className="flex-1 rounded border border-line bg-ink-800 px-3 py-2 text-xs text-fg placeholder-fgdim focus:border-brand-500 focus:outline-none"
              disabled={isLoading}
            />
            <Button type="submit" disabled={!input.trim() || isLoading} variant="brand" size="sm" className="flex items-center gap-1">
              <Send className="h-3 w-3" />
              {isLoading ? "Sending..." : "Send"}
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
