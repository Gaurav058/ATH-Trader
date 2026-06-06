import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import * as crypto from "crypto";
import { put } from "@vercel/blob";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * POST /api/uploads
 *
 * Accepts multipart form data with a single file + metadata fields and
 * stores it in Vercel Blob. Vercel's serverless filesystem is read-only,
 * so the previous fs.writeFileSync approach was guaranteed to fail with
 * EROFS in production — see incident 2026-06-04.
 *
 * Returns { url, filename, size, contentType } where `url` is an auth-
 * protected proxy URL (/api/uploads/{id}). The raw Blob URL is never
 * sent to clients — @vercel/blob only supports access:"public" (URLs
 * are random but publicly fetchable by anyone holding the URL). KYC
 * documents and deposit proofs are PII under our compliance posture,
 * so viewing is gated through the proxy at /api/uploads/[id] which
 * enforces session auth + tenant scope before streaming bytes back.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const formData = await req.formData().catch(() => null);
  if (!formData) return json400("Expected multipart form data");

  const file = formData.get("file") as File | null;
  if (!file || !(file instanceof File)) return json400("No file provided");

  // Validate file size
  if (file.size > MAX_FILE_SIZE) return json400(`File too large (max ${MAX_FILE_SIZE / 1024 / 1024}MB)`);

  // Validate content type
  if (!ALLOWED_TYPES.includes(file.type)) {
    return json400(`File type not allowed. Accepted: ${ALLOWED_TYPES.join(", ")}`);
  }

  // Fail fast if Vercel Blob isn't provisioned — clearer than letting
  // put() throw with an opaque message.
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return json(
      { error: "Upload backend not configured (BLOB_READ_WRITE_TOKEN missing)" },
      { status: 500 },
    );
  }

  // Generate safe blob path: tenants/{tenantId}/{uuid}.{ext}
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const safeExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(ext) ? ext : "bin";
  const fileId = crypto.randomUUID();
  const blobPath = `tenants/${ctx.tenantId}/${fileId}.${safeExt}`;

  // Upload to Vercel Blob. We catch and surface failures explicitly so
  // the client sees a usable 502 instead of a generic 500.
  let blob;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    blob = await put(blobPath, buffer, {
      access: "public",
      contentType: file.type,
      addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json(
      { error: "Blob upload failed", detail: message },
      { status: 502 },
    );
  }

  // Public-facing URL is the auth proxy, not the raw blob URL.
  // The raw blob URL is recorded in the audit payload below and only
  // resolved when the proxy serves a GET with valid session + tenant scope.
  const url = `/api/uploads/${fileId}`;

  // Optionally link to a deposit if depositId provided
  const depositId = formData.get("depositId") as string | null;
  if (depositId) {
    const deposit = await prisma.deposit.findUnique({ where: { id: depositId } });
    if (deposit && deposit.tenantId === ctx.tenantId) {
      await prisma.deposit.update({
        where: { id: depositId },
        data: { proofUrl: url },
      });
    }
  }

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `File uploaded: ${file.name} (${(file.size / 1024).toFixed(1)}KB)`,
    targetType: "UPLOAD",
    targetId: fileId,
    tenantId: ctx.tenantId!,
    severity: "INFO",
    payload: {
      filename: file.name,
      blobPath,
      blobUrl: blob.url,
      contentType: file.type,
      size: file.size,
      depositId,
    },
  });

  return json(
    { url, filename: file.name, size: file.size, contentType: file.type },
    { status: 201 },
  );
}
