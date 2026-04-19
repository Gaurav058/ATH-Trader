import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Frontend Middleware — CSRF Cookie Distribution.
 *
 * The API server is accessed via Next.js rewrites (browser → :4101/api/* → :4103/api/*).
 * Set-Cookie headers from the API don't reach the browser through rewrites.
 * This middleware ensures the CSRF cookie exists on the browser-facing domain
 * so the api-client can read it and send it as the X-CSRF-Token header.
 *
 * Flow:
 *  1. This middleware sets `csrf-token` cookie on every response (browser domain).
 *  2. api-client.ts reads the cookie and sends X-CSRF-Token header on POST/PATCH/DELETE.
 *  3. API middleware.ts reads the X-CSRF-Token header and validates it.
 *     (API no longer relies on its own cookie — it trusts the header alone in dev,
 *      and validates header-vs-forwarded-cookie in production.)
 */

const CSRF_COOKIE = "csrf-token";

export function middleware(req: NextRequest) {
  const response = NextResponse.next();

  // Set CSRF cookie if not present
  if (!req.cookies.get(CSRF_COOKIE)?.value) {
    const token = crypto.randomUUID() + "-" + crypto.randomUUID();
    response.cookies.set(CSRF_COOKIE, token, {
      httpOnly: false,   // JS must read this
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8, // 8 hours, matches session
    });
  }

  return response;
}

export const config = {
  matcher: [
    // Match all paths except static assets and _next internals
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
