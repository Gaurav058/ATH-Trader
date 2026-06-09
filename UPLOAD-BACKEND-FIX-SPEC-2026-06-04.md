# Upload Backend Fix Spec — Vercel Blob + Auth Proxy

**Date:** 2026-06-04
**Author:** Claude (diagnosis + spec)
**Audience:** AJ / GS / AJJU (whoever picks this up)
**Status:** Ready to implement
**Severity:** BLOCKER for KYC, deposits-with-proof, and any feature that uploads files

---

## 1. Problem

`POST /api/uploads` returns **500** on Vercel production. Vercel function logs show:

```
Error: EROFS: read-only file system, open '/var/task/aeronex-api/...BRK-1001/...AM.png'
```

### Root cause (verified in `aeronex-api/src/app/api/uploads/route.ts`)

The route writes uploaded files to the local filesystem:

```typescript
// Line 9
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads");
// → /var/task/aeronex-api/uploads on Vercel

// Lines 12-14, run at module load
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Lines 51-53, run per-request
const tenantDir = path.join(UPLOAD_DIR, ctx.tenantId!);
if (!fs.existsSync(tenantDir)) {
  fs.mkdirSync(tenantDir, { recursive: true });
}

// Line 59
fs.writeFileSync(filePath, buffer);
```

Vercel serverless functions deploy to `/var/task/` which is **read-only**. The only writable path is `/tmp/`, and even that is **ephemeral** (gone after the function instance dies). Files written to `/tmp/` could not be served back to the client later because subsequent requests would hit a different function instance.

The original author flagged this on line 8:
```
// Upload directory — in production, replace with S3/R2 presigned URL flow
```

It was never replaced. The local-disk approach worked in `next dev` only.

### Why this wasn't caught earlier

The code path only runs on actual file uploads. Until this session's testing, no one had pushed a file through the KYC submission flow on production. The 500 error was masked by users hitting the page but not actually uploading.

---

## 2. Architectural Decision

### Choice: Vercel Blob storage with an auth-protected proxy endpoint

**Why Vercel Blob over S3/R2:**
- Already on Vercel; zero new vendor / credentials
- Auto-provisioned env var (`BLOB_READ_WRITE_TOKEN`)
- Simple SDK (`@vercel/blob`)
- Cost: ~$0.15/GB stored, ~$0.025/GB egress. For 10,000 customers × 1 MB KYC = ~10 GB ≈ $1.50/mo

**Why an auth proxy (not direct public URLs):**
- KYC documents contain PII (passports, IDs, proof-of-funds bank statements)
- Vercel Blob only supports `access: 'public'` — URLs are random but technically anyone with the URL can fetch
- Per regulatory compliance (KYC/AML), document URLs must be auth-gated
- The proxy endpoint `GET /api/uploads/[id]` verifies the requesting user has permission to view the document, then streams from Blob

### Architecture diagram (text)

```
client (browser)
  │
  │ POST /api/uploads (multipart, csrf-token, session cookie)
  ▼
aeronex-api on Vercel
  │
  │ authorize() → validates session + RBAC
  │ validates file (size, type)
  │ generates unguessable path: tenants/{tenantId}/{uuid}.{ext}
  │ await put(path, buffer, { access: 'public', token })
  │
  ▼ HTTPS
Vercel Blob Storage
  │
  │ stores blob, returns { url, downloadUrl, pathname }
  ▼
aeronex-api
  │
  │ stores pathname + blobUrl in DB (KycSubmission.documents[].url)
  │ returns { url: '/api/uploads/{id}', filename, size, contentType }
  ▼
client receives proxy URL, stores in KYC submission JSON


--- later, when the file is viewed ---

reviewer (InfraOS)
  │
  │ GET /api/uploads/{id}
  ▼
aeronex-api
  │
  │ authorize() → must be INFRAOS_REVIEWER or owner
  │ looks up document URL from DB
  │ fetch(blobUrl) and stream to client
  ▼
reviewer browser receives file
```

---

## 3. Implementation Steps

### Step 3.1 — Provision Vercel Blob Store

1. Open https://vercel.com/athbusiness-projects/aeronex-api/stores
2. Click **Create Database** → **Blob**
3. Name: `aeronex-uploads-prod`
4. Region: choose `sin1` (matches Fix 4 target API region)
5. Click **Create**
6. Vercel auto-creates env var `BLOB_READ_WRITE_TOKEN` and attaches it to the `aeronex-api` project for all environments

