/**
 * /api/notifications/push/subscribe — Patch 25 (M22)
 *
 * Web Push subscription management for the client terminal PWA.
 *
 *   POST   — Register a new PushSubscription (or refresh an existing one
 *            by endpoint). Body matches the shape returned by
 *            `PushSubscription#toJSON()` in the browser.
 *   DELETE — Remove the subscription for the calling user matching the
 *            supplied endpoint, or all of the user's subscriptions if no
 *            endpoint is given.
 *   GET    — List the calling user's registered endpoints (no key
 *            material returned).
 *
 * Notes:
 *   - We dedupe on `endpoint` (it's `@unique` in the schema). Re-POSTing
 *     the same endpoint updates `lastUsedAt` instead of failing.
 *   - We never log p256dh/auth — those are key material.
 *   - The actual web-push send lives in `push-test/route.ts`; this file
 *     is purely subscription CRUD.
 */
import {
  authorize, json, json400,
  CLIENT_TRADER, BROKER_READ, INFRAOS_READ,
  isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export const dynamic = "force-dynamic";

const SubscribeBody = z.object({
  endpoint: z.string().url().min(1),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  userAgent: z.string().max(512).optional(),
});

const UnsubscribeBody = z.object({
  endpoint: z.string().url().optional(),
});

/* ─── POST: register / refresh ──────────────────────────────────────── */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["CLIENT", "BROKER", "INFRAOS"],
    roles: [...CLIENT_TRADER, ...BROKER_READ, ...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = SubscribeBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return json400(parsed.error.issues[0]?.message ?? "Invalid subscription body");
  }
  const { endpoint, keys, userAgent } = parsed.data;

  const row = await (prisma as any).pushSubscription.upsert({
    where: { endpoint },
    create: {
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: userAgent ?? null,
    },
    update: {
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: userAgent ?? null,
      lastUsedAt: new Date(),
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email || ctx.realm,
    role: ctx.role,
    action: "PUSH_SUBSCRIBE",
    targetType: "PUSH_SUBSCRIPTION",
    targetId: row.id,
    tenantId: ctx.tenantId,
    severity: "INFO",
    payload: { endpointHost: new URL(endpoint).host },
  }).catch(() => {});

  return json({ ok: true, id: row.id }, { status: 201 });
}

/* ─── DELETE: unsubscribe (one endpoint or all) ─────────────────────── */
export async function DELETE(req: Request) {
  const ctx = await authorize(req, {
    realms: ["CLIENT", "BROKER", "INFRAOS"],
    roles: [...CLIENT_TRADER, ...BROKER_READ, ...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  const parsed = UnsubscribeBody.safeParse(body);
  if (!parsed.success) {
    return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  }

  const where: any = { userId: ctx.userId };
  if (parsed.data.endpoint) where.endpoint = parsed.data.endpoint;

  const removed = await (prisma as any).pushSubscription.deleteMany({ where });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.email || ctx.realm,
    role: ctx.role,
    action: "PUSH_UNSUBSCRIBE",
    targetType: "PUSH_SUBSCRIPTION",
    targetId: parsed.data.endpoint ?? "ALL",
    tenantId: ctx.tenantId,
    severity: "INFO",
    payload: { count: removed.count },
  }).catch(() => {});

  return json({ ok: true, removed: removed.count });
}

/* ─── GET: list the caller's endpoints (no key material) ────────────── */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["CLIENT", "BROKER", "INFRAOS"],
    roles: [...CLIENT_TRADER, ...BROKER_READ, ...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const rows = await (prisma as any).pushSubscription.findMany({
    where: { userId: ctx.userId },
    select: {
      id: true,
      endpoint: true,
      userAgent: true,
      createdAt: true,
      lastUsedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // Redact endpoint to host-only — the path token is essentially a secret.
  const items = rows.map((r: any) => ({
    id: r.id,
    endpointHost: safeHost(r.endpoint),
    userAgent: r.userAgent,
    createdAt: r.createdAt,
    lastUsedAt: r.lastUsedAt,
  }));

  return json({ items });
}

function safeHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown";
  }
}
