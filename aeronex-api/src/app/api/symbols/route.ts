import { authorize, json, json400, INFRAOS_WRITE, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { getCanonicalQuotes, getCanonicalSymbolResolutions, ProviderNotAllowedInProdError } from "@/lib/market-data/service";
import { marketDataDegradedResponse } from "@/lib/market-data/response";
import { z } from "zod";

async function getCanonicalSymbolUniverse(tenantId: string | null) {
  // Preferred: ask the live adapter what it can currently quote.
  let envelope: { quotes: Array<{ symbol: string }> } = { quotes: [] };
  try {
    const env = await getCanonicalQuotes({ symbols: null, tenantId });
    envelope = { quotes: env.quotes };
  } catch {
    /* fall through to SymbolMaster catalog */
  }
  const canonicalCodes = Array.from(new Set(envelope.quotes.map((quote) => quote.symbol.toUpperCase())));

  if (canonicalCodes.length > 0) {
    const symbolRows = await prisma.symbolMaster.findMany({
      where: { code: { in: canonicalCodes } },
      orderBy: { code: "asc" },
    });
    const byCode = new Map(symbolRows.map((row) => [row.code.toUpperCase(), row]));
    return canonicalCodes
      .map((code) => byCode.get(code))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }

  // Fallback: adapter returned no symbols (Twelve Data daily credit budget
  // exhausted on every key in the pool, or provider misconfigured). The
  // Market Watch / symbol picker should still show the catalog so traders
  // can pick a symbol — combined with synth-fallback quotes downstream, the
  // entire trading flow remains usable.
  //
  // Restrict to ACTIVE rows so disabled / archived symbols stay hidden.
  return prisma.symbolMaster.findMany({
    where: { status: "ACTIVE" },
    orderBy: { code: "asc" },
  });
}

export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;
  const url = new URL(req.url);
  const providerLookup = ["1", "true", "yes"].includes((url.searchParams.get("providerLookup") ?? "").toLowerCase());
  try {
    if (providerLookup) {
      const query = url.searchParams.get("query")?.trim() || undefined;
      const symbols = url.searchParams.get("symbols")
        ?.split(",")
        .map((symbol) => symbol.trim().toUpperCase())
        .filter(Boolean);
      if (!query && !symbols?.length) {
        return json400("query or symbols is required when providerLookup=1");
      }

      const envelope = await getCanonicalSymbolResolutions({ query, symbols, tenantId: ctx.tenantId });
      return json({ provider: envelope.provider, health: envelope.health, matches: envelope.matches });
    }
    // Keep InfraOS on full SymbolMaster; return feed-canonical symbol universe for trading realms.
    if (ctx.realm === "CLIENT" || ctx.realm === "BROKER") {
      const symbols = await getCanonicalSymbolUniverse(ctx.tenantId);
      return json(symbols);
    }

    const symbols = await prisma.symbolMaster.findMany({ orderBy: { code: "asc" } });
    return json(symbols);
  } catch (error) {
    if (error instanceof ProviderNotAllowedInProdError) return marketDataDegradedResponse(error);
    // v1.1.0 live-only: any other adapter failure (credential decrypt error,
    // upstream HTTP failure, etc.) is downgraded to a 503 so the symbol picker
    // renders an empty "no live feed" list instead of crashing the page.
    if (providerLookup || ctx.realm === "CLIENT" || ctx.realm === "BROKER") {
      return marketDataDegradedResponse(error, error instanceof Error ? error.message : "market data unavailable");
    }
    throw error;
  }
}

const NewSymbol = z.object({
  code: z.string().min(1).max(10),
  description: z.string().min(1),
  group: z.enum(["FX", "METALS", "INDICES", "CRYPTO", "COMMODITIES", "EQUITY"]),
  pipSize: z.number(),
  contractSize: z.number().int(),
  digits: z.number().int(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewSymbol.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.symbolMaster.findUnique({ where: { code: parsed.data.code } });
  if (existing) return json400(`Symbol ${parsed.data.code} already exists`);

  const symbol = await prisma.symbolMaster.create({
    data: { ...parsed.data, status: "ACTIVE", tenantsMapped: 0, health: "HEALTHY" },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Symbol created: ${symbol.code}`,
    targetType: "SYMBOL", targetId: symbol.code,
    severity: "INFO",
  });

  return json(symbol, { status: 201 });
}

// ── PATCH /api/symbols — update symbol risk parameters ──────────
const PatchSymbol = z.object({
  code: z.string().min(1).max(10),
  contractSize: z.number().int().optional(),
  pipSize: z.number().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchSymbol.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { code, ...updates } = parsed.data;
  const existing = await prisma.symbolMaster.findUnique({ where: { code } });
  if (!existing) return json400(`Symbol ${code} not found`);

  // Only include fields that were actually provided
  const data: Record<string, unknown> = {};
  if (updates.contractSize !== undefined) data.contractSize = updates.contractSize;
  if (updates.pipSize !== undefined) data.pipSize = updates.pipSize;
  if (updates.status !== undefined) data.status = updates.status;

  const updated = await prisma.symbolMaster.update({ where: { code }, data });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Symbol updated: ${code}`,
    targetType: "SYMBOL", targetId: code,
    severity: "INFO",
    payload: updates,
  });

  return json(updated);
}
