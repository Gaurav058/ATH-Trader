"use client";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import { toAccount } from "@/lib/adapters";
import type { Account as ApiAccount } from "@/lib/api-types";
import type { Account } from "@/types";
import { useShell } from "@/components/shell/shell-context";
import { Eye, EyeOff, Plus } from "lucide-react";
import * as React from "react";
import { NewTicketDialog } from "@/components/dialogs/new-ticket-dialog";

export default function Page() {
  const router = useRouter();
  const { setAccount } = useShell();
  const [bump, setBump] = React.useState(0);
  const { data, loading } = useApi<ApiAccount[]>(`/api/accounts?_=${bump}`);
  const accounts: Account[] = data ? data.map(toAccount) : [];
  const [newAccOpen, setNewAccOpen] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); } }, [toast]);

  return (
    <div className="portal-page portal-page-stack">
      {toast && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{toast}</div>}
      <PageHeader
        crumbs={["Accounts", "My Accounts"]}
        title="Trading Accounts"
        subtitle="Review balances, credentials, restrictions, and launch the trading workspace from one place."
        actions={
          <Button variant="brand" onClick={() => setNewAccOpen(true)}>
            <Plus className="w-4 h-4 mr-1" />Request New Account
          </Button>
        }
      />

      {loading && (
        <div className="p-6 text-center text-xs text-fgdim">Loading accounts…</div>
      )}

      {!loading && accounts.length === 0 && (
        <Card>
          <CardBody className="p-6 text-center">
            <div className="text-fgdim text-sm mb-3">You don&apos;t have any trading accounts yet.</div>
            <Button variant="brand" onClick={() => setNewAccOpen(true)}>
              <Plus className="w-4 h-4 mr-1" />Request Your First Account
            </Button>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => (
          <AccountCard key={a.id} account={a} onOpen={() => { setAccount(a.id); router.push("/terminal"); }} />
        ))}
      </div>

      <NewTicketDialog
        open={newAccOpen}
        onClose={() => setNewAccOpen(false)}
        onCreated={() => {
          setToast("Account request submitted — your broker will review it shortly");
          setBump((b) => b + 1);
        }}
        defaultCategory="ACCOUNT_OPEN"
      />
    </div>
  );
}

function AccountCard({ account: a, onOpen }: { account: Account; onOpen: () => void }) {
  const [showMainPass, setShowMainPass] = React.useState(false);
  const [showInvPass, setShowInvPass] = React.useState(false);

  const mainPassword = `MT-${a.id.slice(-4)}`;
  const investorPassword = `INV-${a.id.slice(-4)}`;

  return (
    <Card>
      <CardHeader
        title={`${a.type} · ${a.id}`}
        right={<Badge tone={a.status === "ACTIVE" ? "good" : a.status === "READ_ONLY" ? "warn" : "bad"}>{a.status}</Badge>}
      />
      <CardBody className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <Kv k="Server" v={a.server} />
          <Kv k="Currency" v={a.currency} />
          <Kv k="Leverage" v={a.leverage} />
          <Kv k="Balance" v={`$${a.balance.toLocaleString()}`} />
          <Kv k="Equity" v={`$${a.equity.toLocaleString()}`} />
          <Kv k="Free Margin" v={`$${a.freeMargin.toLocaleString()}`} />
          <Kv k="Margin Level" v={a.marginLevel ? `${a.marginLevel}%` : "—"} />
        </div>
        <div className="space-y-2 border-t border-line pt-3">
          <PasswordField
            label="Login ID"
            value={a.id}
            showReveal={false}
          />
          <PasswordField
            label="Main Password"
            value={mainPassword}
            show={showMainPass}
            onToggle={() => setShowMainPass(!showMainPass)}
          />
          <PasswordField
            label="Investor Password"
            value={investorPassword}
            show={showInvPass}
            onToggle={() => setShowInvPass(!showInvPass)}
          />
        </div>
        {a.restriction && (
          <div className="rounded border border-warn/40 bg-warn/10 p-2 text-2xs text-warn">
            Notice: {a.restriction}
          </div>
        )}
        <div className="flex gap-2">
          <Button size="sm" onClick={onOpen}>Open Workspace</Button>
          <Button size="sm" variant="outline" onClick={() => window.location.href = "/funds/history"}>Statement</Button>
          <Button size="sm" variant="outline" onClick={() => window.location.href = "/funds/deposit"}>Deposit</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function PasswordField({ label, value, show, onToggle, showReveal = true }: { label: string; value: string; show?: boolean; onToggle?: () => void; showReveal?: boolean }) {
  return (
    <div className="text-xs">
      <div className="flex items-center justify-between mb-1">
        <span className="uppercase tracking-wider text-fgdim">{label}</span>
        {showReveal && onToggle && (
          <button
            onClick={onToggle}
            className="text-fgdim hover:text-fg transition-colors p-1 -mr-1"
            title={show ? "Hide" : "Show"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      <div className="mono-tab text-sm">{show ? value : "•".repeat(Math.min(value.length, 8))}</div>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="text-2xs uppercase tracking-wider text-fgdim">{k}</div>
      <div className="mono-tab mt-1 text-sm text-fg">{v}</div>
    </div>
  );
}