### Step 3.2 — Install dependency

```bash
cd aeronex-api
npm install @vercel/blob
# Or: pnpm add @vercel/blob
```

Commit `package.json` + lockfile changes in a separate commit so the rewrite is easier to review.

### Step 3.3 — Rewrite `aeronex-api/src/app/api/uploads/route.ts`

**Required imports change:**
- REMOVE: `import * as fs from "fs"; import * as path from "path";`
- ADD: `import { put } from "@vercel/blob";`

**Required code change:**
- REMOVE: the `UPLOAD_DIR` const (line 9)
- REMOVE: the `fs.existsSync` / `fs.mkdirSync` block (lines 12-14)
- REMOVE: the per-request `tenantDir` mkdir (lines 50-53)
- REPLACE: the `fs.writeFileSync` with `await put(...)`
- CHANGE: the returned URL to point at the proxy endpoint, not the raw blob URL
- STORE: the raw blob pathname in the audit record so the proxy can resolve it later

**Reference implementation** (engineer should adapt to actual code style):

```typescript
import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import * as crypto from "crypto";
import { put } from "@vercel/blob";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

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

  if (file.size > MAX_FILE_SIZE) {
    return json400(`File too large (max ${MAX_FILE_SIZE / 1024 / 1024}MB)`);
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return json400(`File type not allowed. Accepted: ${ALLOWED_TYPES.join(", ")}`);
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const safeExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(ext) ? ext : "bin";
  const fileId = crypto.randomUUID();
  const blobPath = `tenants/${ctx.tenantId}/${fileId}.${safeExt}`;

  // Upload to Vercel Blob
  const buffer = Buffer.from(await file.arrayBuffer());
  const blob = await put(blobPath, buffer, {
    access: "public",                  // only mode supported by @vercel/blob v0.x
    contentType: file.type,
    addRandomSuffix: false,            // we want the deterministic uuid path
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  // Return the auth-proxy URL, NOT the raw blob URL
  // The DB stores `fileId`; the proxy resolves fileId → blobUrl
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
      blobPath,                  // <-- store the path so the proxy can fetch
      blobUrl: blob.url,         // <-- store the raw blob URL for fetching
      contentType: file.type,
      size: file.size,
      depositId,
    },
  });

  return json({ url, filename: file.name, size: file.size, contentType: file.type }, { status: 201 });
}
```

### Step 3.4 — Create the auth-protected proxy endpoint

New file: `aeronex-api/src/app/api/uploads/[id]/route.ts`

```typescript
import { authorize, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  // Auth — same realms that can upload can view
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  // Look up the audit record to find the blob URL
  const auditRow = await prisma.auditEntry.findFirst({
    where: { targetType: "UPLOAD", targetId: params.id },
  });
  if (!auditRow) return new Response("Not found", { status: 404 });

  // Tenant scope check — InfraOS reviewers can see across tenants; others must match
  if (ctx.realm !== "INFRAOS" && auditRow.tenantId !== ctx.tenantId) {
    return new Response("Forbidden", { status: 403 });
  }

  const payload = auditRow.payload as { blobUrl?: string; contentType?: string };
  if (!payload.blobUrl) return new Response("Blob URL missing in audit record", { status: 500 });

  // Fetch from Blob and stream back
  const blobResp = await fetch(payload.blobUrl);
  if (!blobResp.ok) return new Response("Blob fetch failed", { status: 502 });

  return new Response(blobResp.body, {
    status: 200,
    headers: {
      "Content-Type": payload.contentType ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}
```

### Step 3.5 — Confirm Next config doesn't have a body-size limit

In `aeronex-api/next.config.ts` (or `.js`), confirm there is NO `api.bodyParser.sizeLimit` setting smaller than 10 MB. Next 13+ App Router doesn't use bodyParser config, but worth checking.

If there's any export like:
```typescript
export const runtime = 'edge';
```
on the uploads route, remove it. `@vercel/blob` requires the Node runtime, not Edge.

### Step 3.6 — Client-side: no changes needed

`aeronex-client-terminal/src/app/settings/kyc/page.tsx` already does:
```typescript
uploaded.push({ kind: d.kind, filename: d.file.name, url: data.url ?? data.path });
```

The new POST returns `{ url: '/api/uploads/{id}', ... }`. The client stores `url` in the KYC submission and uses it later to view the document. The proxy endpoint serves it. No client change needed.

