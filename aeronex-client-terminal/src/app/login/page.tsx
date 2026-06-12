"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useSession, EXPECTED_REALM } from "@/lib/session";

const PORTAL_LABEL: Record<string, string> = {
  INFRAOS: "AeroNex InfraOS",
  BROKER:  "AeroNex Broker Terminal",
  CLIENT:  "AeroNex Client Terminal",
};

const MARKET_TAPE = [
  "EURUSD 1.08241 +0.12%",
  "XAUUSD 2388.22 +0.37%",
  "NAS100 18642.5 +0.55%",
  "BTCUSD 68422.4 -0.18%",
  "USOIL 83.44 +0.21%",
  "GBPJPY 192.311 +0.09%",
];

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900 p-6" />}>
      <LoginForm />
    </Suspense>
  );
}

// Default to "2FA enforced" — mirrors server-side `bypassFlag === "1"` in
// auth.ts. The banner + hidden 2FA field only appear when an operator
// explicitly opts in by setting NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING=1.
// On production this env var is unset so the banner never shows.
const LOCAL_2FA_DISABLED = process.env.NEXT_PUBLIC_DISABLE_2FA_FOR_LOCAL_TESTING === "1";

/**
 * usePublicBranding — Phase 5D follow-up. Pre-auth fetch of the
 * tenant's white-label branding (name + subtitle + primary colour +
 * logo data URI) for the login page. Resolves tenant via host header.
 * Returns null while loading or on failure; caller falls back to
 * AeroNex defaults.
 */
function usePublicBranding() {
  const [branding, setBranding] = useState<{
    name: string;
    subtitle: string;
    primary: string;
    logoUrl: string | null;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
    const host = typeof window !== "undefined" ? window.location.host : "";
    if (!host) return;
    // Phase 5E (2026-06-11) — explicitly ask for CLIENT portal logo.
    // The default is CLIENT so this is purely intent-signalling; if the
    // tenant later configures a broker-only logo, the client portal will
    // still correctly receive the default/client logo here.
    fetch(
      `${apiBase}/api/public/branding?host=${encodeURIComponent(host)}&portal=CLIENT`,
      { credentials: "omit" },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        setBranding({
          name: String(data.name ?? "AeroNex Client Terminal"),
          subtitle: String(data.subtitle ?? "Trading Terminal"),
          primary: String(data.primary ?? "#e02020"),
          logoUrl: data.logoUrl ?? null,
        });
      })
      .catch(() => {
        /* fall back to defaults */
      });
    return () => {
      alive = false;
    };
  }, []);
  return branding;
}

