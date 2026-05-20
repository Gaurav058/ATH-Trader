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

export async function middleware(req: NextRequest) {
  // R3: forward Host header as x-tenant-host so /api/me on the backend
  // can resolve which tenant (broker) this request belongs to. Same
  // pattern as the broker terminal middleware.
  const response = NextResponse.next({
    request: {
      headers: (() => {
        const h = new Headers(req.headers);
        const host = req.headers.get("host");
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

