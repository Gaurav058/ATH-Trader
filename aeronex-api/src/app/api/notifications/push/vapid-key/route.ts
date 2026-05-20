/**
 * GET /api/notifications/push/vapid-key — Patch 25 (M22)
 *
 * Returns the platform's VAPID public key so the browser can call
 * `PushManager.subscribe({ applicationServerKey })`. Public by design —
 * VAPID public keys are not secrets. Returns `{ key: null, configured:
 * false }` when push isn't set up, so the client UI can gray out the
 * enable button cleanly.
 */
import { json } from "@/lib/rbac";
import { pushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.VAPID_PUBLIC_KEY ?? null;
  return json({
    configured: pushConfigured(),
    key,
  });
}
