import { notFound } from "next/navigation";

/**
 * Security posture for the API host (api.aeronexsoftsolutions.com).
 *
 * The API host is BACKEND ONLY — it returns JSON. It must not serve any
 * HTML UI to tenants, end-users, or attackers. Doing so would:
 *   • Leak the existence of the broker / client / InfraOS portals
 *   • Reveal that the API is a Next.js app
 *   • Provide a redirect surface that can be abused
 *
 * NextAuth would otherwise render its default sign-in / error pages here.
 * To prevent that, auth.ts sets pages.signIn / signOut / error to "/login",
 * and THIS page returns a clean 404. To outside observers, the API host
 * has no UI of any kind.
 *
 * InfraOS admins authenticate via InfraOS's own URL, not via this endpoint.
 * Broker / client portals authenticate via their own NextAuth instances,
 * not via this endpoint.
 */

export default function ApiLoginNotFound(): never {
  notFound();
}
