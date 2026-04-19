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
  const isProd = process.env.NODE_ENV === "production";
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
