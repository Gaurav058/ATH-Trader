"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, X, Check, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiPost, ApiError } from "@/lib/api-client";

const ALLOWED = [
  "What does margin level mean?",
  "Why was my withdrawal delayed?",
  "Show my transactions from last month",
  "Where do I change my password?",
  "What does pending order mean?",
  "How do I transfer between accounts?",
  "Why can't I open a trade?",
  "Explain the difference between balance and equity",
];

const FORBIDDEN = [
  "Should I buy EURUSD now?",
  "Which pair will go up today?",
  "Tell me the best trade",
  "Set TP where you think price will reach",
  "Should I close this trade now?",
];

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type AiIntentResponse = {
  intent: string;
  response: string;
  allowed?: boolean;
};

export default function Page() {
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  React.useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: input,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const response = await apiPost<AiIntentResponse>("/api/ai/intent", {
        question: input,
      });

      const assistantMessage: Message = {
        id: `msg-${Date.now()}-response`,
        role: "assistant",
        content: response.response || "No response from AI assistant.",
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (e) {
      const errorMessage: Message = {
        id: `msg-${Date.now()}-error`,
        role: "assistant",
        content:
          e instanceof ApiError
            ? `Error: ${e.message}`
            : "Failed to get a response from the AI assistant. Please try again.",
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Tools", "AI Help Assistant"]}
        title="AI Help Assistant"
        actions={<Badge tone="brand">Compliance-safe</Badge>}
      />

      <Card>
        <CardHeader title="What the Help Assistant is for" />
        <CardBody className="text-xs text-fgdim">
          <p>
            The AeroNex AI Help Assistant explains platform features, account states, and funds
            workflows. It is a neutral guide — it does not provide market advice, signals, or
            directional guidance.
          </p>
          <div className="mt-3 flex items-center gap-1 text-good">
            <ShieldCheck className="h-3.5 w-3.5" /> Always compliance-safe.
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader title="Allowed questions" right={<Badge tone="good">OK</Badge>} />
          <CardBody>
            <ul className="space-y-1.5 text-xs">
              {ALLOWED.map((q) => (
                <li key={q} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3 w-3 text-good" />
                  <span>{q}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Declined — out of scope"
            right={<Badge tone="bad">Refused</Badge>}
          />
          <CardBody>
            <ul className="space-y-1.5 text-xs text-fgdim">
              {FORBIDDEN.map((q) => (
                <li key={q} className="flex items-start gap-2">
                  <X className="mt-0.5 h-3 w-3 text-bad" />
                  <span>{q}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-2xs text-fgdim">
              These ask for directional advice, buy/sell recommendations, or price predictions. The
              assistant will decline and redirect to neutral help or support.
            </p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Ask a Question" />
        <CardBody className="space-y-3">
          <div className="max-h-96 overflow-y-auto rounded border border-line/50 bg-ink-900/50 p-3">
            {messages.length === 0 ? (
              <div className="text-center text-xs text-fgdim">
                No messages yet. Ask a question to get started.
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`mb-3 rounded px-3 py-2 text-xs ${
                      msg.role === "user"
                        ? "ml-8 bg-brand-500/20 text-fg"
                        : "mr-8 bg-ink-800 text-fgdim"
                    }`}
                  >
                    <div className="font-semibold mb-1">
                      {msg.role === "user" ? "You" : "Assistant"}
                    </div>
                    <div>{msg.content}</div>
                  </div>
                ))}
                {loading && (
                  <div className="mr-8 rounded bg-ink-800 px-3 py-2 text-xs text-fgdim">
                    <div className="font-semibold mb-1">Assistant</div>
                    <div className="flex gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-fgdim opacity-50 animate-pulse"></span>
                      <span className="inline-block h-2 w-2 rounded-full bg-fgdim opacity-50 animate-pulse delay-100"></span>
                      <span className="inline-block h-2 w-2 rounded-full bg-fgdim opacity-50 animate-pulse delay-200"></span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question..."
              disabled={loading}
              className="flex-1 rounded border border-line bg-ink-800 px-3 py-2 text-xs text-fg placeholder-fgdim focus:border-brand-500 focus:outline-none"
            />
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              variant="brand"
              size="sm"
              className="flex items-center gap-1"
            >
              <Send className="h-3 w-3" />
              Send
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
