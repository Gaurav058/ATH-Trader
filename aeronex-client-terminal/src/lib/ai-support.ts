export type SupportIntent = "faq" | "command" | "account" | "unsafe" | "fallback";

export type AccountSnapshot = {
  id: string;
  leverage: string;
  balance: number;
  equity: number;
  freeMargin: number;
  marginLevel: number | null;
};

export type TransactionLite = {
  id: string;
  kind: string;
  amount: number;
  createdAt: string;
};

export type PositionLite = {
  id: string;
  symbol: string;
  side: string;
  volume: number;
};

export type SupportContext = {
  account: AccountSnapshot | null;
  positions: PositionLite[];
  transactions: TransactionLite[];
};

export type SupportReply = {
  mode: SupportIntent;
  text: string;
  navigateTo?: string;
};

export const SUPPORT_SUGGESTIONS = [
  "What is margin level?",
  "What is free margin?",
  "How do I close a trade?",
  "What is stop loss?",
  "Why was withdrawal delayed?",
  "How do I transfer between accounts?",
  "Open deposit page",
  "Go to positions",
  "Open withdrawal history",
  "Show transactions",
  "Open support tickets",
  "Show my balance",
  "Show my recent transactions",
  "Show my open positions",
  "Explain margin level",
];

const UNSAFE_RE = /\b(buy|sell|long|short|signal|price target|predict|forecast|should i|best trade|entry now)\b/i;

type CommandMapItem = {
  test: RegExp;
  path: string;
  label: string;
};

const COMMANDS: CommandMapItem[] = [
  { test: /\b(open|go to|show)\s+(trading terminal|terminal)\b/i, path: "/terminal", label: "Trading Terminal" },
  { test: /\b(open|go to|show)\s+(dashboard)\b/i, path: "/accounts/performance", label: "Dashboard" },
  { test: /\b(open|go to|show)\s+(positions|open positions)\b/i, path: "/positions", label: "Positions" },
  { test: /\b(open|go to|show)\s+(orders)\b/i, path: "/orders", label: "Orders" },
  { test: /\b(open|go to|show)\s+(history|trade history)\b/i, path: "/history", label: "History" },
  { test: /\b(open|go to|show)\s+(deposit|deposit page)\b/i, path: "/funds/deposit", label: "Deposit" },
  { test: /\b(open|go to|show)\s+(withdraw|withdrawal|withdrawal history|funds history|transactions?)\b/i, path: "/funds/history", label: "Transaction History" },
  { test: /\b(open|go to|show)\s+(transfer|internal transfer)\b/i, path: "/funds/transfer", label: "Internal Transfer" },
  { test: /\b(open|go to|show)\s+(support|support tickets?|tickets?)\b/i, path: "/support/tickets", label: "Support Tickets" },
  { test: /\b(open|go to|show)\s+(settings|preferences|security)\b/i, path: "/settings/preferences", label: "Settings" },
];

export function resolveSupportReply(input: string, ctx: SupportContext): SupportReply {
  const q = input.trim();
  const lower = q.toLowerCase();

  if (!q) return { mode: "fallback", text: "Please enter a question or command." };

  if (UNSAFE_RE.test(lower)) {
    return {
      mode: "unsafe",
      text: "I can't provide market advice, signals, or directional recommendations. I can help with platform workflows, account status, margin explanations, and safe navigation commands.",
    };
  }

  for (const item of COMMANDS) {
    if (item.test.test(q)) {
      return {
        mode: "command",
        text: `Opening ${item.label}.`,
        navigateTo: item.path,
      };
    }
  }

  if (lower.includes("show my balance") || lower.includes("my balance") || lower.includes("account balance")) {
    if (!ctx.account) return { mode: "account", text: "No trading account is currently selected." };
    return {
      mode: "account",
      text: `Account ${ctx.account.id}: Balance ${fmtMoney(ctx.account.balance)}, Equity ${fmtMoney(ctx.account.equity)}, Free Margin ${fmtMoney(ctx.account.freeMargin)}.`,
    };
  }

  if (
    lower.includes("show my recent transactions") ||
    lower.includes("show my transactions") ||
    lower.includes("my transactions") ||
    lower.includes("recent transactions") ||
    lower.includes("show transactions")
  ) {
    if (!ctx.transactions.length) return { mode: "account", text: "No recent transactions found on the selected account." };
    const top = ctx.transactions.slice(0, 3).map((t) => `${t.kind} ${signedMoney(t.amount)} (${fmtDate(t.createdAt)})`).join("; ");
    return {
      mode: "account",
      text: `Recent transactions: ${top}. You can open full history for more details.`,
      navigateTo: "/funds/history",
    };
  }

  if (lower.includes("show my open positions") || lower.includes("open positions")) {
    if (!ctx.positions.length) return { mode: "account", text: "You currently have no open positions on this account." };
    const top = ctx.positions.slice(0, 3).map((p) => `${p.side} ${p.volume} ${p.symbol}`).join("; ");
    return {
      mode: "account",
      text: `Open positions (${ctx.positions.length}): ${top}.`,
      navigateTo: "/positions",
    };
  }

  if (lower.includes("margin level") || lower.includes("free margin") || lower.includes("stop loss") || lower.includes("close trade") || lower.includes("withdrawal") || lower.includes("transfer")) {
    return {
      mode: "faq",
      text: faqAnswer(lower),
    };
  }

  return {
    mode: "fallback",
    text: "I can answer platform FAQ, execute safe navigation commands, and summarize read-only account details. Try: Open deposit page, Show my recent transactions, or Explain margin level.",
  };
}

function faqAnswer(lower: string): string {
  if (lower.includes("margin level")) {
    return "Margin Level = Equity / Used Margin x 100. A lower margin level means less buffer before margin-call or stop-out rules apply.";
  }
  if (lower.includes("free margin")) {
    return "Free Margin is available equity not currently tied to open positions. New orders consume free margin based on symbol, volume, and leverage.";
  }
  if (lower.includes("close trade")) {
    return "To close a trade, open Positions, select the position, and use Close. You can close at market or enter a custom close price when supported.";
  }
  if (lower.includes("stop loss")) {
    return "Stop Loss is a protective exit level. When market reaches that price, the platform submits a close request to limit further downside.";
  }
  if (lower.includes("withdrawal")) {
    return "Withdrawals can be delayed by compliance checks, destination verification, or broker approval queues. Check Funds History for status and then open a support ticket if needed.";
  }
  return "Use Funds > Internal Transfer to move balance between eligible accounts. Same-client transfers usually settle immediately, while restricted flows can require broker review.";
}

function fmtMoney(value: number): string {
  return `$${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function signedMoney(value: number): string {
  const num = Number(value);
  return `${num >= 0 ? "+" : ""}${fmtMoney(num).replace("$", "")}`;
}

function fmtDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString();
}
