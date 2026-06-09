import type { Realm, Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export type AuthCtx = {
  userId: string;
  email: string;
  realm: Realm;
  role: Role;
  tenantId: string | null;
};

export type Guard = {
  realms?: Realm[];
  roles?: Role[];
  /**
   * If true, the route must be scoped to a specific tenant. The tenant
   * is derived from the JWT for BROKER/CLIENT realms; for INFRAOS staff
   * it is read from the `X-Tenant-Id` header or `?tenantId=` query.
   */
  requireTenant?: boolean;
};

/* ── Demo-mode synthetic sessions (no cookie / DB needed) ──────── */
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
const DEMO_CONTEXTS: Record<string, AuthCtx> = {
  INFRAOS: { userId: "demo-infraos", email: "admin@aeronex.dev", realm: "INFRAOS" as Realm, role: "PROVIDER_ADMIN" as Role, tenantId: "BRK-1001" },
  BROKER:  { userId: "demo-broker",  email: "broker@halcyon.com", realm: "BROKER"  as Realm, role: "BROKER_ADMIN"    as Role, tenantId: "BRK-1001" },
  CLIENT:  { userId: "demo-client",  email: "trader@example.com", realm: "CLIENT"  as Realm, role: "TRADER"          as Role, tenantId: "BRK-1001" },
};

function demoCtxFor(guard: Guard, req: Request): AuthCtx | null {
  if (!DEMO_MODE) return null;
  // Prefer realm hinted by X-Demo-Realm header, then pick first allowed realm
  const hint = req.headers.get("x-demo-realm")?.toUpperCase();
  if (hint && DEMO_CONTEXTS[hint]) {
    // If the hint exists but the guard's realms don't include it, DENY —
    // this prevents CLIENT-portal requests from escalating to INFRAOS context.
    if (guard.realms && !guard.realms.includes(hint as Realm)) return null;
    return DEMO_CONTEXTS[hint];
  }
  // No hint: pick first allowed realm (preference order: CLIENT > BROKER > INFRAOS)
  const preference: Realm[] = ["CLIENT" as Realm, "BROKER" as Realm, "INFRAOS" as Realm];
  for (const r of preference) {
    if ((!guard.realms || guard.realms.includes(r)) && DEMO_CONTEXTS[r]) return DEMO_CONTEXTS[r];
  }
  return null;
}

/**
 * Mobile Bearer auth: if Authorization: Bearer <sessionToken> is present and
 * resolves to a Session row in the DB that is not expired, build an AuthCtx
 * from the linked user. Returns null if no Bearer token / invalid / expired.
 *
 * The mobile app (aeronex-mobile-v2) uses this path; web uses NextAuth cookies
 * via auth() below. Both paths converge on the same AuthCtx shape so every
 * existing route handler works untouched.
 */
async function authorizeBearer(req: Request): Promise<AuthCtx | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { sessionToken: token },
    include: { user: true },
  });
  if (!session || session.expires < new Date() || !session.user) return null;
  return {
    userId: session.user.id,
    email: session.user.email,
    realm: session.user.realm,
    role: session.user.role,
    tenantId: session.user.tenantId,
  };
}

export async function authorize(req: Request, guard: Guard = {}): Promise<AuthCtx | NextResponse> {
  // 1. Try Bearer token (mobile clients). This is checked FIRST so mobile
  //    requests don't accidentally pick up a stray web session cookie.
  const bearer = await authorizeBearer(req);
  if (bearer) {
    if (guard.realms && !guard.realms.includes(bearer.realm)) return json403("Realm not permitted");
    if (guard.roles && !guard.roles.includes(bearer.role)) return json403("Role not permitted");
    if (guard.requireTenant && !bearer.tenantId) return json400("Tenant scope required");
    return bearer;
  }

  // 2. Fall back to NextAuth cookie-based session (web).
  const session = await auth();
  if (!session?.user) {
    // In demo mode, return a synthetic context so UI actions work without a real session.
    const demo = demoCtxFor(guard, req);
    if (demo) return demo;
    return json401("Not authenticated");
  }

  const u = session.user;
  if (guard.realms && !guard.realms.includes(u.realm)) return json403("Realm not permitted");
  if (guard.roles && !guard.roles.includes(u.role)) return json403("Role not permitted");

  let tenantId = u.tenantId;
  if (u.realm === "INFRAOS") {
    const url = new URL(req.url);
    tenantId =
      (req.headers.get("x-tenant-id") ?? url.searchParams.get("tenantId")) || tenantId;
  }
  if (guard.requireTenant && !tenantId) return json400("Tenant scope required");

  return { userId: u.id, email: u.email ?? "", realm: u.realm, role: u.role, tenantId };
}

// InfraOS convenience
export const INFRAOS_WRITE: Role[] = ["PROVIDER_ADMIN"];
export const INFRAOS_READ: Role[] = ["PROVIDER_ADMIN", "SUPPORT", "SECURITY", "BILLING", "READ_ONLY"];

// Broker convenience
export const BROKER_ADMIN: Role[] = ["BROKER_ADMIN"];
export const BROKER_READ:  Role[] = ["BROKER_ADMIN", "BROKER_MANAGER", "BROKER_SUPPORT", "BROKER_RISK"];

export const CLIENT_TRADER: Role[] = ["TRADER"];

// ─── tiny json helpers ───────────────────────────────────────
export const json    = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);
export const json400 = (msg: string) => NextResponse.json({ error: msg }, { status: 400 });
export const json401 = (msg: string) => NextResponse.json({ error: msg }, { status: 401 });
export const json403 = (msg: string) => NextResponse.json({ error: msg }, { status: 403 });
export const json404 = (msg: string) => NextResponse.json({ error: msg }, { status: 404 });
export const json409 = (msg: string) => NextResponse.json({ error: msg }, { status: 409 });

export function isCtx(x: AuthCtx | NextResponse): x is AuthCtx {
  return (x as AuthCtx).userId !== undefined;
}
