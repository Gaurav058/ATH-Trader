import { authorize, json, json404, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/lps/:id/connection-tests — recent probe history.
 *
 * Returns the most recent N rows from LpConnectionTestRun for the given LP,
 * ordered newest-first. Powers the InfraOS "Connection Test History" panel on
 * the LP detail page.
 *
 * Query params:
 *   - limit (1-100, default 20)
 */

type ConnectionTestHistoryRow = {
  id: string;
  lpId: string;
  testedAt: Date;
  status: string;
  ok: boolean;
  detail: string;
  providerKey: string | null;
  protocolDetail: unknown;
  actorUserId: string | null;
  actorLabel: string | null;
};

// Same localized delegate shim used by the probe writer — see
// connection-test.ts for the rationale (compiles before `prisma generate`).
type PrismaWithLpCT = typeof prisma & {
  lpConnectionTestRun: {
    findMany: (args: {
      where: { lpId: string };
      orderBy: { testedAt: "desc" | "asc" };
      take: number;
    }) => Promise<ConnectionTestHistoryRow[]>;
  };
};

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const { id } = await ctxParams.params;

  // Verify the LP exists so we can return 404 (vs an empty list) for a typo.
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!lp) return json404("Liquidity provider not found");

  const url = new URL(req.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, Math.trunc(limitRaw))) : 20;

  const rows = await (prisma as PrismaWithLpCT).lpConnectionTestRun.findMany({
    where: { lpId: id },
    orderBy: { testedAt: "desc" },
    take: limit,
  });

  return json(
    rows.map((r) => ({
      id: r.id,
      lpId: r.lpId,
      testedAt: r.testedAt.toISOString(),
      status: r.status,
      ok: r.ok,
      detail: r.detail,
      providerKey: r.providerKey,
      protocolDetail: r.protocolDetail ?? null,
      actorUserId: r.actorUserId,
      actorLabel: r.actorLabel,
    })),
  );
}
