import { authorize, isCtx, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { requireStepUp } from "@/lib/step-up";
import type { KycTier } from "@prisma/client";

/**
 * /api/clients/[id]/kyc
 *
 *   GET    — returns the client's current KYC state + submission history.
 *            CLIENT can only read their own; BROKER reads any client in tenant;
 *            INFRAOS reads any client in any tenant.
 *
 *   POST   — a CLIENT submits a new KYC packet.  body { tierRequested, documents[] }.
 *            Flips client.kyc to "PENDING" and client.kycTier to PENDING.
 *
 *   PATCH  — a BROKER_ADMIN reviews the latest submission.  body { decision: "APPROVED"|"REJECTED", note? }.
 *            On APPROVED promotes client.kycTier to submission.tierRequested.
 *            Audited CRIT either way.
 */

type DocIn = { kind: string; filename: string; sizeKb?: number; hash?: string };

const VALID_DOC_KINDS = new Set(["GOVERNMENT_ID", "PROOF_OF_ADDRESS", "PROOF_OF_FUNDS", "SELFIE", "OTHER"]);
const VALID_TARGET_TIERS: KycTier[] = ["BASIC", "FULL"];

async function clientForCtx(id: string, ctx: Awaited<ReturnType<typeof authorize>>) {
  if (!isCtx(ctx)) return { err: ctx as never };
  const client = await prisma.client.findFirst({ where: { OR: [{ id }, { code: id }] } });
  if (!client) return { err: json404("client not found") };

  // Tenant isolation.
  if (ctx.realm === "BROKER" && (!ctx.tenantId || ctx.tenantId !== client.tenantId)) {
    return { err: json403("not your client") };
  }
  if (ctx.realm === "CLIENT") {
    // CLIENT can only see their own record.
    const u = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
    if (!u || u.email.toLowerCase() !== client.email.toLowerCase()) return { err: json403("not your record") };
  }
  return { client };
}

export async function GET(req: Request, arg: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...BROKER_READ, "TRADER", "PROVIDER_ADMIN", "SUPPORT", "SECURITY", "READ_ONLY"],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await arg.params;

  const { err, client } = await clientForCtx(id, ctx);
  if (err) return err;

  const submissions = await prisma.kycSubmission.findMany({
    where: { clientId: client!.id },
    orderBy: { createdAt: "desc" },
    take: 25,
  });
  return json({
    clientId: client!.id,
    tier: client!.kycTier,
    legacyKyc: client!.kyc,
    note: client!.kycNote,
    reviewedAt: client!.kycReviewedAt,
    reviewedBy: client!.kycReviewedBy,
    submissions,
  });
}

export async function POST(req: Request, arg: { params: Promise<{ id: string }> }) {
  // Client-side submit. Must be a CLIENT realm user viewing their own record,
  // or a BROKER_ADMIN submitting on behalf of the client (operator-assist mode).
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_ADMIN, "TRADER"],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await arg.params;
  const body = await req.json().catch(() => ({}));

  const tierRequested = body?.tierRequested as KycTier | undefined;
  const docs: DocIn[] = Array.isArray(body?.documents) ? body.documents : [];
  if (!tierRequested || !VALID_TARGET_TIERS.includes(tierRequested)) return json400("tierRequested must be BASIC or FULL");
  if (docs.length === 0) return json400("at least one document is required");
  for (const d of docs) {
    if (!d || !d.kind || !d.filename) return json400("document.kind + filename required");
    if (!VALID_DOC_KINDS.has(d.kind)) return json400(`invalid document.kind: ${d.kind}`);
  }

  const { err, client } = await clientForCtx(id, ctx);
  if (err) return err;

  const submission = await prisma.$transaction(async (tx) => {
    const s = await tx.kycSubmission.create({
      data: {
        tenantId: client!.tenantId,
        clientId: client!.id,
        tierRequested,
        status: "PENDING",
        documents: docs as unknown as object,
      },
    });
    await tx.client.update({
      where: { id: client!.id },
      data: { kyc: "PENDING", kycTier: "PENDING" },
    });
    return s;
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "KYC_SUBMITTED", targetType: "Client", targetId: client!.id,
    tenantId: client!.tenantId, severity: "INFO",
    payload: { submissionId: submission.id, tierRequested, docCount: docs.length },
  });
  return json(submission, { status: 201 });
}

export async function PATCH(req: Request, arg: { params: Promise<{ id: string }> }) {
  // Review decision. BROKER_ADMIN only.
  const ctx = await authorize(req, {
    realms: ["BROKER"],
    roles: BROKER_ADMIN,
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await arg.params;
  const body = await req.json().catch(() => ({}));
  const decision = body?.decision as string | undefined;
  const note: string | undefined = typeof body?.note === "string" ? body.note : undefined;
  if (decision !== "APPROVED" && decision !== "REJECTED") return json400("decision must be APPROVED or REJECTED");

  if (decision === "APPROVED") {
    const stepUpRes = requireStepUp(req, ctx.userId, `kyc:approve:${id}`);
    if (stepUpRes) return stepUpRes;
  }

  const { err, client } = await clientForCtx(id, ctx);
  if (err) return err;

  const latest = await prisma.kycSubmission.findFirst({
    where: { clientId: client!.id, status: "PENDING" },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) return json400("no pending submission to review");

  const newTier: KycTier = decision === "APPROVED" ? latest.tierRequested : "REJECTED";
  const reviewer = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { id: true, email: true } });

  await prisma.$transaction(async (tx) => {
    await tx.kycSubmission.update({
      where: { id: latest.id },
      data: {
        status: decision,
        reviewerNote: note,
        reviewedAt: new Date(),
        reviewedBy: reviewer?.id ?? null,
      },
    });
    await tx.client.update({
      where: { id: client!.id },
      data: {
        kyc: decision === "APPROVED" ? newTier : "REJECTED",
        kycTier: newTier,
        kycNote: note ?? null,
        kycReviewedAt: new Date(),
        kycReviewedBy: reviewer?.id ?? null,
      },
    });
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: decision === "APPROVED" ? "KYC_APPROVED" : "KYC_REJECTED",
    targetType: "Client", targetId: client!.id,
    tenantId: client!.tenantId, severity: "CRIT",
    payload: { submissionId: latest.id, tier: newTier, note },
  });

  const fresh = await prisma.client.findUnique({ where: { id: client!.id } });
  return json(fresh);
}
