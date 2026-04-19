import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_ADMIN, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

// ── Default email templates ──────────────────────────────────────
const DEFAULT_TEMPLATES = [
  {
    code: "WELCOME",
    name: "Welcome Email",
    subject: "Welcome to {{brokerName}}, {{clientName}}!",
    bodyHtml: "<h2>Welcome, {{clientName}}!</h2><p>Your account <strong>{{accountId}}</strong> is ready. Log in at {{loginUrl}} to get started.</p>",
    variables: '["brokerName","clientName","accountId","loginUrl"]',
  },
  {
    code: "DEPOSIT_CONFIRM",
    name: "Deposit Confirmation",
    subject: "Deposit of {{amount}} {{currency}} Confirmed",
    bodyHtml: "<p>Your deposit of <strong>{{amount}} {{currency}}</strong> to account {{accountId}} has been confirmed.</p><p>Reference: {{reference}}</p>",
    variables: '["amount","currency","accountId","reference"]',
  },
  {
    code: "WITHDRAWAL_CONFIRM",
    name: "Withdrawal Confirmation",
    subject: "Withdrawal of {{amount}} {{currency}} Processed",
    bodyHtml: "<p>Your withdrawal of <strong>{{amount}} {{currency}}</strong> from account {{accountId}} has been processed.</p>",
    variables: '["amount","currency","accountId"]',
  },
  {
    code: "KYC_APPROVED",
    name: "KYC Approval",
    subject: "Your KYC Verification is Complete",
    bodyHtml: "<p>Congratulations {{clientName}}, your identity verification (KYC) has been approved. Your tier is now <strong>{{kycTier}}</strong>.</p>",
    variables: '["clientName","kycTier"]',
  },
  {
    code: "MARGIN_CALL",
    name: "Margin Call Alert",
    subject: "Margin Call on Account {{accountId}}",
    bodyHtml: "<p><strong>Margin Warning:</strong> Account {{accountId}} equity has dropped to {{equityPct}}% of required margin. Please add funds or reduce positions to avoid liquidation.</p>",
    variables: '["accountId","equityPct","equity","margin"]',
  },
  {
    code: "PASSWORD_RESET",
    name: "Password Reset",
    subject: "Reset Your Password",
    bodyHtml: "<p>Click the link below to reset your password:</p><p><a href=\"{{resetUrl}}\">{{resetUrl}}</a></p><p>This link expires in 1 hour.</p>",
    variables: '["resetUrl"]',
  },
];

// ── Variable substitution helper ──────────────────────────────────
function substituteVariables(text: string, vars: Record<string, string | number>): string {
  let result = text;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`{{${key}}}`, "g"), String(value));
  }
  return result;
}

/**
 * GET /api/config/email-templates
 * Returns all email templates for the tenant.
 * Auto-seeds defaults if none exist.
 * Authorized for INFRAOS_READ + BROKER_ADMIN + BROKER_READ.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_ADMIN, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const existing = await prisma.emailTemplate.findMany({
    where: { tenantId: ctx.tenantId! },
    orderBy: { code: "asc" },
  });

  // Auto-seed defaults if none exist
  if (existing.length === 0) {
    const created = await prisma.emailTemplate.createMany({
      data: DEFAULT_TEMPLATES.map((t) => ({
        tenantId: ctx.tenantId!,
        code: t.code,
        name: t.name,
        subject: t.subject,
        bodyHtml: t.bodyHtml,
        variables: t.variables,
      })),
    });

    const templates = await prisma.emailTemplate.findMany({
      where: { tenantId: ctx.tenantId! },
      orderBy: { code: "asc" },
    });

    return json({ templates, seeded: true });
  }

  return json({ templates: existing, seeded: false });
}

/**
 * POST /api/config/email-templates
 * Create or update a template (upsert by tenantId + code).
 * Authorized for INFRAOS_WRITE + BROKER_ADMIN.
 */
const TemplateSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(100),
  subject: z.string().min(1).max(500),
  bodyHtml: z.string().min(1),
  bodyText: z.string().optional(),
  variables: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const tenant = await prisma.tenant.findUnique({
    where: { id: ctx.tenantId! },
    select: { id: true },
  });
  if (!tenant) return json404("Tenant not found");

  const parsed = TemplateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const template = await prisma.emailTemplate.upsert({
    where: {
      tenantId_code: {
        tenantId: ctx.tenantId!,
        code: parsed.data.code,
      },
    },
    create: {
      tenantId: ctx.tenantId!,
      code: parsed.data.code,
      name: parsed.data.name,
      subject: parsed.data.subject,
      bodyHtml: parsed.data.bodyHtml,
      bodyText: parsed.data.bodyText,
      variables: parsed.data.variables,
      isActive: parsed.data.isActive ?? true,
    },
    update: {
      name: parsed.data.name,
      subject: parsed.data.subject,
      bodyHtml: parsed.data.bodyHtml,
      bodyText: parsed.data.bodyText,
      variables: parsed.data.variables,
      isActive: parsed.data.isActive !== undefined ? parsed.data.isActive : undefined,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `Email template saved: ${parsed.data.code} (${parsed.data.name})`,
    targetType: "EMAIL_TEMPLATE",
    targetId: template.id,
    tenantId: ctx.tenantId!,
    severity: "INFO",
    payload: { code: parsed.data.code, name: parsed.data.name },
  });

  return json(template, { status: 201 });
}

/**
 * PATCH /api/config/email-templates
 * Preview a template with sample variables.
 * Body: { code: "WELCOME", variables: { clientName: "John", brokerName: "AcmeFX" } }
 * Returns the rendered subject and body with variables substituted.
 * Authorized for INFRAOS_READ + BROKER_READ.
 */
const PreviewSchema = z.object({
  code: z.string().min(1),
  variables: z.record(z.union([z.string(), z.number()])).optional(),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = PreviewSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const template = await prisma.emailTemplate.findUnique({
    where: {
      tenantId_code: {
        tenantId: ctx.tenantId!,
        code: parsed.data.code,
      },
    },
  });
  if (!template) return json404(`Template ${parsed.data.code} not found`);

  const vars = parsed.data.variables || {};
  const renderedSubject = substituteVariables(template.subject, vars);
  const renderedBodyHtml = substituteVariables(template.bodyHtml, vars);
  const renderedBodyText = template.bodyText ? substituteVariables(template.bodyText, vars) : undefined;

  return json({
    code: template.code,
    subject: renderedSubject,
    bodyHtml: renderedBodyHtml,
    bodyText: renderedBodyText,
    usedVariables: Object.keys(vars),
    availableVariables: template.variables ? JSON.parse(template.variables) : [],
  });
}
