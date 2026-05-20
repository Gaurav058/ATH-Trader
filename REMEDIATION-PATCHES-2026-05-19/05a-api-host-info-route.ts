// Patch 05a — BRKR-P0-04 supporting endpoint
// Place at: aeronex-api/src/app/api/host-info/route.ts
//
// Returns the tenant + path slug for a given Host. Used by the broker
// terminal's edge middleware to enforce the path-slug gate. This endpoint
// is intentionally unauthenticated — it only reveals data that is already
// derivable by visiting the host. It does NOT reveal tenant identity beyond
// what's needed for routing.
import { NextResponse } from "next/server";
import { resolveTenantFromHost } from "@/lib/tenant-host-resolve";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const host = url.searchParams.get("host") ?? req.headers.get("x-tenant-host") ?? null;
  const res = await resolveTenantFromHost(host);

  // Short cache so middleware doesn't hammer the DB. 30s is enough to ride
  // out a few thousand requests and still pick up tenant-portal-path changes
  // within a useful window.
  const headers = { "Cache-Control": "public, max-age=30, s-maxage=30" };

  if (!res.ok) {
    return NextResponse.json(
      { resolved: false, reason: res.reason },
      { status: 200, headers },
    );
  }
  return NextResponse.json(
    {
      resolved: true,
      portalKind: res.portalKind,
      pathSlug: res.pathSlug, // may be null if not configured yet
    },
    { status: 200, headers },
  );
}
