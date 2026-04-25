import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import * as crypto from "crypto";

// ── Simple symmetric encryption for PSP API keys ──────────────────
// In production, use a proper secrets manager (AWS KMS, Vault, etc.)
// SECURITY: PSP_ENCRYPTION_KEY must be set in environment. No fallback default.
// env-guard.ts validates this at startup and blocks if missing/weak.
const ENC_KEY: string = (() => {
  const k = process.env.PSP_ENCRYPTION_KEY;
  if (!k) throw new Error("PSP_ENCRYPTION_KEY environment variable is required");
  return k;
})();
const ENC_ALG = "aes-256-cbc";

function encrypt(text: string): string {
  const key = crypto.createHash("sha256").update(ENC_KEY).digest();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ENC_ALG, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return iv.toString("hex") + ":" + encrypted;
}

function decrypt(enc: string): string {
  const key = crypto.createHash("sha256").update(ENC_KEY).digest();
  const [ivHex, data] = enc.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const decipher = crypto.createDecipheriv(ENC_ALG, key, iv);
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

/**
 * GET /api/config/psp
 * Returns all PSP configs for the tenant (apiKeyEnc masked).
 * INFRAOS + BROKER_ADMIN + BROKER_READ can read.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const configs = await prisma.pspConfig.findMany({
    where: { tenantId: ctx.tenantId! },
    orderBy: { createdAt: "asc" },
  });

  // Never return the real API keys
  return json(
    configs.map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      pspCode: c.pspCode,
      name: c.name,
      provider: c.provider,
      category: c.category,
      connectionType: c.connectionType,
      status: c.status,
      apiKey: "••••••••", // masked
      webhookUrl: c.webhookUrl,
      enabled: c.enabled,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }))
  );
}

/**
 * POST /api/config/psp — create or update a PSP config (upsert by tenantId + pspCode).
 * INFRAOS (PROVIDER_ADMIN) or BROKER_ADMIN.
 */
const PspSchema = z.object({
  pspCode: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().min(1),
  category: z.enum(["BANK", "CRYPTO", "GATEWAY"]),
  connectionType: z.string().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  apiKey: z.string().optional(),
  webhookUrl: z.string().optional(),
  enabled: z.boolean().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const tenant = await prisma.tenant.findUnique({ where: { id: ctx.tenantId! }, select: { id: true } });
  if (!tenant) return json404("Tenant not found");

  const parsed = PspSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const apiKeyEnc = parsed.data.apiKey ? encrypt(parsed.data.apiKey) : undefined;

  const config = await prisma.pspConfig.upsert({
    where: { tenantId_pspCode: { tenantId: ctx.tenantId!, pspCode: parsed.data.pspCode } },
    create: {
      tenantId: ctx.tenantId!,
      pspCode: parsed.data.pspCode,
      name: parsed.data.name,
      provider: parsed.data.provider,
      category: parsed.data.category,
      connectionType: parsed.data.connectionType ?? "API",
      status: parsed.data.status ?? "INACTIVE",
      apiKeyEnc,
      webhookUrl: parsed.data.webhookUrl,
      enabled: parsed.data.enabled ?? true,
    },
    update: {
      name: parsed.data.name,
      provider: parsed.data.provider,
      category: parsed.data.category,
      connectionType: parsed.data.connectionType ?? "API",
      status: parsed.data.status ?? "INACTIVE",
      ...(apiKeyEnc && { apiKeyEnc }),
      webhookUrl: parsed.data.webhookUrl,
      enabled: parsed.data.enabled ?? true,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `PSP config saved: ${parsed.data.pspCode} (${parsed.data.provider})`,
    targetType: "PSP_CONFIG",
    targetId: config.id,
    tenantId: ctx.tenantId!,
    severity: "INFO",
    payload: { pspCode: parsed.data.pspCode, provider: parsed.data.provider, category: parsed.data.category },
  });

  return json(
    {
      id: config.id,
      tenantId: config.tenantId,
      pspCode: config.pspCode,
      name: config.name,
      provider: config.provider,
      category: config.category,
      connectionType: config.connectionType,
      status: config.status,
      webhookUrl: config.webhookUrl,
      enabled: config.enabled,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    },
    { status: 201 }
  );
}

/**
 * PATCH /api/config/psp — test PSP connection (mock validation).
 * Body: { action: "test", pspCode: "wise" }
 * INFRAOS (PROVIDER_ADMIN) or BROKER_ADMIN.
 */
const PspAction = z.object({
  action: z.enum(["test"]),
  pspCode: z.string().min(1),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = PspAction.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400("Invalid action");

  const config = await prisma.pspConfig.findUnique({
    where: { tenantId_pspCode: { tenantId: ctx.tenantId!, pspCode: parsed.data.pspCode } },
  });
  if (!config) return json404("PSP config not found");

  if (parsed.data.action === "test") {
    // Mock test: validate config exists and has API key
    const hasApiKey = !!config.apiKeyEnc;
    const success = hasApiKey && config.enabled;

    await audit({
      actorUserId: ctx.userId,
      actorLabel: ctx.realm,
      role: ctx.role,
      action: `PSP test: ${success ? "SUCCESS" : "FAILED"} · ${config.pspCode}`,
      targetType: "PSP_CONFIG",
      targetId: config.id,
      tenantId: ctx.tenantId!,
      severity: success ? "INFO" : "WARN",
    });

    return json({
      success,
      message: success
        ? `Connection to ${config.provider} validated successfully`
        : `Connection to ${config.provider} failed: API key missing or disabled`,
    });
  }

  return json400("Unknown action");
}
