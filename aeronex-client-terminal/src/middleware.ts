import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { shouldRedirectToAgreement, isAlwaysAllowedPath, isProtectedPath } from "@/lib/agreement-gate";

/**
 * Frontend Middleware — CSRF Cookie Distribution + Trader-Agreement Gate.
 *
 * 1. CSRF cookie distribution (legacy).
 * 2. Trader-agreement gate: when the user's accepted version is below the
 *    tenant's current version, transparently redirect protected pages to
 *    /agreement/re-accept. Uses an optimistic `agreement-ok` cookie to avoid
 *    re-querying the API on every request.
 */

const CSRF_COOKIE = "csrf-token";
const AGREEMENT_OK_COOKIE = "agreement-ok";
const AGREEMENT_API_BASE = process.env.AGREEMENT_API_BASE || "http://localhost:4103";

// In-memory cache so we don't hit /api/host-info on every request.
// Key: bare hostname. Value: { portalKind, resolved, fetchedAt }.
// 30-second TTL matches the Cache-Control header on the host-info endpoint.
const HOST_CACHE = new Map<string, { portalKind: string | null; resolved: boolean; fetchedAt: number }>();
const HOST_CACHE_TTL_MS = 30_000;

async function fetchHostInfo(req: NextRequest, bareHost: string): Promise<{ portalKind: string | null; resolved: boolean }> {
  const cached = HOST_CACHE.get(bareHost);
  if (cached && Date.now() - cached.fetchedAt < HOST_CACHE_TTL_MS) {
    return { portalKind: cached.portalKind, resolved: cached.resolved };
  }
  try {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? new URL(req.url).origin;
    // AbortSignal.timeout() is a Web global available in Node 22 / Edge runtime;
    // no import needed. 1500ms keeps middleware non-blocking on API hiccups.
    const r = await fetch(`${base}/api/host-info?host=${encodeURIComponent(bareHost)}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) {
      // Cache as unresolved for the TTL so we don't hammer the API while it's down.
      HOST_CACHE.set(bareHost, { portalKind: null, resolved: false, fetchedAt: Date.now() });
      return { portalKind: null, resolved: false };
    }
    const data = (await r.json()) as { resolved: boolean; portalKind?: string | null };
    const entry = { portalKind: data.portalKind ?? null, resolved: !!data.resolved, fetchedAt: Date.now() };
    HOST_CACHE.set(bareHost, entry);
    return { portalKind: entry.portalKind, resolved: entry.resolved };
  } catch {
    HOST_CACHE.set(bareHost, { portalKind: null, resolved: false, fetchedAt: Date.now() });
    return { portalKind: null, resolved: false };
  }
}

// Paths that bypass the host-info defence (internals + API health endpoints).
const HOST_BYPASS_PREFIXES = [
  "/_next",
  "/api",
  "/favicon.ico",
];

function shouldBypassHostCheck(pathname: string): boolean {
  return HOST_BYPASS_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function middleware(req: NextRequest) {
  // Hoisted so we can use bareHost / isLocal for the host-info gate below.
  const host = req.headers.get("host");
  const bareHost = (host ?? "").split(":")[0].toLowerCase().trim();
  const isLocal = !bareHost || bareHost === "localhost" || bareHost === "127.0.0.1" || bareHost.endsWith(".localhost");

  // R3: forward Host header as x-tenant-host so /api/me on the backend
  // can resolve which tenant (broker) this request belongs to. Same
  // pattern as the broker terminal middleware.
  const response = NextResponse.next({
    request: {
      headers: (() => {
        const h = new Headers(req.headers);
        if (host) h.set("x-tenant-host", host);
        return h;
      })(),
    },
  });

  if (!req.cookies.get(CSRF_COOKIE)?.value) {
    const token = crypto.randomUUID() + "-" + crypto.randomUUID();
    response.cookies.set(CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
  }

  // Host resolution defence — for production hosts on non-bypass paths,
  // validate that the incoming host actually maps to a CLIENT-kind tenant.
  // Bypassed for localhost (dev) and internal/API routes (already auth-scoped
  // at the API layer). NOTE: no slug enforcement — client URLs are flat by
  // design (asymmetric with broker).
  if (!isLocal && !shouldBypassHostCheck(req.nextUrl.pathname)) {
    const { resolved, portalKind } = await fetchHostInfo(req, bareHost);
    // Fail-OPEN on resolution failure (API cold start, transient 5xx,
    // network hiccup). The old fail-CLOSED behaviour 404'd every page on
    // the whole frontend during ANY API outage — a 30s host-info cache
    // miss became a 30s site-wide blackout. The API layer still gates
    // auth + tenant scope on actual data requests, so a brief render of
    // the public login page during an outage is acceptable.
    //
    // We only 404 when the host IS resolved AND it's the wrong portal
    // kind (e.g. someone points a broker subdomain at app.rahmahbox.com).
    if (resolved && portalKind !== "CLIENT_PORTAL") {
      return new NextResponse("Not Found", { status: 404 });
    }
  }

  // Agreement gate — only consult API for protected, non-allow-listed paths
  // and only when the optimistic cookie is missing.
  const path = req.nextUrl.pathname;
  const okCookie = req.cookies.get(AGREEMENT_OK_COOKIE)?.value;
  if (!isAlwaysAllowedPath(path) && isProtectedPath(path) && okCookie !== "1") {
    try {
      const apiResp = await fetch(`${AGREEMENT_API_BASE}/api/agreement`, {
        headers: { cookie: req.headers.get("cookie") ?? "" },
        cache: "no-store",
      });
      if (apiResp.ok) {
        const json = (await apiResp.json()) as { mustReAccept?: boolean };
        const mustReAccept = json.mustReAccept === true;
        if (shouldRedirectToAgreement({ path, mustReAccept, agreementOkCookie: okCookie })) {
          const url = req.nextUrl.clone();
          url.pathname = "/agreement/re-accept";
          url.searchParams.set("from", path);
          return NextResponse.redirect(url);
        }
        if (!mustReAccept) {
          response.cookies.set(AGREEMENT_OK_COOKIE, "1", {
            httpOnly: false,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 60 * 30, // 30 minutes optimistic cache
          });
        }
      }
    } catch {
      // Fail-open: don't block users on transient API hiccups.
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};

