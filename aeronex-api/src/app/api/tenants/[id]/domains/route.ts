/**
 * GET  /api/tenants/:id/domains
 *   → list this tenant's DomainBinding rows with current status.
 *
 * POST /api/tenants/:id/domains
 *   body: { kind: "BROKER_PORTAL" | "CLIENT_PORTAL", action: "attach" | "verify" }
 *   - attach: call Vercel to bind the host, store the verification record.
 *   - verify: re-poll Vercel; mark LIVE if verified.
 *
 * RBAC: INFRAOS_WRITE for both attach/verify. We never expose the Vercel
 * API token; only the verification challenge (CNAME/TXT records) is
 * surfaced in the response.
 */
import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { attachDomainToVercel, verifyDomainWithVercel } from "@/lib/vercel-domains";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const auth = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(auth)) return auth;
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: { id: true, brokerPortalHost: true, brokerPortalPath: true, clientPortalHost: true, clientPortalPath: true, domainStatus: true, domainVerifiedAt: true },
  });
  if (!tenant) return json400("Tenant not found");
  const bindings = await prisma.domainBinding.findMany({
    where: { tenantId: id },
    orderBy: { createdAt: "asc" },
  });
  return json({ tenant, bindings });
}

const PostBody = z.object({
  kind: z.enum(["BROKER_PORTAL", "CLIENT_PORTAL"]),
  action: z.enum(["attach", "verify"]),
});

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const auth = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(auth)) return auth;
  const body = await req.json().catch(() => ({}));
  const parsed = PostBody.safeParse(body);
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { kind, action } = parsed.data;

  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: { id: true, brokerPortalHost: true, clientPortalHost: true },
  });
  if (!tenant) return json400("Tenant not found");

  const host = kind === "BROKER_PORTAL" ? tenant.brokerPortalHost : tenant.clientPortalHost;
  if (!host) return json400(`Tenant ${tenant.id} has no ${kind} host configured`);

  const binding = await prisma.domainBinding.findFirst({
    where: { tenantId: tenant.id, kind },
  });
  if (!binding) return json400(`No DomainBinding row exists for ${tenant.id}/${kind}`);

  if (action === "attach") {
    const result = await attachDomainToVercel({ host, kind });
    if (!result.ok) {
      await prisma.domainBinding.update({
        where: { id: binding.id },
        data: {
          status: "FAILED",
          lastVerifyAttemptAt: new Date(),
          lastVerifyError: result.error.slice(0, 500),
        },
      });
      await audit({
        actorUserId: auth.userId, actorLabel: "InfraOS", role: auth.role,
        action: `Vercel attach FAILED for ${host} (${kind}): ${result.error.slice(0, 200)}`,
        targetType: "TENANT", targetId: tenant.id, tenantId: tenant.id, severity: "CRIT",
        payload: { kind, host, error: result.error, status: result.status },
      }).catch(() => {});
      return json400(result.error);
    }
    await prisma.domainBinding.update({
      where: { id: binding.id },
      data: {
        vercelProjectId: result.vercelProjectId,
        verificationRecord: result.verification as never,
        // If Vercel returned no verification records, the domain auto-verified.
        status: (result.verification && result.verification.length === 0) ? "LIVE" : "PENDING_DNS",
        verifiedAt: (result.verification && result.verification.length === 0) ? new Date() : null,
        lastVerifyAttemptAt: new Date(),
        lastVerifyError: null,
      },
    });
    await audit({
      actorUserId: auth.userId, actorLabel: "InfraOS", role: auth.role,
      action: `Vercel attach OK for ${host} (${kind})`,
      targetType: "TENANT", targetId: tenant.id, tenantId: tenant.id, severity: "INFO",
      payload: { kind, host, verificationRecords: result.verification.length, vercelProjectId: result.vercelProjectId },
    }).catch(() => {});
    return json({ ok: true, kind, host, verification: result.verification });
  }

  // action === "verify"
  const result = await verifyDomainWithVercel({ host, kind });
  if (!result.ok) {
    await prisma.domainBinding.update({
      where: { id: binding.id },
      data: { status: "VERIFYING", lastVerifyAttemptAt: new Date(), lastVerifyError: result.error.slice(0, 500) },
    });
    return json400(result.error);
  }
  const isLive = !result.verification || result.verification.length === 0;
  await prisma.domainBinding.update({
    where: { id: binding.id },
    data: {
      status: isLive ? "LIVE" : "PENDING_DNS",
      verifiedAt: isLive ? new Date() : null,
      lastVerifyAttemptAt: new Date(),
      lastVerifyError: null,
      verificationRecord: result.verification as never,
    },
  });
  // Mirror onto the Tenant row for convenience (UIs only need to read one place).
  if (isLive) {
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { domainStatus: "LIVE", domainVerifiedAt: new Date() },
    });
  }
  await audit({
    actorUserId: auth.userId, actorLabel: "InfraOS", role: auth.role,
    action: `Vercel verify ${isLive ? "LIVE" : "PENDING"} for ${host} (${kind})`,
    targetType: "TENANT", targetId: tenant.id, tenantId: tenant.id, severity: isLive ? "INFO" : "WARN",
    payload: { kind, host, isLive, verificationRecords: result.verification.length },
  }).catch(() => {});
  return json({ ok: true, kind, host, isLive, verification: result.verification });
}
