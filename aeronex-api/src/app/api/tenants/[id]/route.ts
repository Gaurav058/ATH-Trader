import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const t = await prisma.tenant.findUnique({ where: { id }, include: {
    feedBindings: { include: { provider: true } },
    lpBindings: { include: { lp: true } },
  }});
  if (!t) return json404("Tenant not found");
  return json(t);
}

// PatchTenant accepts ALL fields exposed in the InfraOS registry/settings UI.
// Every field is optional — only fields actually included in the PATCH body
// are written. `reason` is the operator's free-text justification and is
// captured in the audit log, never on the row itself.
const PatchTenant = z.object({
  // Identity
  name:           z.string().min(2).max(200).optional(),
  legalEntity:    z.string().min(2).max(200).optional(),
  region:         z.string().min(1).max(40).optional(),
  primaryDomain:  z.string().max(200).optional(),
  contactPhone:   z.string().min(5).max(40).optional(),
  contactAddress: z.string().min(5).max(500).optional(),
  // Commercial
  plan:         z.enum(["STANDARD","PRO","ENTERPRISE","CUSTOM"]).optional(),
  environment:  z.enum(["PROD","STAGE","DEV"]).optional(),
  billingCycle: z.enum(["MONTHLY","QUARTERLY","ANNUAL"]).optional(),
  // Operational state
  lifecycle:  z.enum(["DRAFT","ONBOARDING","PROVISIONING","CONFIG_PENDING","QA_REVIEW","READY","LIVE","RESTRICTED","SUSPENDED","EXPIRED","ARCHIVED"]).optional(),
  launch:     z.string().max(40).optional(),
  payment:    z.enum(["PAID","DUE_SOON","GRACE","OVERDUE","SUSPENSION_RISK","SUSPENDED_BILLING"]).optional(),
  compliance: z.enum(["NOT_CONFIGURED","PARTIAL","CONFIGURED","AT_RISK","ESCALATED"]).optional(),
  security:   z.enum(["SAFE","GUARDED","ELEVATED","HIGH_RISK","CRITICAL"]).optional(),
  whiteLabel: z.enum(["DRAFT","PARTIAL","READY","LIVE"]).optional(),
  // Assignment + audit
  supportEngineer: z.string().max(200).optional(),
  reason: z.string().max(500).optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = PatchTenant.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason, ...patch } = parsed.data;

  const prev = await prisma.tenant.findUnique({ where: { id } });
  if (!prev) return json404("Tenant not found");
  const next = await prisma.tenant.update({
    where: { id },
    data: { ...patch, lastUpdatedBy: ctx.userId, lastActivity: new Date() },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant patched: ${Object.keys(patch).join(", ")}${reason ? ` · reason: ${reason}` : ""}`,
    targetType: "TENANT", targetId: id, tenantId: id,
    severity: patch.lifecycle === "SUSPENDED" || patch.lifecycle === "RESTRICTED" ? "CRIT" : "INFO",
    payload: { prev, next, reason },
  });

  return json(next);
}
