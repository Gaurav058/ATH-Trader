import type { Realm, Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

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

/* ── Demo mode REMOVED for production safety (was F-001 blocker) ─────
 * DEMO_MODE previously allowed unauthenticated access with synthetic
 * INFRAOS/BROKER/CLIENT contexts. This bypassed ALL auth checks and
 * was exposed to the client bundle via the NEXT_PUBLIC_ prefix.
 *
 * If demo mode is needed for local development, use proper seed users
 * and real authentication instead.
 * ──────────────────────────────────────────────────────────────────── */

export async function authorize(req: Request, guard: Guard = {}): Promise<AuthCtx | NextResponse> {
  const session = await auth();
  if (!session?.user) {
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

export function isCtx(x: AuthCtx | NextResponse): x is AuthCtx {
  return (x as AuthCtx).userId !== undefined;
}
