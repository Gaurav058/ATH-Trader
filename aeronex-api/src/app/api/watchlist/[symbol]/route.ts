import { authorize, json, json404, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ symbol: string }> };

/**
 * DELETE /api/watchlist/[symbol]
 * Remove a symbol from the current user's default watchlist.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();

  const wl = await prisma.watchlist.findFirst({
    where: { tenantId: ctx.tenantId!, ownerUserId: ctx.userId },
  });
  if (!wl) return json404("Watchlist not found");

  await prisma.watchlistSymbol.deleteMany({
    where: { watchlistId: wl.id, symbol },
  });

  const fresh = await prisma.watchlist.findUnique({
    where: { id: wl.id },
    include: { symbols: { orderBy: { addedAt: "asc" } } },
  });
  return json({
    id:      fresh!.id,
    name:    fresh!.name,
    symbols: fresh!.symbols.map((s) => s.symbol),
  });
}
