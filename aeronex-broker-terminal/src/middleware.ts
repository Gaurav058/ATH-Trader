// Patch 05b — BRKR-P0-04 — Broker terminal middleware enforces path slug
// Replaces: aeronex-broker-terminal/src/middleware.ts
//
// Responsibilities (in addition to existing CSRF cookie + host forwarding):
//   1. Resolve the tenant from Host via GET /api/host-info?host=...
//   2. If a path slug is configured for this tenant, enforce that the URL
//      path starts with /{slug}/. Otherwise return 404 (defence-in-depth
//      URL secret as the spec describes).
//   3. Allow unconfigured tenants (pathSlug === null) through — first-run
//      operators haven't picked their slug yet.
//   4. Always allow:
//        - The slug discovery endpoints themselves
//        - Next.js internals (_next/*, favicon)
//        - API routes (these are tenant-scoped at the API layer)
//        - Localhost (dev convenience; resolver returns ok:false for these)
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const CSRF_COOKIE = "csrf-token";

// In-memory cache so we don't hit /api/host-info on every request.
// Key: bare hostname. Value: { pathSlug, fetchedAt }.
// 30-second TTL matches the Cache-Control header on the endpoint.
const HOST_CACHE = new Map<string, { pathSlug: string | null; resolved: boolean; fetchedAt: number }>();
const HOST_CACHE_TTL_MS = 30_000;

async function fetchPathSlug(req: NextRequest, bareHost: string): Promise<{ pathSlug: string | null; resolved: boolean }> {
  const cached = HOST_CACHE.get(bareHost);
  if (cached && Date.now() - cached.fetchedAt < HOST_CACHE_TTL_MS) {
    return { pathSlug: cached.pathSlug, resolved: cached.resolved };
  }
  try {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? new URL(req.url).origin;
    const r = await fetch(`${base}/api/host-info?host=${encodeURIComponent(bareHost)}`, {
      // Use a short timeout via AbortSignal; middleware must not block.
      signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) {
      // Fail open on transient API errors so we don't take down a live broker.
      HOST_CACHE.set(bareHost, { pathSlug: null, resolved: false, fetchedAt: Date.now() });
      return { pathSlug: null, resolved: false };
    }
    const data = await r.json() as { resolved: boolean; pathSlug?: string | null };
    const entry = { pathSlug: data.pathSlug ?? null, resolved: !!data.resolved, fetchedAt: Date.now() };
    HOST_CACHE.set(bareHost, entry);
    return { pathSlug: entry.pathSlug, resolved: entry.resolved };
  } catch {
    HOST_CACHE.set(bareHost, { pathSlug: null, resolved: false, fetchedAt: Date.now() });
    return { pathSlug: null, resolved: false };
  }
}

// Paths that bypass slug enforcement even when a slug is configured.
const SLUG_BYPASS_PREFIXES = [
  "/_next",
  "/api",
  "/favicon.ico",
  "/__health",
];

function shouldBypass(pathname: string): boolean {
  return SLUG_BYPASS_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function middleware(req: NextRequest) {
  const url = new URL(req.url);
  const host = req.headers.get("host");
  const bareHost = (host ?? "").split(":")[0].toLowerCase().trim();
  const isLocal = !bareHost || bareHost === "localhost" || bareHost === "127.0.0.1" || bareHost.endsWith(".localhost");

  // Start with the standard forward-host + CSRF behaviour.
  const response = NextResponse.next({
    request: {
      headers: (() => {
        const h = new Headers(req.headers);
        if (host) h.set("x-tenant-host", host);
        return h;
      })(),
    },
  });

  // CSRF cookie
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

  // Slug enforcement — skipped for local dev, internals, and API routes.
  if (isLocal || shouldBypass(url.pathname)) {
    return response;
  }

  const { pathSlug, resolved } = await fetchPathSlug(req, bareHost);

  // If the host doesn't resolve to a tenant at all → 404. This is a
  // defence-in-depth "did you guess our hostname?" wall.
  if (!resolved) {
    return new NextResponse("Not Found", { status: 404 });
  }

  // If the tenant exists but hasn't configured a slug yet, allow through.
  // This is the first-run state for newly onboarded brokers.
  if (!pathSlug) {
    return response;
  }

  // Enforce: pathname must be exactly "/{slug}" or start with "/{slug}/".
  const expectedPrefix = `/${pathSlug}`;
  const isMatch =
    url.pathname === expectedPrefix ||
    url.pathname.startsWith(`${expectedPrefix}/`);

  if (!isMatch) {
    // Return a real 404, not a redirect — we don't want the slug-guesser
    // to learn that THIS host exists and just has a different slug.
    return new NextResponse("Not Found", { status: 404 });
  }

  // Slug matched. Rewrite the request internally to strip the slug prefix
  // from the pathname so Next.js can match against the flat file-system
  // routes (/login, /dashboard, …). The browser URL stays /{slug}/… —
  // only the server-side route lookup sees the stripped pathname.
  //
  // Also attach x-tenant-path-slug as a request header so server
  // components can construct outbound redirect URLs that re-prepend the
  // slug (e.g. logout redirect → /{slug}/login).
  const clonedUrl = req.nextUrl.clone();
  clonedUrl.pathname = url.pathname.slice(expectedPrefix.length) || "/";

  const rewriteHeaders = new Headers(req.headers);
  if (host) rewriteHeaders.set("x-tenant-host", host);
  rewriteHeaders.set("x-tenant-path-slug", pathSlug);

  const rewriteResponse = NextResponse.rewrite(clonedUrl, {
    request: { headers: rewriteHeaders },
  });

  // NextResponse.rewrite() returns a NEW response; the CSRF cookie set
  // earlier on `response` does not carry over. Re-emit it here using the
  // same explicit options so httpOnly/sameSite/secure/path/maxAge are
  // preserved exactly as in the non-rewrite path above.
  if (!req.cookies.get(CSRF_COOKIE)?.value) {
    const token = crypto.randomUUID() + "-" + crypto.randomUUID();
    rewriteResponse.cookies.set(CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
  }

  return rewriteResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
