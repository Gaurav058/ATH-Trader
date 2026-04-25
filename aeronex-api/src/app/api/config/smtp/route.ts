import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import * as crypto from "crypto";

// ── Simple symmetric encryption for SMTP passwords ──────────────────
// In production, use a proper secrets manager (AWS KMS, Vault, etc.)
// SECURITY: SMTP_ENCRYPTION_KEY must be set in environment. No fallback default.
// env-guard.ts validates this at startup and blocks if missing/weak.
const ENC_KEY: string = (() => {
  const k = process.env.SMTP_ENCRYPTION_KEY;
  if (!k) throw new Error("SMTP_ENCRYPTION_KEY environment variable is required");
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
 * GET /api/config/smtp
 * Returns SMTP config for the tenant (password masked).
 * INFRAOS + BROKER_ADMIN can read.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const config = await prisma.smtpConfig.findUnique({
    where: { tenantId: ctx.tenantId! },
  });

  if (!config) {
    return json({ configured: false, tenantId: ctx.tenantId });
  }

  // Never return the real password
  return json({
    configured: true,
    tenantId: config.tenantId,
    host: config.host,
    port: config.port,
    username: config.username,
    password: "••••••••",  // masked
    fromEmail: config.fromEmail,
    fromName: config.fromName,
    encryption: config.encryption,
    verified: config.verified,
    updatedAt: config.updatedAt,
  });
}

/**
 * POST /api/config/smtp — create or update SMTP config.
 * INFRAOS (PROVIDER_ADMIN) or BROKER_ADMIN.
 */
const SmtpBody = z.object({
  host:       z.string().min(1).max(200),
  port:       z.number().int().min(1).max(65535).default(587),
  username:   z.string().min(1).max(200),
  password:   z.string().min(1).max(200),
  fromEmail:  z.string().email().max(200),
  fromName:   z.string().min(1).max(100),
  encryption: z.enum(["TLS", "SSL", "NONE"]).default("TLS"),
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

  const parsed = SmtpBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const passwordEnc = encrypt(parsed.data.password);

  const config = await prisma.smtpConfig.upsert({
    where: { tenantId: ctx.tenantId! },
    create: {
      tenantId: ctx.tenantId!,
      host: parsed.data.host,
      port: parsed.data.port,
      username: parsed.data.username,
      passwordEnc,
      fromEmail: parsed.data.fromEmail,
      fromName: parsed.data.fromName,
      encryption: parsed.data.encryption,
      verified: false,
    },
    update: {
      host: parsed.data.host,
      port: parsed.data.port,
      username: parsed.data.username,
      passwordEnc,
      fromEmail: parsed.data.fromEmail,
      fromName: parsed.data.fromName,
      encryption: parsed.data.encryption,
      verified: false, // reset verification on config change
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `SMTP config saved: ${parsed.data.host}:${parsed.data.port} from=${parsed.data.fromEmail}`,
    targetType: "SMTP_CONFIG",
    targetId: config.id,
    tenantId: ctx.tenantId!,
    severity: "WARN",
    payload: { host: parsed.data.host, port: parsed.data.port, fromEmail: parsed.data.fromEmail },
  });

  return json({
    configured: true,
    tenantId: config.tenantId,
    host: config.host,
    port: config.port,
    fromEmail: config.fromEmail,
    fromName: config.fromName,
    encryption: config.encryption,
    verified: config.verified,
  }, { status: 201 });
}

/**
 * PATCH /api/config/smtp — test SMTP connection by attempting to connect.
 * Body: { action: "test" }
 */
const SmtpAction = z.object({
  action: z.enum(["test"]),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = SmtpAction.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400("Invalid action");

  const config = await prisma.smtpConfig.findUnique({ where: { tenantId: ctx.tenantId! } });
  if (!config) return json404("SMTP not configured. Save config first.");

  if (parsed.data.action === "test") {
    // Attempt real SMTP connection test
    try {
      const net = await import("net");
      const result = await new Promise<{ success: boolean; message: string }>((resolve) => {
        const socket = net.createConnection({ host: config.host, port: config.port, timeout: 5000 });
        socket.on("connect", () => {
          socket.destroy();
          resolve({ success: true, message: `Connected to ${config.host}:${config.port} successfully` });
        });
        socket.on("timeout", () => {
          socket.destroy();
          resolve({ success: false, message: `Connection to ${config.host}:${config.port} timed out` });
        });
        socket.on("error", (err) => {
          resolve({ success: false, message: `Connection failed: ${err.message}` });
        });
      });

      if (result.success) {
        await prisma.smtpConfig.update({
          where: { tenantId: ctx.tenantId! },
          data: { verified: true },
        });
      }

      await audit({
        actorUserId: ctx.userId,
        actorLabel: ctx.realm,
        role: ctx.role,
        action: `SMTP test: ${result.success ? "SUCCESS" : "FAILED"} · ${config.host}:${config.port}`,
        targetType: "SMTP_CONFIG",
        targetId: config.id,
        tenantId: ctx.tenantId!,
        severity: result.success ? "INFO" : "WARN",
      });

      return json(result);
    } catch (err) {
      return json({ success: false, message: `Test failed: ${(err as Error).message}` });
    }
  }

  return json400("Unknown action");
}
