import { notFound } from "next/navigation";

/**
 * Security posture for the API host (api.aeronexsoftsolutions.com).
 *
 * The API host is BACKEND ONLY — it returns JSON on /api/*. The root
 * path must not render any HTML that reveals:
 *   • The product name
 *   • The existence of InfraOS / Broker / Client portals
 *   • Internal API paths (/api/health, /api/me, /api/tenants, etc.)
 *   • Authentication endpoints
 *
 * To outside observers, the API host has no UI of any kind. JSON API
 * routes under /api/* continue to work normally for authenticated
 * traffic from the portals. /login also returns 404 (login/page.tsx),
 * and auth.ts routes NextAuth default UI to /login.
 *
 * Discovery happens through the portals — never through this host.
 */

export default function ApiRootNotFound(): never {
  notFound();
}
