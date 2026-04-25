import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

// Upload directory — in production, replace with S3/R2 presigned URL flow
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads");

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * POST /api/uploads
 * Accepts multipart form data with a single file + metadata fields.
 * Returns { url, filename, size, contentType }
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

  // Generate safe filename: tenantId/uuid.ext
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const safeExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(ext) ? ext : "bin";
  const fileId = crypto.randomUUID();
  const tenantDir = path.join(UPLOAD_DIR, ctx.tenantId!);
  if (!fs.existsSync(tenantDir)) {
    fs.mkdirSync(tenantDir, { recursive: true });
  }
  const filename = `${fileId}.${safeExt}`;
  const filePath = path.join(tenantDir, filename);

  // Write file to disk
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(filePath, buffer);

  // Relative URL for storage in DB
  const url = `/uploads/${ctx.tenantId}/${filename}`;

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
    payload: { filename, contentType: file.type, size: file.size, depositId },
  });

  return json({ url, filename, size: file.size, contentType: file.type }, { status: 201 });
}
