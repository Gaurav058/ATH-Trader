/**
 * GET /api/email-drafts
 *   Query params:
 *     status: PENDING | SENT | ARCHIVED   (default PENDING)
 *     kind:   any EmailDraftKind          (optional filter)
 *     tenantId: scope to a single tenant  (optional filter)
 *
 * Returns the list of drafts ordered newest-first. We deliberately do not
 * expose draft mutation (subject/body edits) — operators copy the body
 * into their own mail client. The only mutation is status flip via
 * /api/email-drafts/:id (PATCH).
 */
import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status") ?? "PENDING";
  const kindParam = url.searchParams.get("kind");
  const tenantParam = url.searchParams.get("tenantId");
  const validStatus = ["PENDING", "SENT", "ARCHIVED"] as const;
  const status = validStatus.includes(statusParam as never)
    ? (statusParam as (typeof validStatus)[number])
    : "PENDING";

  const drafts = await prisma.emailDraft.findMany({
    where: {
      status,
      ...(kindParam ? { kind: kindParam as never } : {}),
      ...(tenantParam ? { tenantId: tenantParam } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return json(drafts);
}
