import { authorize, json, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { runLpConnectionTest } from "@/lib/lp/connection-test";
import { maskCredentialRef } from "@/lib/lp/governance";

/**
 * POST /api/lps/:id/connection-test — InfraOS-only LP route-state probe.
 *
 * Phase 3 (real-probe): `runLpConnectionTest` now resolves the LP's adapter
 * from the registry (FIX-generic / REST-generic / proprietary-stub) and calls
 * `adapter.healthCheck(runtime)` for a live probe. For FIX bridges that's a
 * Logon → response → Logout round-trip; for REST it's an authenticated HTTP
 * ping. The credential-resolution checks remain as preconditions, so a missing
 * credential still surfaces as `misconfigured` without an unnecessary TCP dial.
 *
 * The probe result is stamped onto the LP row (`lastConnectionTestAt / Status /
 * Detail`) and emitted in the audit payload (with the credentialRef masked).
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

  const result = await runLpConnectionTest(id, {
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
  });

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
      protocolDetail: result.protocolDetail ?? null,
    },
  });

  return json(result);
}
