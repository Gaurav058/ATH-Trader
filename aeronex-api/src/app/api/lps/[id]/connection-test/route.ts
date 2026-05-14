import { authorize, json, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { runLpConnectionTest } from "@/lib/lp/connection-test";
import { maskCredentialRef } from "@/lib/lp/governance";

/**
 * POST /api/lps/:id/connection-test — InfraOS-only LP route-state probe.
 *
 * Phase 2: now uses the shared `runLpConnectionTest` helper which validates
 * that the credential reference resolves at runtime. The result is stamped
 * onto the LP row (`lastConnectionTestAt / Status / Detail`) so the next GET
 * sees it without another POST.
 *
 * A real FIX/REST heartbeat probe is still pending — see the helper file
 * for the upgrade path.
 */
export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const { id } = await ctxParams.params;
  const lp = await prisma.liquidityProvider.findUnique({
    where: { id },
    select: { id: true, name: true, providerKey: true, credentialRef: true },
  });
  if (!lp) return json404("Liquidity provider not found");

  const result = await runLpConnectionTest(id);

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `LP connection test: ${lp.name} (${result.status})`,
    targetType: "LP",
    targetId: id,
    severity: result.ok ? "INFO" : "WARN",
    payload: {
      providerKey: lp.providerKey,
      credentialReferencePreview: maskCredentialRef(lp.credentialRef),
      status: result.status,
      detail: result.detail,
      testedAt: result.testedAt,
    },
  });

  return json(result);
}
