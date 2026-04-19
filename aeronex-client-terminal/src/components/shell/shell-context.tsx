"use client";
import * as React from "react";

type Ctx = {
  account: string;
  setAccount: (v: string) => void;
  activeSymbol: string;
  setActiveSymbol: (v: string) => void;
  timeframe: "M1"|"M5"|"M15"|"H1"|"H4"|"D1"|"W1";
  setTimeframe: (v: Ctx["timeframe"]) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  oneClickTrading: boolean;
  setOneClickTrading: (v: boolean) => void;
  /** Read-only — set by broker, not changeable by client */
  positionMode: "HEDGING" | "NETTING";
};

const C = React.createContext<Ctx | null>(null);

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = React.useState("100234");
  const [activeSymbol, setActiveSymbol] = React.useState("XAUUSD");
  const [timeframe, setTimeframe] = React.useState<Ctx["timeframe"]>("H1");
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [oneClickTrading, setOneClickTrading] = React.useState(false);
  // positionMode is broker-controlled — read from account config, default HEDGING
  const [positionMode, setPositionModeInternal] = React.useState<"HEDGING" | "NETTING">("HEDGING");

  // Fetch positionMode from the selected account's broker configuration
  React.useEffect(() => {
    if (!account) return;
    fetch(`/api/accounts/${account}`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.positionMode === "NETTING" || data?.positionMode === "HEDGING") {
          setPositionModeInternal(data.positionMode);
        }
      })
      .catch(() => { /* keep default */ });
  }, [account]);

  return (
    <C.Provider value={{ account, setAccount, activeSymbol, setActiveSymbol, timeframe, setTimeframe, helpOpen, setHelpOpen, oneClickTrading, setOneClickTrading, positionMode }}>
      {children}
    </C.Provider>
  );
}
export function useShell() {
  const v = React.useContext(C);
  if (!v) throw new Error("ShellProvider missing");
  return v;
}
