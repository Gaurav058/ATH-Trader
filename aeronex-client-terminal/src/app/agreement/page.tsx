"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Shield, CheckCircle2, Loader2 } from "lucide-react";
import { apiPatch } from "@/lib/api-client";

export default function AgreementPage() {
  const router = useRouter();
  const [scrollProgress, setScrollProgress] = React.useState(0);
  const [hasReadAgreement, setHasReadAgreement] = React.useState(false);
  const [agreeAgreement, setAgreeAgreement] = React.useState(false);
  const [agreeAge, setAgreeAge] = React.useState(false);
  const [agreeCFDRisk, setAgreeCFDRisk] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);
  const [signedData, setSignedData] = React.useState<{
    name: string;
    date: string;
    ip: string;
  } | null>(null);

  const scrollRef = React.useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const progress = Math.min(100, Math.round((scrollTop / (scrollHeight - clientHeight)) * 100));
    setScrollProgress(progress);
    if (progress >= 90) {
      setHasReadAgreement(true);
    }
  };

  const canSign = agreeAgreement && agreeAge && agreeCFDRisk && hasReadAgreement;

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSign) return;

    setBusy(true);
    setErr(null);

    try {
      const now = new Date();
      const data = {
        agreementSigned: true,
        signedAt: now.toISOString(),
      };

      await apiPatch("/api/me", data);

      // Show success state with signature
      setSuccess(true);
      setSignedData({
        name: "Trader Account", // This would come from the user profile
        date: now.toLocaleDateString() + " " + now.toLocaleTimeString(),
        ip: "xxx.xxx.xxx.xxx", // Placeholder for IP
      });

      // Redirect after 2 seconds
      setTimeout(() => {
        router.push("/");
      }, 2000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to sign agreement. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (success && signedData) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900 p-4">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-good/10">
            <CheckCircle2 className="h-8 w-8 text-good" />
          </div>
          <h1 className="text-lg font-semibold text-fg">Agreement Signed</h1>
          <p className="mt-2 text-sm text-muted">You can now start trading on AeroNex</p>

          <div className="mt-6 rounded border border-line/80 bg-ink-800/82 panel-glow p-4 text-left">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted">Signed by</span>
                <span className="font-mono font-medium text-fg">{signedData.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Date & Time</span>
                <span className="font-mono text-fg">{signedData.date}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">IP Address</span>
                <span className="font-mono text-fg">{signedData.ip}</span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-2xs text-muted">Redirecting to dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900 p-4 overflow-hidden">
      <div className="w-full max-w-2xl max-h-screen flex flex-col">
        <div className="mb-4">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600">
              <Shield className="h-4 w-4 text-white" />
            </div>
            <h1 className="text-lg font-semibold text-fg">Trader Agreement</h1>
          </div>
          <p className="text-xs text-muted">Please read and accept the agreement below to continue trading</p>
        </div>

        <form onSubmit={handleSign} className="flex flex-col gap-3 flex-1 min-h-0">
          {/* Agreement text box */}
          <div className="flex-1 min-h-0 flex flex-col rounded border border-line/80 bg-ink-800/82 panel-glow overflow-hidden">
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto p-4 space-y-4 text-xs text-muted leading-relaxed"
            >
              <div>
                <h2 className="font-semibold text-fg mb-2">Section 1: Terms of Service</h2>
                <p className="mb-2">
                  AeroNex Limited (&quot;Broker&quot;) provides access to Contracts for Difference (CFDs) on foreign exchange pairs, metals, indices, and cryptocurrencies. CFDs are leveraged products that allow you to trade on margin. By entering into any CFD transaction with the Broker, you acknowledge that you have full understanding of the risks associated with such trading.
                </p>
                <p className="mb-2">
                  The Client agrees to trade CFDs solely through the Broker&apos;s designated platforms and shall not exceed any position size limits established by the Broker. All orders must comply with applicable regulations in the Client&apos;s jurisdiction of residence. The Broker reserves the right to refuse orders or close positions in violation of risk management policies.
                </p>
                <p>
                  The Client understands that the Broker acts as a counterparty to all CFD transactions and does not guarantee execution at any specific price. Slippage may occur during volatile market conditions, and the Client accepts this risk as an inherent part of leveraged trading.
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-fg mb-2">Section 2: Client Obligations</h2>
                <p className="mb-2">
                  The Client is obligated to maintain a minimum account balance as specified by the Broker. Margin requirements must be met at all times. The Client&apos;s account may be subject to margin calls, and failure to deposit additional funds may result in forced position closure at the Broker&apos;s discretion.
                </p>
                <p>
                  The Client must complete full Know Your Customer (KYC) verification before executing any trades. This includes providing proof of identity, proof of address, and source of funds documentation. The Broker reserves the right to suspend trading privileges until all KYC requirements are satisfied. The Client further agrees to keep all account information current and notify the Broker of any material changes to personal or financial circumstances.
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-fg mb-2">Section 3: Broker Obligations</h2>
                <p className="mb-2">
                  The Broker commits to executing client orders in accordance with its stated order execution policy. The Broker maintains segregated client funds in accordance with applicable financial services regulations, ensuring protection in the event of Broker insolvency.
                </p>
                <p>
                  The Broker shall implement reasonable security measures to protect client data and implement encryption for all sensitive communications. The Broker shall provide clients with timely confirmations of executed orders and monthly statements detailing all account activity. Client data shall never be shared with third parties without explicit consent, except as required by law.
                </p>
              </div>

              <div>
                <h2 className="font-semibold text-fg mb-2">Section 4: Risk Disclosure</h2>
                <p className="mb-2">
                  CFDs are leveraged products that carry substantial risk of loss. You may lose more than your initial deposit. Leverage amplifies both gains and losses, and rapid price movements can result in catastrophic account losses in a matter of minutes.
                </p>
                <p className="mb-2">
                  Past performance is not indicative of future results. Market conditions can change rapidly and without warning. Geopolitical events, central bank announcements, and economic data releases can cause significant price gaps and slippage. Stop-loss orders do not guarantee execution at the specified price.
                </p>
                <p>
                  If the Broker&apos;s hedge cannot keep pace with your positions during highly volatile market conditions, you may be exposed to additional losses. The Broker is not liable for losses resulting from market gaps, platform technical failures, or force majeure events beyond the Broker&apos;s reasonable control. You trade entirely at your own risk and must use appropriate risk management tools.
                </p>
              </div>
            </div>

            {/* Progress bar */}
            <div className="border-t border-line bg-ink-900 px-4 py-2">
              <div className="flex items-center justify-between text-2xs text-muted mb-1">
                <span>Read {scrollProgress}% of agreement</span>
                {scrollProgress >= 90 && <span className="text-good">✓ Fully read</span>}
              </div>
              <div className="w-full h-1 rounded-full bg-ink-700 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-brand-500 to-brand-400 transition-all duration-200"
                  style={{ width: `${scrollProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Checkboxes */}
          <div className="space-y-2 rounded border border-line/80 bg-ink-800/82 panel-glow p-3">
            <label className="flex items-start gap-2 text-xs text-muted cursor-pointer hover:text-fg transition-colors">
              <input
                type="checkbox"
                checked={agreeAgreement}
                onChange={(e) => setAgreeAgreement(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line bg-ink-900 accent-brand-500 flex-shrink-0"
              />
              <span>I have read and agree to the Trader Agreement and Risk Disclosure</span>
            </label>

            <label className="flex items-start gap-2 text-xs text-muted cursor-pointer hover:text-fg transition-colors">
              <input
                type="checkbox"
                checked={agreeAge}
                onChange={(e) => setAgreeAge(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line bg-ink-900 accent-brand-500 flex-shrink-0"
              />
              <span>I confirm I am over 18 years of age</span>
            </label>

            <label className="flex items-start gap-2 text-xs text-muted cursor-pointer hover:text-fg transition-colors">
              <input
                type="checkbox"
                checked={agreeCFDRisk}
                onChange={(e) => setAgreeCFDRisk(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line bg-ink-900 accent-brand-500 flex-shrink-0"
              />
              <span>I understand CFDs are complex instruments with high risk of rapid money loss</span>
            </label>
          </div>

          {err && (
            <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
              {err}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSign || busy}
            className="w-full rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing Agreement...
              </>
            ) : (
              "Sign Agreement"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