### Step 3.7 — Update existing places that render upload URLs

Search for places in the codebase that render or fetch upload URLs (likely in InfraOS KYC review UI and deposit-proof viewers). Confirm they treat the `url` as a plain link or `<img src>` — the proxy serves the file inline.

```bash
# From the repo root:
grep -rn "proofUrl\|documents\[" aeronex-infraos/src aeronex-broker-terminal/src aeronex-client-terminal/src
```

Make sure none of them do string manipulation on the URL (e.g. expecting `/uploads/` prefix). The format changed from `/uploads/{tenantId}/{filename}` to `/api/uploads/{fileId}`.

---

## 4. Schema Considerations

### No schema migration required

- `KycSubmission.documents` is already JSONB. Stores an array of `{kind, filename, url}` — the `url` field is just a string, so the new format slots in without migration.
- `Deposit.proofUrl` is already a plain string column.
- The blob URL itself is stored in the `AuditEntry.payload` JSONB. No new column needed.

### Optional improvement (not blocking)

Add a dedicated `UploadedFile` table for cleaner querying and lifecycle management:

```prisma
model UploadedFile {
  id          String   @id @default(cuid())
  tenantId    String
  uploadedBy  String   // userId
  blobPath    String
  blobUrl     String
  filename    String
  contentType String
  size        Int
  category    String?  // "kyc" | "deposit-proof" | "agreement" | ...
  createdAt   DateTime @default(now())
  deletedAt   DateTime?

  tenant Tenant @relation(fields: [tenantId], references: [id])
  user   User   @relation(fields: [uploadedBy], references: [id])

  @@index([tenantId, category, deletedAt])
}
```

Defer this. The audit-record approach works for now; switch to a proper table when there's time.

---

## 5. Test Plan

### Unit / integration

```bash
cd aeronex-api
npm test
```

Add tests:
1. POST with valid file → 201 with proxy URL
2. POST with file > 10 MB → 400
3. POST with .exe → 400 (rejected MIME)
4. POST without auth → 401
5. POST without tenant context → 403
6. GET /api/uploads/{id} with valid auth → 200 + correct content
7. GET /api/uploads/{id} cross-tenant (non-INFRAOS) → 403
8. GET /api/uploads/{nonexistent} → 404

### Manual smoke test (on Vercel preview, before merging)

1. Log in as Phase C-Test
2. Settings → KYC → upload a 100 KB PNG
3. Verify network response: 201, body has `url: "/api/uploads/{uuid}"`
4. Verify a row appears in History card with status PENDING
5. Click the file thumbnail (if rendered) → should load the image via the proxy
6. In InfraOS, log in as platform admin
7. Tenants → BRK-1001 → Compliance → KYC Submissions
8. Open the PENDING submission → confirm the document loads
9. Try opening the same URL while logged out → 401
10. Approve the submission → trader's `kycTier` flips to APPROVED

### Vercel logs check

After deploy, hit `/api/uploads` once and confirm:
- No EROFS errors
- No `BLOB_READ_WRITE_TOKEN missing` errors
- Response 201

---

## 6. Migration of Existing Uploads

### State as of 2026-06-04

- Run the SQL below to count any pre-existing uploads on Vercel filesystem.
- Expected count: **0** — because the old code never successfully wrote anything to disk on Vercel; every prior production upload returned 500. The Phase C-Test KYC submission attempts visible in earlier screenshots all failed before file write.

```sql
-- Confirm no existing KYC documents have local-disk URLs
SELECT id, "clientId", documents
FROM "KycSubmission"
WHERE documents::text LIKE '%/uploads/%';
-- Expected: 0 rows
```

If the count is > 0, those uploads are lost (they were never persisted to disk in any reachable location). Notify the affected tenant. Trader must re-upload.

### Local-dev migration

For any developer who has files in their local `aeronex-api/uploads/` folder during `next dev`:

```bash
# Run from aeronex-api/, requires BLOB_READ_WRITE_TOKEN exported
npx tsx scripts/migrate-local-uploads-to-blob.ts
```

Create the script as part of this PR. It walks the local `uploads/` dir, `put()`s each file to Blob, and updates the corresponding `KycSubmission.documents` URL. Detailed implementation left to the engineer; trivial since there are likely 0 files in any prod path.

---

## 7. Rollback

