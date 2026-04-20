"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiPost } from "@/lib/api-client";
import { Eye, EyeOff, CheckCircle2, Loader2, ArrowRight } from "lucide-react";

type RegResponse = { message: string; clientId: string; clientCode: string };

const COUNTRIES = [
  "United Arab Emirates", "United Kingdom", "United States", "India", "Germany",
  "Australia", "Canada", "Singapore", "South Africa", "Nigeria",
  "Malaysia", "Indonesia", "Thailand", "Philippines", "Pakistan",
  "Saudi Arabia", "Qatar", "Kuwait", "Bahrain", "Oman",
  "Egypt", "Kenya", "Ghana", "Brazil", "Japan",
];

const MARKET_TAPE = [
  "EURUSD 1.08241 +0.12%",
  "XAUUSD 2388.22 +0.37%",
  "NAS100 18642.5 +0.55%",
  "BTCUSD 68422.4 -0.18%",
  "USOIL 83.44 +0.21%",
  "GBPJPY 192.311 +0.09%",
];

export default function RegisterPage() {
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [regResult, setRegResult] = useState<RegResponse | null>(null);

  // Form fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);

  // Password strength
  const strength = getPasswordStrength(password);

  function canProceedStep1() {
    return firstName.trim() && lastName.trim() && email.includes("@") && country;
  }

  function canProceedStep2() {
    return password.length >= 6 && password === confirmPassword && agreeTerms;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canProceedStep2()) return;

    setBusy(true);
    setError(null);

    try {
      const res = await apiPost<RegResponse>("/api/auth/register", {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        country,
        phone: phone.trim() || undefined,
        password,
        agreeTerms,
      });
      setRegResult(res);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink-900 p-4 md:p-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(224,32,32,0.2),transparent_56%),radial-gradient(ellipse_at_bottom,rgba(148,163,184,0.15),transparent_62%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:52px_52px]" />
      <div className="relative z-10 mx-auto w-full max-w-2xl">

        {/* Logo & header */}
        <div className="mb-6 text-center">
          <img
            src="/aeronex-logo.svg?v=2"
            alt="AeroNex Technologies"
            className="mx-auto mb-2 h-24 w-auto drop-shadow-[0_0_20px_rgba(224,32,32,0.28)] md:h-28"
          />
          <h1 className="text-lg font-semibold text-fg">Create Your Trading Account</h1>
          <p className="mt-1 text-xs text-muted">Start trading on 200+ instruments with AeroNex</p>
        </div>

        <div className="mb-4 overflow-hidden rounded border border-line/80 bg-ink-900/70">
          <div className="market-tape-track whitespace-nowrap py-1 text-2xs font-mono text-muted">
            {[...MARKET_TAPE, ...MARKET_TAPE].map((item, idx) => (
              <span key={`${item}-${idx}`} className="mx-2 inline-block">
                <span className="text-brand-400">•</span> {item}
              </span>
            ))}
          </div>
        </div>

        {/* Step indicator */}
        <div className="mb-6 flex items-center justify-center gap-2">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                step >= s
                  ? "bg-brand-500 text-white"
                  : "border border-line text-muted"
              }`}>
                {step > s ? <CheckCircle2 className="h-4 w-4" /> : s}
              </div>
              {s < 3 && (
                <div className={`h-px w-12 transition-colors ${step > s ? "bg-brand-500" : "bg-line"}`} />
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="rounded-xl border border-line/80 bg-ink-800/82 p-7 shadow-[0_0_48px_rgba(224,32,32,0.14)] backdrop-blur-sm panel-glow">

            {/* ─── STEP 1: Personal Info ─── */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="text-sm font-medium text-fg">Personal Information</div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                    First Name *
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="John"
                      className="mt-1 block w-full rounded border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                      autoFocus
                    />
                  </label>
                  <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                    Last Name *
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="mt-1 block w-full rounded border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                    />
                  </label>
                </div>

                <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                  Email Address *
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john@example.com"
                    className="mt-1 block w-full rounded border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                  />
                </label>

                <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                  Country of Residence *
                  <select
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="mt-1 block w-full rounded border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium"
                  >
                    <option value="">Select country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                  Phone Number <span className="text-muted">(optional)</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 234 567 8901"
                    className="mt-1 block w-full rounded border border-line bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted"
                  />
                </label>

                <button
                  type="button"
                  disabled={!canProceedStep1()}
                  onClick={() => setStep(2)}
                  className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-40"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* ─── STEP 2: Security & Agreement ─── */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="text-sm font-medium text-fg">Security & Agreement</div>

                <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                  Password * <span className="text-muted">(min. 6 characters)</span>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="block w-full rounded border border-line bg-ink-900 px-2.5 py-2 pr-9 text-sm text-fg outline-none input-premium placeholder:text-muted"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                {/* Password strength bar */}
                {password && (
                  <div className="space-y-1">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i <= strength.level
                              ? strength.level <= 1
                                ? "bg-bad"
                                : strength.level <= 2
                                  ? "bg-warn"
                                  : "bg-good"
                              : "bg-ink-600"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="text-2xs text-muted">{strength.label}</div>
                  </div>
                )}

                <label className="block text-[10px] font-medium uppercase tracking-widest text-muted">
                  Confirm Password *
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={`mt-1 block w-full rounded border bg-ink-900 px-2.5 py-2 text-sm text-fg outline-none input-premium placeholder:text-muted ${
                      confirmPassword && confirmPassword !== password
                        ? "border-bad"
                        : "border-line"
                    }`}
                  />
                  {confirmPassword && confirmPassword !== password && (
                    <span className="mt-1 text-2xs text-bad">Passwords do not match</span>
                  )}
                </label>

                <div className="rounded border border-line bg-ink-900 p-3 text-xs text-muted leading-relaxed">
                  <div className="mb-2 text-xs font-medium text-fg">Risk Disclosure</div>
                  CFDs are complex instruments and come with a high risk of losing money rapidly
                  due to leverage. You should consider whether you understand how CFDs work and
                  whether you can afford to take the high risk of losing your money.
                </div>

                <label className="flex items-start gap-2 text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-line bg-ink-900 accent-brand-500"
                  />
                  <span>
                    I agree to the <span className="text-brand-400">Terms of Service</span>,{" "}
                    <span className="text-brand-400">Privacy Policy</span>, and acknowledge the
                    risk disclosure above. *
                  </span>
                </label>

                {error && (
                  <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
                    {error}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setStep(1); setError(null); }}
                    className="rounded border border-line px-4 py-2 text-xs text-muted hover:bg-ink-700"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={!canProceedStep2() || busy}
                    className="flex flex-1 items-center justify-center gap-2 rounded bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-40"
                  >
                    {busy ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Creating account...</>
                    ) : (
                      "Create Account"
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* ─── STEP 3: Success ─── */}
            {step === 3 && regResult && (
              <div className="space-y-5 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-good/10">
                  <CheckCircle2 className="h-7 w-7 text-good" />
                </div>
                <div>
                  <div className="text-base font-semibold text-fg">Account Created Successfully</div>
                  <p className="mt-1 text-xs text-muted">Welcome to AeroNex Trading</p>
                </div>

                <div className="rounded border border-line bg-ink-900 p-4 text-left text-xs">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted">Client ID</span>
                      <span className="font-mono text-fg">{regResult.clientCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Email</span>
                      <span className="text-fg">{email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Name</span>
                      <span className="text-fg">{firstName} {lastName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Country</span>
                      <span className="text-fg">{country}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded border border-warn/30 bg-warn/5 p-3 text-xs text-warn">
                  Next step: Complete your KYC verification and sign the trader agreement to start trading.
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => router.push("/agreement")}
                    className="flex flex-1 items-center justify-center gap-2 rounded border border-brand-600 px-3 py-2 text-sm font-medium text-brand-400 hover:bg-brand-600/10"
                  >
                    Sign Trader Agreement
                  </button>
                  <button
                    onClick={() => router.push("/login")}
                    className="flex flex-1 items-center justify-center gap-2 rounded bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500"
                  >
                    Sign In to Your Account <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Footer link */}
        {step !== 3 && (
          <div className="mt-4 text-center text-xs text-muted">
            Already have an account?{" "}
            <Link href="/login" className="text-brand-400 hover:underline">
              Sign in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Password strength helper ─── */
function getPasswordStrength(pw: string): { level: number; label: string } {
  if (!pw) return { level: 0, label: "" };
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { level: 1, label: "Weak" };
  if (score <= 2) return { level: 2, label: "Fair" };
  if (score <= 3) return { level: 3, label: "Good" };
  return { level: 4, label: "Strong" };
}
