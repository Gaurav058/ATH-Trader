import { authorize, isCtx, json, json400, json404 } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import type { KycTier } from "@prisma/client";

/**
 * /api/me/kyc  — self-service KYC for the logged-in CLIENT (or BROKER acting on self).
 *   GET  returns { clientId, tier, note, submissions[] }.
 *   POST body { tierRequested, documents[] } — creates a PENDING submission.
 */

type DocIn = { kind: string; filename: string; sizeKb?: number; hash?: string };
const VALID_DOC_KINDS = new Set(["GOVERNMENT_ID", "PROOF_OF_ADDRESS", "PROOF_OF_FUNDS", "SELFIE", "OTHER"]);
const VALID_TARGET_TIERS: KycTier[] = ["BASIC", "FULL"];

async function resolveMyClient(ctx: { userId: string; email: string }) {
  const u = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
  const email = u?.email ?? ctx.email; // fallback for demo/synthetic users
  return prisma.client.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
}

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["CLIENT", "BROKER"], requireTenant: false });
  if (!isCtx(ctx)) return ctx;
  const client = await resolveMyClient(ctx);
  if (!client) return json404("no client record linked to this user");

  const submissions = await prisma.kycSubmission.findMany({
    where: { clientId: client.id },
    orderBy: { createdAt: "desc" },
    take: 25,
  });
  return json({
    clientId: client.id,
    tier: client.kycTier,
    legacyKyc: client.kyc,
    note: client.kycNote,
    reviewedAt: client.kycReviewedAt,
    submissions,
  });
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["CLIENT", "BROKER"], requireTenant: false });
  if (!isCtx(ctx)) return ctx;
  const client = await resolveMyClient(ctx);
  if (!client) return json404("no client record linked to this user");

  const body = await req.json().catch(() => ({}));
  const tierRequested = body?.tierRequested as KycTier | undefined;
  const docs: DocIn[] = Array.isArray(body?.documents) ? body.documents : [];
  if (!tierRequested || !VALID_TARGET_TIERS.includes(tierRequested)) return json400("tierRequested must be BASIC or FULL");
  if (docs.length === 0) return json400("at least one document is required");
  for (const d of docs) {
    if (!d || !d.kind || !d.filename) return json400("document.kind + filename required");
    if (!VALID_DOC_KINDS.has(d.kind)) return json400(`invalid document.kind: ${d.kind}`);
  }

  const submission = await prisma.$transaction(async (tx) => {
    const s = await tx.kycSubmission.create({
      data: {
        tenantId: client.tenantId,
        clientId: client.id,
        tierRequested,
        status: "PENDING",
        documents: docs as unknown as object,
      },
    });
    await tx.client.update({
      where: { id: client.id },
      data: { kyc: "PENDING", kycTier: "PENDING" },
    });
    return s;
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "KYC_SUBMITTED", targetType: "Client", targetId: client.id,
    tenantId: client.tenantId, severity: "INFO",
    payload: { submissionId: submission.id, tierRequested, docCount: docs.length, self: true },
  });
  return json(submission, { status: 201 });
}
