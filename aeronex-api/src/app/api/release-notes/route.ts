/**
 * Patch 16 (M20) — /api/release-notes
 *
 * GET  — list release notes, filtered by audience for the calling realm.
 *        CLIENT realm sees "ALL" + "CLIENT" notes; BROKER sees "ALL"+"BROKER";
 *        INFRAOS sees every audience.
 * POST  — INFRAOS_WRITE only. Append-only — there is no PATCH/DELETE.
 *         A regulator-visible note cannot be silently rewritten.
 */
import {
  authorize, json, json400,
  INFRAOS_WRITE,
  isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

function audienceFilter(realm: "INFRAOS" | "BROKER" | "CLIENT") {
  if (realm === "INFRAOS") return undefined; // see everything
  if (realm === "BROKER") return { audience: { in: ["ALL", "BROKER"] } };
  return { audience: { in: ["ALL", "CLIENT"] } };
}

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const take = Math.min(Number(url.searchParams.get("take") ?? "20"), 100);

  const rows = await (prisma as any).releaseNote.findMany({
    where: audienceFilter(ctx.realm),
    orderBy: { publishedAt: "desc" },
    take,
  });
  return json({ items: rows });
}

const NewNote = z.object({
  version:  z.string().min(1).max(60),
  title:    z.string().min(1).max(200),
  body:     z.string().min(1).max(20_000),
  audience: z.enum(["ALL", "INFRAOS", "BROKER", "CLIENT"]).default("ALL"),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: [...INFRAOS_WRITE],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = NewNote.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  }

  try {
    const row = await (prisma as any).releaseNote.create({
      data: { ...parsed.data, createdById: ctx.userId },
    });
    await audit({
      actorUserId: ctx.userId,
      actorLabel: ctx.realm,
      role: ctx.role,
      action: "RELEASE_NOTE_PUBLISH",
      targetType: "RELEASE_NOTE",
      targetId: row.id,
      severity: "INFO",
      payload: { version: row.version, audience: row.audience },
    });
    return json(row, { status: 201 });
  } catch (e: any) {
    if (String(e?.code) === "P2002") {
      return json400(`Release note for version "${parsed.data.version}" already exists`);
    }
    throw e;
  }
}
