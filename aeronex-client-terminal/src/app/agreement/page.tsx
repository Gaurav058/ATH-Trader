"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Shield, CheckCircle2, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api-client";

// Patch 11 — types for the agreement endpoint response. Keep loose: the
// server may grow the payload (history, hash echo, etc.) and this page
// shouldn't fail closed on unrelated additions.
type AgreementState = {
  currentVersion: number | null;
  acceptedVersion: number | null;
  mustReAccept: boolean;
};
type AcceptResponse = {
  ok: boolean;
  acceptedVersion: number;
  acceptance: { id: string; acceptedAt: string; version: number; ip: string | null };
};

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
  // Patch 11 — fetch the tenant's current agreement version so the POST
  // body has the exact integer the server expects.
  const [currentVersion, setCurrentVersion] = React.useState<number | null>(null);

  React.useEffect(() => {
    apiGet<AgreementState>("/api/agreement")
      .then((s) => setCurrentVersion(s?.currentVersion ?? null))
      .catch(() => setCurrentVersion(null));
  }, []);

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
    if (currentVersion === null) {
      setErr("This broker has not published a trader agreement version. Contact support.");
      return;
    }

    setBusy(true);
    setErr(null);

    try {
      // Patch 11 — call the dedicated /api/agreement endpoint which writes
      // a TraderAgreementAcceptance receipt (with IP/UA captured by the
      // server) in addition to updating User.acceptedTraderAgreementVersion.
      const res = await apiPost<AcceptResponse>("/api/agreement", { version: currentVersion });
      const acceptedAt = new Date(res?.acceptance?.acceptedAt ?? Date.now());

      setSuccess(true);
      setSignedData({
        name: "Trader Account",
        date: acceptedAt.toLocaleDateString() + " " + acceptedAt.toLocaleTimeString(),
        // Server-recorded IP. If the server couldn't determine it (e.g. no
        // proxy header), it returns null — show a clear placeholder rather
        // than fabricating an address.
        ip: res?.acceptance?.ip ?? "n/a",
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
      <div className="portal-page portal-page-stack">
        <PageHeader crumbs={["Legal Documents", "Agreement"]} title="Legal Documents" subtitle="Agreement signed successfully. Your signature and confirmation have been recorded." />
        <Card className="mx-auto w-full max-w-xl">
          <CardBody className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-good/10">
            <CheckCircle2 className="h-8 w-8 text-good" />
            </div>
            <h1 className="text-lg font-semibold text-fg">Agreement Signed</h1>
            <p className="mt-2 text-sm text-fgdim">You can now continue through the client portal and start trading on AVORA CAPITAL.</p>

            <div className="doc-surface-inset mt-6 rounded-xl border p-4 text-left shadow-[var(--panel-glow)]">
              <div className="space-y-3 text-xs">
                <div className="portal-kv-row">
                  <span className="text-fgdim">Signed by</span>
                  <span className="font-mono font-medium text-fg">{signedData.name}</span>
                </div>
                <div className="portal-kv-row">
                  <span className="text-fgdim">Date & Time</span>
                  <span className="font-mono text-fg">{signedData.date}</span>
                </div>
                <div className="portal-kv-row">
                  <span className="text-fgdim">IP Address</span>
                  <span className="font-mono text-fg">{signedData.ip}</span>
                </div>
              </div>
            </div>

            <p className="mt-4 text-2xs text-fgdim">Redirecting to dashboard…</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="portal-page portal-page-stack">
      <PageHeader crumbs={["Legal Documents", "Agreement"]} title="Legal Documents" subtitle="Read the trader agreement and confirm the required disclosures before continuing." />

      <form onSubmit={handleSign} className="flex flex-col gap-4">
        <Card>
          <CardHeader
            title={<span className="inline-flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600"><Shield className="h-4 w-4 text-white" /></span>Trader Agreement</span>}
            subtitle="Review all sections carefully. The signature action unlocks once you have meaningfully read the document."
          />
          <CardBody className="space-y-4">
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="doc-reader-surface max-h-[54vh] space-y-5 overflow-y-auto rounded-xl border p-5 text-xs leading-relaxed text-[color:var(--fg-1)]"
            >
              <div>
                <h2 className="font-semibold text-fg mb-2">Section 1: Terms of Service</h2>
                <p className="mb-2">
                  AVORA CAPITAL (&quot;Broker&quot;) provides access to Contracts for Difference (CFDs) on foreign exchange pairs, metals, indices, and cryptocurrencies. CFDs are leveraged products that allow you to trade on margin. By entering into any CFD transaction with the Broker, you acknowledge that you have full understanding of the risks associated with such trading.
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

            <div className="doc-surface-inset rounded-xl border px-4 py-3">
              <div className="mb-1 flex items-center justify-between text-2xs text-fgdim">
                <span>Read {scrollProgress}% of agreement</span>
                {scrollProgress >= 90 && <span className="text-good">✓ Fully read</span>}
              </div>
              <progress className="doc-progress" max={100} value={scrollProgress} />
            </div>

            <div className="doc-surface-inset space-y-2 rounded-xl border p-4 shadow-[var(--panel-glow)]">
              <label className="flex cursor-pointer items-start gap-2 text-xs text-fgdim transition-colors hover:text-fg">
              <input
                type="checkbox"
                checked={agreeAgreement}
                onChange={(e) => setAgreeAgreement(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-brand-500 flex-shrink-0"
              />
              <span>I have read and agree to the Trader Agreement and Risk Disclosure</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-xs text-fgdim transition-colors hover:text-fg">
              <input
                type="checkbox"
                checked={agreeAge}
                onChange={(e) => setAgreeAge(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-brand-500 flex-shrink-0"
              />
              <span>I confirm I am over 18 years of age</span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-xs text-fgdim transition-colors hover:text-fg">
              <input
                type="checkbox"
                checked={agreeCFDRisk}
                onChange={(e) => setAgreeCFDRisk(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-brand-500 flex-shrink-0"
              />
              <span>I understand CFDs are complex instruments with high risk of rapid money loss</span>
              </label>
            </div>

            {err && (
              <div className="portal-note text-xs text-bad">
                {err}
              </div>
            )}

            <Button type="submit" variant="brand" size="lg" disabled={!canSign || busy} className="w-full">
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing Agreement...
                </>
              ) : (
                "Sign Agreement"
              )}
            </Button>
          </CardBody>
        </Card>
      </form>
    </div>
  );
}
