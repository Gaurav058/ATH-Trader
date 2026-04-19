"use client";

import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiPost, ApiError } from "@/lib/api-client";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  /** Pre-select ACCOUNT_OPEN category */
  defaultCategory?: string;
};

const CATEGORIES = [
  { value: "ACCOUNT_OPEN", label: "Open New Trading Account", icon: "🏦" },
  { value: "FUNDS", label: "Deposit / Withdrawal", icon: "💰" },
  { value: "KYC", label: "KYC / Verification", icon: "🪪" },
  { value: "TECHNICAL", label: "Technical Issue", icon: "🔧" },
  { value: "GENERAL", label: "General Inquiry", icon: "💬" },
];

const ACCOUNT_TYPES = ["LIVE", "DEMO", "IB", "PAMM", "MAM"];
const CURRENCIES = ["USD", "EUR", "GBP", "JPY", "AUD", "CHF"];
const LEVERAGES = ["1:50", "1:100", "1:200", "1:300", "1:400", "1:500"];
const SERVERS = ["PROD-01", "PROD-02", "DEMO-01"];

export function NewTicketDialog({ open, onClose, onCreated, defaultCategory }: Props) {
  const [step, setStep] = React.useState<"category" | "form">(defaultCategory ? "form" : "category");
  const [category, setCategory] = React.useState(defaultCategory ?? "");
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Account-open fields
  const [accType, setAccType] = React.useState("LIVE");
  const [accCurrency, setAccCurrency] = React.useState("USD");
  const [accLeverage, setAccLeverage] = React.useState("1:100");
  const [accServer, setAccServer] = React.useState("PROD-01");

  // Reset state when modal opens/closes
  React.useEffect(() => {
    if (open) {
      setStep(defaultCategory ? "form" : "category");
      setCategory(defaultCategory ?? "");
      setSubject("");
      setDescription("");
      setError(null);
      setAccType("LIVE"); setAccCurrency("USD"); setAccLeverage("1:100"); setAccServer("PROD-01");
    }
  }, [open, defaultCategory]);

  function selectCategory(cat: string) {
    setCategory(cat);
    if (cat === "ACCOUNT_OPEN") {
      setSubject("Request to Open New Trading Account");
    }
    setStep("form");
  }

  async function handleSubmit() {
    if (!subject.trim() && category !== "ACCOUNT_OPEN") {
      setError("Subject is required");
      return;
    }
    setBusy(true); setError(null);

    const payload: Record<string, unknown> = {
      category,
      module: category === "ACCOUNT_OPEN" ? "Accounts" : "Support",
      subject: subject || `${CATEGORIES.find(c => c.value === category)?.label ?? category} request`,
      description,
      priority: category === "ACCOUNT_OPEN" ? "P2" : "P3",
      severity: category === "ACCOUNT_OPEN" ? "MED" : "LOW",
    };

    if (category === "ACCOUNT_OPEN") {
      payload.requestPayload = {
        type: accType,
        currency: accCurrency,
        leverage: accLeverage,
        server: accServer,
      };
    }

    try {
      await apiPost("/api/tickets", payload);
      onCreated();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to create ticket");
    } finally {
      setBusy(false);
    }
  }

  const catLabel = CATEGORIES.find(c => c.value === category)?.label ?? category;

  return (
    <Modal open={open} onClose={onClose} title={step === "category" ? "New Support Ticket" : `New Ticket · ${catLabel}`} width={560}>
      {step === "category" ? (
        <div className="space-y-2">
          <div className="text-xs text-fgdim mb-3">What do you need help with?</div>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.value}
              onClick={() => selectCategory(cat.value)}
              className="flex w-full items-center gap-3 rounded border border-line bg-ink-900 p-3 text-left text-sm hover:bg-ink-700 hover:border-brand-500 transition-colors"
            >
              <span className="text-lg">{cat.icon}</span>
              <div>
                <div className="font-medium text-fg">{cat.label}</div>
                {cat.value === "ACCOUNT_OPEN" && (
                  <div className="text-2xs text-fgdim mt-0.5">Request a new LIVE, DEMO, IB, PAMM, or MAM account</div>
                )}
              </div>
              {cat.value === "ACCOUNT_OPEN" && <Badge tone="brand" className="ml-auto">Popular</Badge>}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Back to categories */}
          {!defaultCategory && (
            <button onClick={() => setStep("category")} className="text-2xs text-brand-400 hover:underline">
              ← Change category
            </button>
          )}

          {/* Account Open specific form */}
          {category === "ACCOUNT_OPEN" && (
            <>
              <div className="rounded border border-brand-500/30 bg-brand-500/5 p-3">
                <div className="text-xs font-medium text-fg mb-2">Account Configuration</div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-2xs text-fgdim mb-1 block">Account Type</span>
                    <select value={accType} onChange={(e) => setAccType(e.target.value)}
                      className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                      {ACCOUNT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-2xs text-fgdim mb-1 block">Base Currency</span>
                    <select value={accCurrency} onChange={(e) => setAccCurrency(e.target.value)}
                      className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                      {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-2xs text-fgdim mb-1 block">Leverage</span>
                    <select value={accLeverage} onChange={(e) => setAccLeverage(e.target.value)}
                      className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                      {LEVERAGES.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-2xs text-fgdim mb-1 block">Server</span>
                    <select value={accServer} onChange={(e) => setAccServer(e.target.value)}
                      className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs">
                      {SERVERS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                </div>
              </div>

              <label className="block">
                <span className="text-xs text-fgdim mb-1 block">Additional Notes (optional)</span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Any specific requirements or notes for the broker..."
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs min-h-[60px]"
                  rows={2}
                />
              </label>
            </>
          )}

          {/* Generic ticket form */}
          {category !== "ACCOUNT_OPEN" && (
            <>
              <label className="block">
                <span className="text-xs text-fgdim mb-1 block">Subject *</span>
                <Input value={subject} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSubject(e.target.value)} placeholder="Brief description of your issue" />
              </label>
              <label className="block">
                <span className="text-xs text-fgdim mb-1 block">Description</span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details about your issue..."
                  className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-xs min-h-[80px]"
                  rows={3}
                />
              </label>
            </>
          )}

          {/* Summary */}
          <div className="rounded border border-line bg-ink-900 p-2 text-2xs text-fgdim">
            Category: <span className="text-fg">{catLabel}</span>
            {category === "ACCOUNT_OPEN" && (
              <> · Type: <span className="text-fg">{accType}</span> · Currency: <span className="text-fg">{accCurrency}</span> · Leverage: <span className="text-fg">{accLeverage}</span></>
            )}
          </div>

          {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={handleSubmit} disabled={busy}>
              {busy ? "Submitting…" : "Submit Ticket"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