function LoginForm() {
  const { status, signIn, signOut } = useSession();
  const router = useRouter();
  const branding = usePublicBranding();
  const params = useSearchParams();
  const next = params.get("next") || "/";

  const [loginMethod, setLoginMethod] = useState<"email" | "clientId">("email");
  const [email, setEmail] = useState("");
  const [clientId, setClientId] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Security: if the visitor arrives at /login already authed (e.g. came back
  // from a bookmark on a shared device), sign them out and present the form
  // so credentials must be re-entered. Runs exactly once after the initial
  // /api/me check completes — afterwards the form's submit handler navigates
  // explicitly, so a fresh login won't trip this and sign the user back out.
  const initialCheckDone = useRef(false);
  useEffect(() => {
    if (status === "loading") return;
    if (initialCheckDone.current) return;
    initialCheckDone.current = true;
    if (status === "authed") {
      void signOut();
    }
  }, [status, signOut]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const identifier = loginMethod === "clientId" ? clientId.trim() : email.trim();
      await signIn(identifier, password, LOCAL_2FA_DISABLED ? undefined : (totpCode || undefined));
      // signIn resolved → /api/me confirmed authed → navigate to dashboard.
      router.replace(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink-900 p-4 md:p-6">
      <div className="auth-market-wall">
        <div className="auth-market-orb left-[8%] top-[10%] h-48 w-48 bg-brand-500/20" />
        <div className="auth-market-orb right-[10%] top-[16%] h-64 w-64 bg-slate-300/10 [animation-delay:1.2s]" />
        <div className="auth-market-orb bottom-[16%] left-[34%] h-72 w-72 bg-brand-500/10 [animation-delay:2.4s]" />
      </div>
      <div className="relative z-10 flex h-full items-center justify-center pb-24 md:pb-28">
        <form
          onSubmit={submit}
          className="w-full max-w-lg space-y-4 rounded-xl border border-line/80 bg-ink-800/82 p-7 shadow-[0_0_48px_rgba(224,32,32,0.10)] backdrop-blur-sm panel-glow"
        >
          {/* Brand header — driven by /api/public/branding when a
              tenant logo is configured; falls back to the AeroNex
              wordmark for unbranded tenants. */}
          <div className="mb-2 flex flex-col items-center text-center">
            <img
              src={branding?.logoUrl ?? "/aeronex-logo.svg?v=2"}
              alt={branding?.name ?? "AeroNex Technologies"}
              className="mb-2 h-20 w-auto object-contain drop-shadow-[0_0_16px_rgba(224,32,32,0.22)] md:h-24"
            />
            <div className="text-[9px] font-medium uppercase tracking-[0.18em] text-muted">Sign in to</div>
            <div className="text-xl font-bold text-fg">
              {branding?.name ?? PORTAL_LABEL[EXPECTED_REALM]}
            </div>
            <div className="mt-1 rounded border border-line/60 bg-ink-700/50 px-2 py-0.5 text-2xs text-muted">
              Realm · {EXPECTED_REALM}
            </div>
          </div>

          {LOCAL_2FA_DISABLED && (
            <div className="rounded border border-brand-500/30 bg-brand-500/10 px-3 py-2 text-xs text-muted">
              2FA is disabled for local testing. Production builds will enforce it again.
            </div>
          )}

          {EXPECTED_REALM === "CLIENT" && (
            <div className="flex overflow-hidden rounded border border-line text-xs">
              <button
                type="button"
                onClick={() => { setLoginMethod("email"); setError(null); }}
                className={`flex-1 py-2 font-medium transition-colors ${
                  loginMethod === "email"
                    ? "bg-brand-600 text-white"
                    : "bg-ink-900 text-muted hover:text-fg"
                }`}
              >
                Email Login
              </button>
              <button
                type="button"
                onClick={() => { setLoginMethod("clientId"); setError(null); }}
                className={`flex-1 py-2 font-medium transition-colors ${
                  loginMethod === "clientId"
                    ? "bg-brand-600 text-white"
                    : "bg-ink-900 text-muted hover:text-fg"
                }`}
              >
                Client ID Login
              </button>
            </div>
          )}

          {loginMethod === "email" ? (
            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                autoFocus
              />
            </label>
          ) : (
            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              Client ID
              <input
                type="text"
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value.toUpperCase())}
                placeholder="CL-0001"
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm font-mono tracking-wider text-fg outline-none input-premium placeholder:text-muted"
                autoFocus
              />
              <span className="mt-1 text-2xs text-muted">Your Client ID was provided during registration</span>
            </label>
          )}

          <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium"
            />
          </label>

          {/* 2FA / TOTP — always rendered when 2FA is not locally disabled.
              If your account hasn't enrolled 2FA yet, leave this blank and sign in normally.
              If it has, enter the 6-digit code from your authenticator app. */}
          {!LOCAL_2FA_DISABLED && (
            <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
              2FA Code <span className="ml-1 lowercase tracking-normal text-fgdim/70">(if enrolled)</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                className="mt-1 block w-full rounded border border-line bg-ink-900 px-3 py-2 text-sm text-fg outline-none input-premium tracking-[0.3em] font-mono"
              />
            </label>
          )}

          {error && <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{error}</div>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:opacity-50"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>

          <div className="text-center text-2xs text-fgdim">
            <Link href="/forgot-password" className="text-brand-400 hover:text-brand-300">Forgot your password?</Link>
          </div>

          {EXPECTED_REALM === "CLIENT" && (
            <div className="border-t border-line pt-3 text-center text-xs text-muted">
              Don&apos;t have an account?{" "}
              <Link href="/register" className="font-medium text-brand-400 hover:underline">
                Register now
              </Link>
            </div>
          )}

          {process.env.NEXT_PUBLIC_DEMO_MODE === "1" && (
            <div className="border-t border-line pt-3 text-xs text-muted">
              Demo mode active — see deployment docs for test credentials.
            </div>
          )}
        </form>
      </div>

      <div className="auth-footer-tape rounded-xl">
        <div className="market-tape-track whitespace-nowrap py-3 text-sm font-mono text-muted md:py-4 md:text-base">
          {[...MARKET_TAPE, ...MARKET_TAPE, ...MARKET_TAPE].map((item, idx) => (
            <span key={`${item}-${idx}`} className="mx-4 inline-block md:mx-6">
              <span className="mr-2 text-brand-400">●</span>{item}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