If the new code misbehaves in prod:

1. Revert the merge commit:
   ```bash
   git revert <merge-sha>
   git push origin main
   ```
2. Vercel auto-redeploys to the previous version within ~60 s
3. The previous version still has the EROFS bug, but uploads were already broken so no net regression
4. The Vercel Blob Store can remain — orphan blobs cost <$1/mo; clean them up later via `npx vercel blob delete <pathname>` or programmatically

There is **no data-loss risk** from rollback. Every previously successful upload (none on Vercel prod, possibly some on local dev) lives in Blob storage and is durable. The audit records persist in Postgres regardless.

---

## 8. Cost Estimate

- **Storage**: $0.15 / GB / month. 10 GB (10K customers × 1 MB) = **$1.50/mo**
- **Egress**: $0.025 / GB. KYC review traffic = low. Estimate < **$1/mo**
- **Total**: < **$5/month** at modest scale. Scales to ~$50/month at 100K customers.

Vercel includes 1 GB Blob storage in the Pro plan baseline, so the first $0.15/mo is free.

---

## 9. Security Notes

- **Why proxy not raw URL**: Vercel Blob URLs are public (anyone with the URL can fetch). PII like KYC documents must require active authn/authz. Proxy enforces this.
- **PII at rest**: Vercel Blob does encryption at rest by default. No additional encryption required.
- **Audit logging**: Every upload AND every download via proxy can be audited (suggest adding `audit()` calls in the GET proxy too).
- **CSRF**: Already enforced by middleware. The POST request needs `x-csrf-token`. Our recent Fix 1 made KYC client send this correctly.
- **Rate limiting**: Uploads should be rate-limited per user (e.g. 5/min) to prevent abuse. Use the existing `@upstash/ratelimit` setup in the codebase.

---

## 10. Acceptance Criteria

- [ ] `BLOB_READ_WRITE_TOKEN` exists in Vercel env vars for `aeronex-api` Production
- [ ] `@vercel/blob` installed in `aeronex-api/package.json`
- [ ] `aeronex-api/src/app/api/uploads/route.ts` has zero `fs.*` calls
- [ ] `aeronex-api/src/app/api/uploads/[id]/route.ts` exists with auth + proxy
- [ ] `npm test` passes in `aeronex-api`
- [ ] On Vercel preview: KYC upload of 100 KB PNG returns 201, proxy URL serves it back, no console errors
- [ ] On Vercel production after merge: same smoke test passes
- [ ] Vercel logs show zero EROFS errors over a 1-hour window after deploy
- [ ] InfraOS reviewer can view a submitted KYC document and approve it
- [ ] Phase C-Test client unblocked: can upload KYC → InfraOS approves → `kycTier = APPROVED` → trade succeeds

---

## 11. Estimated Effort

- Engineer time (familiar with the codebase): **2-3 hours** including tests
- New engineer onboarding: 4-6 hours
- Code review: 30 min
- Deploy + smoke test: 15 min

**Total elapsed time to production-ready: half a day.**

---

## 12. Open Questions

1. **Do we want EXIF / metadata stripping?** KYC images can leak GPS coordinates. Recommend adding `sharp` for PNG/JPG re-encoding without EXIF. Defer to follow-up PR.
2. **Virus scanning?** Free tier Vercel doesn't include this. Options: ClamAV running on a separate worker, or paid services like VirusTotal API. Defer unless compliance requires it.
3. **Retention policy?** GDPR requires data deletion on request. Add a `deleteUploadedFile(fileId)` admin endpoint that calls `del(blobPath, { token })` from `@vercel/blob`. Defer to follow-up PR.

---

## 13. Files in this PR (what to expect when reviewing)

- `aeronex-api/package.json` (+1 dep)
- `aeronex-api/package-lock.json` or `pnpm-lock.yaml` (regenerated)
- `aeronex-api/src/app/api/uploads/route.ts` (rewritten, ~70 lines)
- `aeronex-api/src/app/api/uploads/[id]/route.ts` (NEW, ~50 lines)
- `aeronex-api/src/app/api/uploads/__tests__/route.test.ts` (NEW, ~150 lines)
- `aeronex-api/scripts/migrate-local-uploads-to-blob.ts` (NEW, optional, ~80 lines)
- Vercel env var addition: `BLOB_READ_WRITE_TOKEN` (no commit; Vercel adds it)

That's the full scope. Nothing else touched.
