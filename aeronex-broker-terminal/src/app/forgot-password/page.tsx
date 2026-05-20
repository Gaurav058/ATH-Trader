"use client";

import { useState } from "react";
import Link from "next/link";
import { EXPECTED_REALM } from "@/lib/session";
import { apiPost, ApiError } from "@/lib/api-client";
import { useSlugPath } from "@/lib/tenant-path";

/**
 * /forgot-password — request a password-reset email.
 * The API responds 200 regardless of whether the email matches a user
 * (anti-enumeration), so the success view here is a single static message.
 */

const PORTAL_LABEL: Record<string, string> = {
  INFRAOS: "AeroNex InfraOS",
  BROKER:  "AeroNex Broker Terminal",
  CLIENT:  "AeroNex Client Terminal",
};

export default function ForgotPasswordPage() {
  const slugPath = useSlugPath();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await apiPost<{ ok: boolean; message: string }>("/api/auth/password-reset/request", {
        email: email.trim().toLowerCase(),
        realm: EXPECTED_REALM,
      });
      setDone(true);
    } catch (err) {
      // API should always 200; if it doesn't, show a generic message rather
      // than leaking server detail to a public form.
      setError(err instanceof ApiError ? err.message : "Could not submit reset request. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink-900 p-4 md:p-6">
      <div className="relative z-10 flex h-full items-center justify-center pb-24 md:pb-28">
        <form
          onSubmit={submit}
          className="w-full max-w-lg space-y-4 rounded-xl border border-line/80 bg-ink-800/82 p-7 shadow-[0_0_48px_rgba(224,32,32,0.10)] backdrop-blur-sm panel-glow"
        >
          <div className="mb-2 flex flex-col items-center text-center">
            <img
              src="/aeronex-logo.svg?v=2"
              alt="AeroNex Technologies"
              className="mb-2 h-20 w-auto drop-shadow-[0_0_16px_rgba(224,32,32,0.22)] md:h-24"
            />
            <div className="text-[9px] font-medium uppercase tracking-[0.18em] text-muted">Reset password for</div>
            <div className="text-xl font-bold text-fg">{PORTAL_LABEL[EXPECTED_REALM]}</div>
            <div className="mt-1 rounded border border-line/60 bg-ink-700/50 px-2 py-0.5 text-2xs text-muted">Realm · {EXPECTED_REALM}</div>
          </div>

          {!done ? (
            <>
              <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-xs text-fgdim">
                Enter the email address on your account. If it matches an
                active user we&apos;ll send a reset link valid for 60 minutes.
              </div>

              <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                  placeholder="you@example.com"
                  autoFocus
                />
              </label>

              {error && <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:opacity-50"
              >
                {busy ? "Sending reset link…" : "Send reset link"}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded border border-good/40 bg-good/10 px-3 py-3 text-xs text-good">
                <div className="mb-1 text-sm font-semibold">Check your inbox</div>
                If an account exists for <span className="font-mono">{email}</span>,
                a password reset link is on its way. It expires in 60 minutes and can be used only once.
              </div>
              <div className="text-2xs text-fgdim">
                Didn&apos;t get the email? Check spam, verify the address, then try again in a few minutes.
                Reset requests are rate-limited to prevent abuse.
              </div>
            </div>
          )}

          <div className="border-t border-line pt-3 text-center text-xs text-fgdim">
            <Link href={slugPath("/login")} className="text-brand-400 hover:text-brand-300">← Back to sign in</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
