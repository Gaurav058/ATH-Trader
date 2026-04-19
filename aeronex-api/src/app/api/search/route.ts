import { authorize, isCtx, json } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/search?q=&kinds=clients,accounts,trades,symbols,notices,tickets&limit=
 *
 * Platform-wide quick-search used by the ⌘K command palette in every portal.
 * Each realm gets a safely-scoped slice of the global index:
 *   INFRAOS  → unrestricted
 *   BROKER   → own tenant only
 *   CLIENT   → own account rows + own tickets + public-ish symbols/notices
 *
 * Response shape: { query, results: SearchHit[] }.
 */

export const dynamic = "force-dynamic";

type Kind = "tenant" | "client" | "account" | "trade" | "symbol" | "notice" | "ticket";
type Hit = {
  kind: Kind;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  badge?: string;
};

/** Return realm-specific hrefs so each portal navigates correctly. */
function hrefFor(realm: string, kind: Kind, id: string, extra?: Record<string, string>): string {
  if (realm === "INFRAOS") {
    switch (kind) {
      case "tenant":  return `/tenants/${id}`;
      case "client":  return `/tenants/${extra?.tenantId ?? id}`;
      case "account": return `/tenants/${extra?.tenantId ?? id}`;
      case "trade":   return `/tenants/${extra?.tenantId ?? id}`;
      case "symbol":  return `/trading/symbols`;
      case "notice":  return `/operations/notifications`;
      case "ticket":  return `/tenants/support`;
    }
  }
  if (realm === "BROKER") {
    switch (kind) {
      case "client":  return `/clients/${id}`;
      case "account": return `/accounts/${id}`;
      case "trade":   return `/trades/${id}`;
      case "symbol":  return `/market?symbol=${encodeURIComponent(id)}`;
      case "notice":  return `/notices`;
      case "ticket":  return `/support/tickets/${id}`;
      default:        return `/`;
    }
  }
  // CLIENT
  switch (kind) {
    case "account": return `/accounts/${id}`;
    case "trade":   return `/trades/${id}`;
    case "symbol":  return `/market?symbol=${encodeURIComponent(id)}`;
    case "notice":  return `/notices`;
    case "ticket":  return `/support/${id}`;
    default:        return `/`;
  }
}

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS", "BROKER", "CLIENT"], requireTenant: false });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(20, Math.max(1, Number(url.searchParams.get("limit") ?? 8)));
  const kindsRaw = url.searchParams.get("kinds");
  const wantKinds: Set<Kind> = kindsRaw
    ? new Set(kindsRaw.split(",").filter(Boolean) as Kind[])
    : new Set(["tenant", "client", "account", "trade", "symbol", "notice", "ticket"]);

  if (q.length < 2) return json({ query: q, results: [] });

  const lc = q.toLowerCase();
  const tenantFilter = ctx.realm === "BROKER" && ctx.tenantId ? { tenantId: ctx.tenantId } : {};
  const results: Hit[] = [];

  // Resolve CLIENT realm's own client record once for scoping.
  let myClientId: string | null = null;
  let myEmail: string | null = null;
  if (ctx.realm === "CLIENT") {
    const u = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
    if (u) {
      myEmail = u.email;
      const c = await prisma.client.findFirst({ where: { email: { equals: u.email, mode: "insensitive" } }, select: { id: true } });
      myClientId = c?.id ?? null;
    }
  }

  // Tenant search — primary entity for InfraOS
  if (wantKinds.has("tenant") && ctx.realm === "INFRAOS") {
    const rows = await prisma.tenant.findMany({
      where: {
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { legalEntity: { contains: q, mode: "insensitive" } },
          { primaryDomain: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { name: "asc" },
    });
    for (const t of rows) {
      results.push({
        kind: "tenant", id: t.id, title: t.name,
        subtitle: `${t.id} · ${t.region} · ${t.lifecycle}`,
        href: hrefFor(ctx.realm, "tenant", t.id),
        badge: t.lifecycle,
      });
    }
  }

  if (wantKinds.has("symbol")) {
    const rows = await prisma.symbolMaster.findMany({
      where: {
        OR: [
          { code: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { code: "asc" },
    });
    for (const s of rows) {
      results.push({
        kind: "symbol", id: s.code, title: s.code, subtitle: s.description,
        href: hrefFor(ctx.realm, "symbol", s.code), badge: s.group,
      });
    }
  }

  if (wantKinds.has("client") && ctx.realm !== "CLIENT") {
    const rows = await prisma.client.findMany({
      where: {
        ...tenantFilter,
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { code: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    for (const c of rows) {
      results.push({
        kind: "client", id: c.id, title: c.name, subtitle: `${c.code} · ${c.email}`,
        href: hrefFor(ctx.realm, "client", c.id, { tenantId: c.tenantId }),
        badge: c.kycTier,
      });
    }
  }

  if (wantKinds.has("account")) {
    const rows = await prisma.account.findMany({
      where: {
        ...tenantFilter,
        ...(ctx.realm === "CLIENT" && myClientId ? { clientId: myClientId } : {}),
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { client: { name: { contains: q, mode: "insensitive" } } },
          { client: { email: { contains: q, mode: "insensitive" } } },
        ],
      },
      include: { client: { select: { name: true } } },
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    for (const a of rows) {
      results.push({
        kind: "account", id: a.id, title: a.id,
        subtitle: `${a.client?.name ?? "—"} · ${a.type} · ${a.currency}`,
        href: hrefFor(ctx.realm, "account", a.id, { tenantId: a.tenantId }),
        badge: a.status,
      });
    }
  }

  if (wantKinds.has("trade")) {
    const rows = await prisma.trade.findMany({
      where: {
        ...tenantFilter,
        ...(ctx.realm === "CLIENT" && myEmail
          ? { account: { client: { email: { equals: myEmail, mode: "insensitive" } } } }
          : {}),
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { symbol: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { openedAt: "desc" },
    });
    for (const t of rows) {
      results.push({
        kind: "trade", id: t.id, title: `${t.symbol} ${t.side}`,
        subtitle: `vol ${Number(t.volume)} · @ ${Number(t.openPrice)} · ${t.status}`,
        href: hrefFor(ctx.realm, "trade", t.id, { tenantId: t.tenantId }),
        badge: t.status,
      });
    }
  }

  if (wantKinds.has("notice")) {
    const rows = await prisma.notice.findMany({
      where: {
        ...(ctx.realm === "INFRAOS" ? {} : ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { body: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { publishedAt: "desc" },
    });
    for (const n of rows) {
      results.push({
        kind: "notice", id: n.id, title: n.title,
        subtitle: n.body.slice(0, 80),
        href: hrefFor(ctx.realm, "notice", n.id), badge: n.severity,
      });
    }
  }

  if (wantKinds.has("ticket") && ctx.realm !== "CLIENT") {
    const rows = await prisma.supportTicket.findMany({
      where: {
        ...tenantFilter,
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { module: { contains: q, mode: "insensitive" } },
        ],
      },
      take: limit,
      orderBy: { createdAt: "desc" },
    });
    for (const t of rows) {
      results.push({
        kind: "ticket", id: t.id, title: `${t.category} · ${t.module}`,
        subtitle: `${t.priority} · ${t.status}`,
        href: hrefFor(ctx.realm, "ticket", t.id), badge: t.status,
      });
    }
  }

  // Interleave so each kind contributes something to the top of the list.
  const byKind: Record<string, Hit[]> = {};
  for (const h of results) (byKind[h.kind] ??= []).push(h);
  const order: Kind[] = ["tenant", "client", "account", "trade", "symbol", "ticket", "notice"];
  const interleaved: Hit[] = [];
  let i = 0;
  while (interleaved.length < results.length) {
    let added = false;
    for (const k of order) {
      const arr = byKind[k];
      if (arr && arr[i]) { interleaved.push(arr[i]); added = true; }
    }
    if (!added) break;
    i += 1;
  }

  return json({ query: q, results: interleaved });
}
