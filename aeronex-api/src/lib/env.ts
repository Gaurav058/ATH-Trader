/**
 * Zod-validated environment surface.
 *
 * This module is *additive* to `env-guard.ts`. env-guard is the runtime
 * boot-blocking validator (refuses to start with weak/dangerous config). This
 * file provides typed, validated access to env vars for application code.
 *
 * Import { env } from "@/lib/env" in route handlers / lib code instead of
 * reading process.env directly. Throws at first access if validation fails.
 */
import { z } from "zod";

const Schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  AERONEX_ENV: z.enum(["dev", "stage", "prod", ""]).optional().default(""),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  NEXTAUTH_URL: z.string().url().optional(),
  NEXTAUTH_SECRET: z.string().min(32, "NEXTAUTH_SECRET must be ≥ 32 chars").optional(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be ≥ 32 chars").optional(),

  SMTP_ENCRYPTION_KEY: z.string().min(16, "SMTP_ENCRYPTION_KEY must be ≥ 16 chars").optional(),
  PSP_ENCRYPTION_KEY: z.string().min(16, "PSP_ENCRYPTION_KEY must be ≥ 16 chars").optional(),

  TWELVE_DATA_API_KEY: z.string().optional(),

  // Bypass / dev-only flags. We accept "0" or "1" strings.
  DISABLE_2FA_FOR_LOCAL_TESTING: z.enum(["0", "1"]).optional().default("0"),
  NEXT_PUBLIC_DEMO_MODE: z.enum(["0", "1"]).optional().default("0"),
  NEXT_PUBLIC_ALLOW_MOCK: z.enum(["0", "1"]).optional().default("0"),
  SEED_ALLOW_INSECURE_DEFAULTS: z.enum(["0", "1"]).optional().default("0"),

  // Optional integrations — empty string treated as unset.
  REDIS_URL: z.string().optional().default(""),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional().default(""),

  // ── Mailer fallback (used for INFRAOS users with no tenant SmtpConfig) ──
  // BROKER and CLIENT users resolve SMTP via prisma.smtpConfig per-tenant.
  // For provider-realm users (INFRAOS) we have no tenant, so we fall back
  // to these env vars. SMTP_FALLBACK_PASSWORD is plaintext here because the
  // SmtpConfig encryption story is per-tenant — for the fallback we trust
  // the platform secrets store (Vercel envs).
  SMTP_FALLBACK_HOST:       z.string().optional().default(""),
  SMTP_FALLBACK_PORT:       z.string().optional().default("587"),
  SMTP_FALLBACK_USER:       z.string().optional().default(""),
  SMTP_FALLBACK_PASSWORD:   z.string().optional().default(""),
  SMTP_FALLBACK_FROM_EMAIL: z.string().optional().default(""),
  SMTP_FALLBACK_FROM_NAME:  z.string().optional().default("AVORA CAPITAL"),
  SMTP_FALLBACK_ENCRYPTION: z.enum(["TLS", "SSL", "NONE", ""]).optional().default("TLS"),

  // ── Portal URLs — used to build reset-password links by realm ──
  // INFRAOS is single-tenant (just us). BROKER/CLIENT default URLs are
  // used when a tenant has no `primaryDomain` set yet.
  INFRAOS_PORTAL_URL:        z.string().optional().default(""),
  BROKER_PORTAL_URL_DEFAULT: z.string().optional().default(""),
  CLIENT_PORTAL_URL_DEFAULT: z.string().optional().default(""),

  // ── Platform super-admin notification address ──────────────────────────
  // Recipient for tenant lifecycle notifications (onboarding completed,
  // delete-confirmation request, etc). Defaults to the AeroNex CTO. Override
  // per-environment via Vercel env if needed (e.g. ops alias in prod).
  PLATFORM_SUPERADMIN_EMAIL: z.string().email().optional().default("cto@aeronextechhub.com"),
});

export type Env = z.infer<typeof Schema>;

let cached: Env | null = null;

export function loadEnv(): Env {
  if (cached) return cached;
  const parsed = Schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`[ENV] Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const env = new Proxy({} as Env, {
  get(_t, prop: string) {
    const v = loadEnv() as unknown as Record<string, unknown>;
    return v[prop];
  },
});
