/**
 * Environment guard — validates critical secrets at startup.
 * Logs warnings in development, throws in production.
 */

const WEAK_KEYS = [
  "aeronex-default-enc-key-change-me!",
  "aeronex-default-psp-enc-key-change-me!",
  "change-me",
  "secret",
  "password",
  "",
];

type EnvCheck = {
  name: string;
  value: string | undefined;
  required: boolean;
  description: string;
};

export function validateEnvironment(): void {
  // Local PM2 stacks run `next start` with NODE_ENV=production against a
  // localhost NEXTAUTH_URL. Treat that hybrid as non-production for the
  // purpose of dev-only flags (mock/demo/2FA bypass) so local rehearsals
  // keep working, while any real production host (non-localhost) stays hard-gated.
  const authUrl = process.env.NEXTAUTH_URL ?? "";
  const isLocalHost = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(authUrl);
  const aeronexEnv = (process.env.AERONEX_ENV ?? "").toLowerCase();
  const isProd =
    (process.env.NODE_ENV === "production" && !isLocalHost) || aeronexEnv === "prod";
  const checks: EnvCheck[] = [
    {
      name: "SMTP_ENCRYPTION_KEY",
      value: process.env.SMTP_ENCRYPTION_KEY,
      required: true,
      description: "AES-256 key for SMTP password encryption at rest",
    },
    {
      name: "PSP_ENCRYPTION_KEY",
      value: process.env.PSP_ENCRYPTION_KEY,
      required: true,
      description: "AES-256 key for PSP API key encryption at rest",
    },
    {
      name: "NEXTAUTH_SECRET",
      value: process.env.NEXTAUTH_SECRET,
      required: true,
      description: "JWT signing secret for NextAuth sessions",
    },
    {
      name: "DATABASE_URL",
      value: process.env.DATABASE_URL,
      required: true,
      description: "PostgreSQL connection string",
    },
  ];

  const issues: string[] = [];

  for (const check of checks) {
    if (!check.value) {
      issues.push(`MISSING: ${check.name} — ${check.description}`);
    } else if (WEAK_KEYS.includes(check.value.toLowerCase())) {
      issues.push(`WEAK: ${check.name} is using a default/weak value — ${check.description}`);
    } else if (check.value.length < 16) {
      issues.push(`SHORT: ${check.name} is less than 16 characters — use a strong random key`);
    }
  }

  // Block production if DEMO_MODE is enabled — it was historically an auth bypass.
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "1") {
    issues.push("DANGEROUS: NEXT_PUBLIC_DEMO_MODE=1 — this was an auth bypass. Must be unset or '0' in production.");
  }
  // 2FA bypass flag must never leak into production runtime.
  if (process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1") {
    issues.push("DANGEROUS: DISABLE_2FA_FOR_LOCAL_TESTING=1 — 2FA enforcement is bypassed. Must be unset in production.");
  }
  // Frontend mock allow-flag must not ship to production portals.
  if (process.env.NEXT_PUBLIC_ALLOW_MOCK === "1") {
    issues.push("DANGEROUS: NEXT_PUBLIC_ALLOW_MOCK=1 — terminals would render synthetic fallback data. Must be unset in production.");
  }
  // Seed insecure-default override must never be set in production.
  if (process.env.SEED_ALLOW_INSECURE_DEFAULTS === "1") {
    issues.push("DANGEROUS: SEED_ALLOW_INSECURE_DEFAULTS=1 — seed with shared TOTP secret + known password. Must be unset in production.");
  }
  // Strict production requires a live Twelve Data API key — the only permitted feed.
  if (isProd && !process.env.TWELVE_DATA_API_KEY) {
    issues.push("MISSING: TWELVE_DATA_API_KEY — production requires a live Twelve Data API key (the only permitted feed provider).");
  }

  if (issues.length > 0) {
    const msg = [
      "╔══════════════════════════════════════════════════════════╗",
      "║  AERONEX ENVIRONMENT SECURITY CHECK                     ║",
      "╚══════════════════════════════════════════════════════════╝",
      "",
      ...issues.map((i) => `  ⚠  ${i}`),
      "",
    ].join("\n");

    if (isProd) {
      console.error(msg);
      console.error("  FATAL: Refusing to start with insecure configuration in production.");
      console.error("  Set all required environment variables with strong, unique values.\n");
      process.exit(1);
    } else {
      console.warn(msg);
      console.warn("  (Non-production: continuing with warnings. Fix before deploying to production.)\n");
    }
  }
}
