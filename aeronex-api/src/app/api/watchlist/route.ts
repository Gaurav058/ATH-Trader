import { authorize, json, json400, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

/**
 * GET /api/watchlist
 * Returns the current user's watchlist (auto-creates a "Default" list on first call).
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  let wl = await prisma.watchlist.findFirst({
    where: { tenantId: ctx.tenantId!, ownerUserId: ctx.userId },
    include: { symbols: { orderBy: { addedAt: "asc" } } },
  });
  if (!wl) {
    wl = await prisma.watchlist.create({
      data: { tenantId: ctx.tenantId!, ownerUserId: ctx.userId, name: "Default" },
      include: { symbols: { orderBy: { addedAt: "asc" } } },
    });
  }
  return json({
    id:       wl.id,
    name:     wl.name,
    symbols:  wl.symbols.map((s) => s.symbol),
  });
}

const AddSymbol = z.object({
  symbol: z.string().min(3).max(20).transform((s) => s.toUpperCase()),
});

/**
 * POST /api/watchlist
 * Add a symbol to the current user's default watchlist.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = AddSymbol.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { symbol } = parsed.data;

  let wl = await prisma.watchlist.findFirst({
    where: { tenantId: ctx.tenantId!, ownerUserId: ctx.userId },
  });
  if (!wl) {
    wl = await prisma.watchlist.create({
      data: { tenantId: ctx.tenantId!, ownerUserId: ctx.userId, name: "Default" },
    });
  }
  await prisma.watchlistSymbol.upsert({
    where: { watchlistId_symbol: { watchlistId: wl.id, symbol } },
    update: {},
    create: { watchlistId: wl.id, symbol },
  });

  const fresh = await prisma.watchlist.findUnique({
    where: { id: wl.id },
    include: { symbols: { orderBy: { addedAt: "asc" } } },
  });
  return json({
    id:      fresh!.id,
    name:    fresh!.name,
    symbols: fresh!.symbols.map((s) => s.symbol),
  }, { status: 201 });
}
