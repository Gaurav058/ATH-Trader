import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ code: string }> }) {
  const { code } = await ctxParams.params;
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const symbol = await prisma.symbolMaster.findUnique({ where: { code } });
  if (!symbol) return json404("Symbol not found");
  return json(symbol);
}

const PatchSymbol = z.object({
  contractSize: z.number().int().optional(),
  pipSize: z.number().optional(),
  digits: z.number().int().optional(),
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
  pipValue: z.number().optional(),
  swapLong: z.number().optional(),
  swapShort: z.number().optional(),
  commission: z.number().optional(),
  tradingHours: z.string().optional(),
  source: z.string().optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ code: string }> }) {
  const { code } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchSymbol.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const prev = await prisma.symbolMaster.findUnique({ where: { code } });
  if (!prev) return json404("Symbol not found");

  // For now, only update the core Prisma fields (contractSize, pipSize, digits, status)
  // Extended fields like pipValue, swapLong, swapShort, commission, tradingHours, source
  // would need to be stored in a separate table or JSON field in production
  const { contractSize, pipSize, digits, status } = parsed.data;
  const update: any = {};
  if (contractSize !== undefined) update.contractSize = contractSize;
  if (pipSize !== undefined) update.pipSize = pipSize;
  if (digits !== undefined) update.digits = digits;
  if (status !== undefined) update.status = status;

  const next = await prisma.symbolMaster.update({ where: { code }, data: update });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: `Symbol patched: ${Object.keys(update).join(", ")}`,
    targetType: "SYMBOL", targetId: code,
    severity: "INFO", payload: { prev, next, extended: parsed.data },
  });

  return json(next);
}
