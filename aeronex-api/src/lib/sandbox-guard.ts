/**
 * Patch 14 (M16) — Sandbox / DEMO_MODE kill-switch hardening.
 *
 * The historical DEMO_MODE / ALLOW_MOCK flags were dev conveniences that
 * stub out auth checks and serve synthetic data. If either leaks into a
 * production runtime the platform is effectively unauthenticated and
 * any trade/withdrawal it accepts is non-attributable. env-guard.ts
 * already refuses to *boot* with those flags set in prod — this module
 * is the per-request belt-and-braces:
 *
 *   1. `assertNotSandbox()` — call at the top of money-movement
 *      handlers. Throws `SandboxError` (HTTP 503) if any kill-switch is
 *      set, regardless of NODE_ENV. Trade-open, withdrawal-open,
 *      deposit-confirm, internal-transfer-execute all call this.
 *
 *   2. `sandboxState()` — returns the current flag values for the
 *      InfraOS /security/sandbox-status page so an operator can
 *      verify "we are not running with mock data" before press-of-flesh
 *      meetings with regulators.
 *
 * Note: a DEMO/MOCK flag may legitimately be set in a local laptop
 * rehearsal. The runtime guard therefore consults
 * AERONEX_ALLOW_SANDBOX_IN_RUNTIME — when that variable is "1" AND
 * NEXTAUTH_URL points at localhost, the per-request guard becomes a
 * warning instead of a hard 503. Production environments leave this
 * variable unset, so the guard is fully armed by default.
 */

export class SandboxError extends Error {
  readonly code: string;
  readonly flags: string[];
  constructor(flags: string[]) {
    super(
      `Sandbox/demo flags are active in the runtime: ${flags.join(", ")}. ` +
        `Money-movement and trade-execution endpoints are disabled until these flags are unset.`,
    );
    this.name = "SandboxError";
    this.code = "SANDBOX_ACTIVE";
    this.flags = flags;
  }
}

function activeFlags(): string[] {
  const flags: string[] = [];
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "1") flags.push("NEXT_PUBLIC_DEMO_MODE");
  if (process.env.NEXT_PUBLIC_ALLOW_MOCK === "1") flags.push("NEXT_PUBLIC_ALLOW_MOCK");
  if (process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1")
    flags.push("DISABLE_2FA_FOR_LOCAL_TESTING");
  if (process.env.SEED_ALLOW_INSECURE_DEFAULTS === "1")
    flags.push("SEED_ALLOW_INSECURE_DEFAULTS");
  return flags;
}

function isLocalhostAuth(): boolean {
  const authUrl = process.env.NEXTAUTH_URL ?? "";
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(authUrl);
}

/**
 * Throws SandboxError if any sandbox flag is active in the runtime.
 * Bypassed in localhost rehearsals when AERONEX_ALLOW_SANDBOX_IN_RUNTIME=1.
 */
export function assertNotSandbox(): void {
  const flags = activeFlags();
  if (flags.length === 0) return;

  const bypass =
    process.env.AERONEX_ALLOW_SANDBOX_IN_RUNTIME === "1" && isLocalhostAuth();

  if (bypass) {
    console.warn(
      `[sandbox-guard] Sandbox flags active (${flags.join(", ")}) — bypassed because AERONEX_ALLOW_SANDBOX_IN_RUNTIME=1 and NEXTAUTH_URL is localhost.`,
    );
    return;
  }

  throw new SandboxError(flags);
}

/**
 * Returns the current sandbox / kill-switch state for InfraOS.
 * Read-only — InfraOS cannot toggle these flags; they live in the
 * platform's deploy config and can only be changed by re-deploying.
 */
export function sandboxState() {
  const flags = activeFlags();
  const localhost = isLocalhostAuth();
  const runtimeBypass = process.env.AERONEX_ALLOW_SANDBOX_IN_RUNTIME === "1";
  return {
    flags,
    armed: flags.length > 0 && !(runtimeBypass && localhost),
    runtimeBypassEnabled: runtimeBypass,
    isLocalhost: localhost,
    checkedAt: new Date().toISOString(),
  };
}
