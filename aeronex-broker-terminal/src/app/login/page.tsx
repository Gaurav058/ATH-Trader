"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, EXPECTED_REALM } from "@/lib/session";

const PORTAL_LABEL: Record<string, string> = {
  INFRAOS: "AeroNex InfraOS",
  BROKER:  "AeroNex Broker Terminal",
  CLIENT:  "AeroNex Client Terminal",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900 p-6" />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { status, signIn } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authed") router.replace(next);
  }, [status, next, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await signIn(email, password, totpCode || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900 p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded border border-ink-600 bg-ink-800 p-6"
      >
        <div>
          <div className="text-xs uppercase tracking-wide text-fgdim">Sign in to</div>
          <div className="text-lg font-medium text-fg">{PORTAL_LABEL[EXPECTED_REALM]}</div>
          <div className="mt-1 text-xs text-fgdim">Realm · {EXPECTED_REALM}</div>
        </div>

        <label className="block text-xs text-fgdim">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block w-full rounded border border-ink-500 bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-brand-500"
            autoFocus
          />
        </label>

        <label className="block text-xs text-fgdim">
          Password
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block w-full rounded border border-ink-500 bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-brand-500"
          />
        </label>

        <label className="block text-xs text-fgdim">
          2FA code <span className="text-fgdim">(leave blank if not enrolled)</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            className="mt-1 block w-full rounded border border-ink-500 bg-ink-900 px-2 py-1.5 text-sm font-mono tracking-widest text-fg outline-none focus:border-brand-500"
          />
        </label>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>

        {process.env.NEXT_PUBLIC_DEMO_MODE === "1" && (
          <div className="border-t border-ink-600 pt-3 text-xs text-fgdim">
            Demo mode active — see deployment docs for test credentials.
          </div>
        )}
      </form>
    </div>
  );
}
