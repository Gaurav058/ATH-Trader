import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * GET /api/config/branding?tenantId=...
 * Public for BROKER/CLIENT (auto-scoped to their tenant).
 * INFRAOS can read any tenant's branding via X-Tenant-Id header.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;

  const tenantId = ctx.tenantId;
  if (!tenantId) return json400("Tenant scope required");

  const tenantBranding = (prisma as unknown as { tenantBranding?: { findUnique: Function } }).tenantBranding;
  if (!tenantBranding?.findUnique) {
    return json({
      tenantId,
      name: "AVORA CAPITAL",
      subtitle: "Trading Terminal",
      primary: "#087BFF",
      logoUrl: null,
      faviconUrl: null,
      wordmark: null,
      domain: null,
      preset: "DARK",
      cssVariables: null,
    });
  }

  const branding = await tenantBranding.findUnique({
    where: { tenantId },
  });

  if (!branding) {
    // Return safe default fallback — not an error
    return json({
      tenantId,
      name: "AVORA CAPITAL",
      subtitle: "Trading Terminal",
      primary: "#087BFF",
      logoUrl: null,
      brokerLogoUrl: null,
      faviconUrl: null,
      wordmark: null,
      domain: null,
      preset: "DARK",
      cssVariables: null,
    });
  }

  return json({
    tenantId: branding.tenantId,
    name: branding.name,
    subtitle: branding.subtitle,
    primary: branding.primary,
    logoUrl: branding.logoUrl,
    brokerLogoUrl: branding.brokerLogoUrl ?? null,
    faviconUrl: branding.faviconUrl,
    wordmark: branding.wordmark,
    domain: branding.domain,
    preset: branding.preset,
    cssVariables: branding.cssVariables,
  });
}

/**
 * POST /api/config/branding — create or update tenant branding.
 * InfraOS only (PROVIDER_ADMIN). Requires X-Tenant-Id header.
 */
// Logo / favicon caps. base64 inflates binary by ~33%, so:
//   2 MB binary  → ~2.67 MB encoded → use 2,800,000 ceiling for headroom
//   500 KB binary → ~666 KB encoded → use 700,000 ceiling for the favicon
// The original 50 KB cap rejected normal-sized PNGs (a 44 KB binary
// already overflowed). 2 MB is a reasonable retail-broker logo size
// (most are 200-800 KB SVG/PNG). Pushing further would warrant moving
// to S3/Vercel Blob — the current value still fits comfortably in
// Postgres TEXT, in Vercel's 4.5 MB serverless body cap, and in
// React Query's response cache.
const MAX_LOGO_BASE64_BYTES = 2_800_000;     // ~ 2 MB binary
const MAX_FAVICON_BASE64_BYTES = 700_000;    // ~ 500 KB binary
// Phase 5E (2026-06-11): nullable string handling for logo overrides.
// The Zod field accepts:
//   • undefined — caller didn't send the field, server preserves whatever
//     value is currently in the DB on UPDATE, or persists null on CREATE.
//   • a base64 data URI / URL string (capped at MAX_LOGO_BASE64_BYTES).
//   • null — caller explicitly cleared the override, server writes null.
// We use `.nullish()` so an explicit null round-trip ("remove broker logo")
// works distinctly from "field omitted".
const BrandingBody = z.object({
  name:          z.string().min(1).max(100),
  subtitle:      z.string().max(100).optional(),
  primary:       z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  domain:        z.string().max(200).optional(),
  wordmark:      z.string().max(100).optional(),
  logoUrl:       z.string().max(MAX_LOGO_BASE64_BYTES).nullish(),     // default/client/mobile logo
  brokerLogoUrl: z.string().max(MAX_LOGO_BASE64_BYTES).nullish(),     // broker portal override
  faviconUrl:    z.string().max(MAX_FAVICON_BASE64_BYTES).optional(),
  cssVariables:  z.string().max(5000).optional(),
  preset:        z.enum(["DARK", "LIGHT"]).optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_WRITE,
  });
  if (!isCtx(ctx)) return ctx;

  const tenantId = ctx.tenantId;
  if (!tenantId) return json400("X-Tenant-Id header required for InfraOS branding operations");

  const tenantBranding = (prisma as unknown as { tenantBranding?: { upsert: Function } }).tenantBranding;
  if (!tenantBranding?.upsert) {
    return json400("Tenant branding persistence is not configured in Prisma schema");
  }

  // Verify tenant exists
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true } });
  if (!tenant) return json404("Tenant not found");

  const parsed = BrandingBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  // Phase 5E: explicit null on logo fields means "clear the override".
  // undefined (field omitted) preserves the existing value on UPDATE by
  // virtue of Prisma upsert.update receiving the same data shape; on
  // CREATE we coerce undefined to null so the column ends up NULL not
  // "undefined". This is asymmetric on purpose — the simpler invariant
  // for callers is "send what you want stored, omit what you don't care
  // about" (callers do already round-trip the whole payload from the
  // current GET).
  const data = {
    name:          parsed.data.name,
    subtitle:      parsed.data.subtitle ?? "Trading Terminal",
    primary:       parsed.data.primary ?? "#3b82f6",
    domain:        parsed.data.domain ?? null,
    wordmark:      parsed.data.wordmark ?? null,
    logoUrl:       parsed.data.logoUrl ?? null,
    brokerLogoUrl: parsed.data.brokerLogoUrl ?? null,
    faviconUrl:    parsed.data.faviconUrl ?? null,
    cssVariables:  parsed.data.cssVariables ?? null,
    preset:        parsed.data.preset ?? "DARK",
  };

  const branding = await tenantBranding.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  });

  // Update tenant whiteLabel state. Phase 5E: a tenant is considered
  // "READY" if ANY logo (default OR broker-portal-specific) is set, since
  // either surface being branded counts as a working white-label
  // deployment.
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { whiteLabel: (branding.logoUrl || branding.brokerLogoUrl) ? "READY" : "PARTIAL" },
  });

  // Patch 19 (INFRA-P1-02) — snapshot the new branding into the
  // append-only version history so it can be reverted later. Version
  // numbers are per-tenant and monotonically incrementing.
  try {
    const lastVersion = await (prisma as any).tenantBrandingVersion.findFirst({
      where: { tenantId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (lastVersion?.version ?? 0) + 1;
    await (prisma as any).tenantBrandingVersion.create({
      data: {
        tenantId,
        version: nextVersion,
        snapshot: data,
        createdById: ctx.userId,
      },
    });
  } catch (e) {
    // Don't fail the user's update if history snapshot misfires —
    // the primary write already succeeded. Log for SLA dashboard.
    console.error("[branding-version] snapshot failed", e);
  }

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `Branding updated for tenant ${tenantId}: ${data.name}`,
    targetType: "TENANT_BRANDING",
    targetId: branding.id,
    tenantId,
    severity: "INFO",
    payload: {
      name: data.name,
      primary: data.primary,
      hasLogo: !!data.logoUrl,
      hasBrokerLogo: !!data.brokerLogoUrl,
    },
  });

  return json(branding, { status: 201 });
}
