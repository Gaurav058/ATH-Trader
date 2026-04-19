import { NextResponse } from "next/server";

/**
 * GET /api/csrf-token
 *
 * Returns the CSRF token from the cookie so the frontend can include it
 * in the X-CSRF-Token header on state-changing requests.
 *
 * The middleware sets the csrf-token cookie on every response,
 * so by the time the frontend calls this, the cookie already exists.
 */
export function GET(req: Request) {
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/csrf-token=([^;]+)/);
  const token = match?.[1] ?? "";

  return NextResponse.json({ csrfToken: token });
}
