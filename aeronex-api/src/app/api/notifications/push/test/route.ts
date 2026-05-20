/**
 * POST /api/notifications/push/test — Patch 25 (M22)
 *
 * Sends a Web Push test payload to every subscription belonging to the
 * authenticated caller. The actual `web-push` send is delegated to
 * `sendWebPush()` in `@/lib/push`, which has a fallback no-op path for
 * environments where VAPID keys aren't configured yet — that way this
 * route is safe to ship before the production VAPID rotation lands.
 *
 * Body (optional):
 *   { title?: string; body?: string; url?: string }
 *
 * Returns:
 *   { ok, attempted, delivered, failed, errors: [...truncated] }
 */
import {
  authorize, json, isCtx,
  CLIENT_TRADER, BROKER_READ, INFRAOS_READ,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { sendWebPush } from "@/lib/push";
import { z } from "zod";

export const dynamic = "force-dynamic";

const Body = z.object({
  title: z.string().max(120).optional(),
  body: z.string().max(400).optional(),
  url: z.string().url().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["CLIENT", "BROKER", "INFRAOS"],
    roles: [...CLIENT_TRADER, ...BROKER_READ, ...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  const payload = {
    title: parsed.success ? parsed.data.title ?? "AeroNex" : "AeroNex",
    body:  parsed.success ? parsed.data.body  ?? "This is a test notification." : "This is a test notification.",
    url:   parsed.success ? parsed.data.url   ?? "/notices" : "/notices",
    at: new Date().toISOString(),
  };

  const subs = await (prisma as any).pushSubscription.findMany({
    where: { userId: ctx.userId },
  });

  let delivered = 0;
  let failed = 0;
  const errors: Array<{ endpointHost: string; reason: string }> = [];

  for (const s of subs) {
    try {
      const res = await sendWebPush(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload
      );
      if (res.ok) {
        delivered += 1;
        await (prisma as any).pushSubscription
          .update({ where: { id: s.id }, data: { lastUsedAt: new Date() } })
          .catch(() => {});
      } else {
        failed += 1;
        errors.push({ endpointHost: hostOf(s.endpoint), reason: res.reason ?? "unknown" });
        // 404/410 → endpoint is dead; prune so we don't keep retrying.
        if (res.status === 404 || res.status === 410) {
          await (prisma as any).pushSubscription
            .delete({ where: { id: s.id } })
            .catch(() => {});
        }
      }
    } catch (e: any) {
      failed += 1;
      errors.push({ endpointHost: hostOf(s.endpoint), reason: e?.message ?? "exception" });
    }
  }

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email || ctx.realm,
    role: ctx.role,
    action: "PUSH_TEST_SEND",
    targetType: "PUSH_SUBSCRIPTION",
    targetId: "SELF",
    tenantId: ctx.tenantId,
    severity: failed > 0 ? "WARN" : "INFO",
    payload: { attempted: subs.length, delivered, failed },
  }).catch(() => {});

  return json({
    ok: true,
    attempted: subs.length,
    delivered,
    failed,
    errors: errors.slice(0, 8),
  });
}

function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return "unknown"; }
}
