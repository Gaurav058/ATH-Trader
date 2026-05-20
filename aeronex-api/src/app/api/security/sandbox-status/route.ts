/**
 * Patch 14 (M16) — GET /api/security/sandbox-status
 *
 * Read-only sandbox / DEMO_MODE kill-switch state for InfraOS auditors.
 * Returns the currently set dev-only flags AND whether the per-request
 * guard is armed. There is intentionally no mutation endpoint — the
 * flags live in deploy config and can only be changed by re-deploying.
 */
import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { sandboxState } from "@/lib/sandbox-guard";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: [...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  return json(sandboxState());
}
