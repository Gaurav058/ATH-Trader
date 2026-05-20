"use client";

import { useState, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EXPECTED_REALM } from "@/lib/session";
import { apiPost, ApiError } from "@/lib/api-client";
import { useSlugPath } from "@/lib/tenant-path";

/**
 * /reset-password/[token] — consume a reset link and set a new password.
 * The token in the URL is the raw 256-bit value emailed to the user; the
 * API hashes it on confirm and looks up the matching DB row.
 */

const PORTAL_LABEL: Record<string, string> = {
  INFRAOS: "AeroNex InfraOS",
  BROKER:  "AeroNex Broker Terminal",
  CLIENT:  "AeroNex Client Terminal",
};

type ConfirmResponse = { ok: boolean; message?: string; email?: string; realm?: string };

export default function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const slugPath = useSlugPath();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ email?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    if (password !== confirm) { setError("Passwords don't match"); return; }
    setBusy(true);
    try {
      const res = await apiPost<ConfirmResponse>("/api/auth/password-reset/confirm", {
        token,
        newPassword: password,
      });
      setDone({ email: res.email });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reset failed. Please request a new link.");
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
            <div className="text-[9px] font-medium uppercase tracking-[0.18em] text-muted">Set a new password for</div>
            <div className="text-xl font-bold text-fg">{PORTAL_LABEL[EXPECTED_REALM]}</div>
            <div className="mt-1 rounded border border-line/60 bg-ink-700/50 px-2 py-0.5 text-2xs text-muted">Realm · {EXPECTED_REALM}</div>
          </div>

          {!done ? (
            <>
              <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-xs text-fgdim">
                Choose a strong new password (at least 8 characters). The
                reset link is single-use and expires 60 minutes after it was sent.
              </div>

              <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                New Password
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type={show ? "text" : "password"}
                    required minLength={8} maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium font-mono"
                    autoComplete="new-password"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShow(s => !s)}
                    className="shrink-0 rounded border border-line px-2 py-2 text-2xs text-fgdim hover:text-fg"
                  >{show ? "Hide" : "Show"}</button>
                </div>
              </label>

              <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                Confirm Password
                <input
                  type={show ? "text" : "password"}
                  required minLength={8} maxLength={128}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium font-mono"
                  autoComplete="new-password"
                />
              </label>

              {error && <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:opacity-50"
              >
                {busy ? "Updating password…" : "Update password"}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded border border-good/40 bg-good/10 px-3 py-3 text-xs text-good">
                <div className="mb-1 text-sm font-semibold">Password updated</div>
                {done.email ? <>You can now sign in to <span className="font-mono">{done.email}</span> with your new password.</> : "You can now sign in with your new password."}
              </div>
              <button
                type="button"
                onClick={() => router.push(slugPath("/login"))}
                className="w-full rounded bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500"
              >Continue to sign in</button>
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
