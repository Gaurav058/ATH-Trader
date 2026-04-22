"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { useShell } from "@/components/shell/shell-context";
import { apiGet } from "@/lib/api-client";
import { useRouter } from "next/navigation";

type FloatPayload = {
  totalPnl: number;
  equity: number;
  balance: number;
  marginUsed: number;
  freeMargin: number;
  marginLevel: number | null;
  positions: number;
};

export function AccountStrip() {
  const { account } = useShell();
  const router = useRouter();
  const [data, setData] = React.useState<FloatPayload | null>(null);

  React.useEffect(() => {
    const acctQ = account ? `?accountId=${account}` : "";
    const poll = () => {
      apiGet<FloatPayload>(`/api/trades/floating-pnl${acctQ}`)
        .then(setData)
        .catch(() => {});
    };
    poll();
    const t = setInterval(poll, 3000);
    const onTrade = () => poll();
    window.addEventListener("trades-created", onTrade);
    return () => { clearInterval(t); window.removeEventListener("trades-created", onTrade); };
  }, [account]);

  const balance = data?.balance ?? 0;
  const equity = data?.equity ?? balance;
  const pnl = data?.totalPnl ?? 0;
  const marginUsed = data?.marginUsed ?? 0;
  const freeMargin = data?.freeMargin ?? equity;
  const marginLevel = data?.marginLevel;
  const marginPct = balance > 0 ? (marginUsed / balance) * 100 : 0;
  const exposure = Math.min(100, Math.max(0, marginPct));

  const fmt = (n: number) => {
    const abs = Math.abs(n);
    return `$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="account-strip">
      <div className="cell">
        <span className="l">Balance</span>
        <span className="v">{fmt(balance)}</span>
      </div>
      <div className="cell">
        <span className="l">Equity</span>
        <span className="v">{fmt(equity)}</span>
      </div>
      <div className="cell">
        <span className="l">Open P&L</span>
        <span className={`v ${pnl >= 0 ? "pos" : "neg"}`}>
          {pnl >= 0 ? "+" : "-"}{fmt(pnl)}
        </span>
      </div>
      <div className="cell">
        <span className="l">Margin Used</span>
        <span className="v">
          {fmt(marginUsed)}
          <small style={{ fontSize: 9, color: "var(--fg-2)", fontWeight: 500, marginLeft: 3 }}>
            {marginPct.toFixed(1)}%
          </small>
        </span>
      </div>
      <div className="cell">
        <span className="l">Free Margin</span>
        <span className="v">{fmt(freeMargin)}</span>
      </div>
      <div className="cell">
        <span className="l">Margin Level</span>
        <span className={`v ${marginLevel && marginLevel > 200 ? "pos" : marginLevel && marginLevel < 100 ? "neg" : ""}`}>
          {marginLevel != null ? `${marginLevel.toFixed(2)}%` : "—"}
        </span>
      </div>
      <div className="cell">
        <span className="l">Exposure</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div className="account-strip-meter">
            <div className="account-strip-meter-fill" style={{ width: `${exposure}%` }} />
          </div>
          <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--fg-1)" }}>
            {exposure.toFixed(0)}%
          </span>
        </div>
      </div>
      <div className="account-strip-actions">
        <button onClick={() => router.push("/funds/deposit")} className="t-btn ghost">
          <Plus size={12} /> Deposit
        </button>
        <button onClick={() => router.push("/funds/withdraw")} className="t-btn ghost">
          Withdraw
        </button>
      </div>
    </div>
  );
}
