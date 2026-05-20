import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { requireFeature } from "@/lib/features";
import { checkWithdrawal } from "@/lib/aml-monitor";
import { KYC_TIER_LIMITS, getDailyVolume } from "@/lib/kyc-provider";
import { assertNotSandbox, SandboxError } from "@/lib/sandbox-guard";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const accountId = url.searchParams.get("accountId");

  // CLIENT realm: restrict to accounts owned by this client
  let clientAccountIds: string[] | undefined;
  if (ctx.realm === "CLIENT") {
    const client = await prisma.client.findFirst({
      where: { email: ctx.email, tenantId: ctx.tenantId! },
      include: { accounts: { select: { id: true } } },
    });
    clientAccountIds = client?.accounts.map((a) => a.id) ?? [];
    if (accountId && !clientAccountIds.includes(accountId)) {
      return json400("Account not found");
    }
  }

  const rows = await prisma.withdrawal.findMany({
    where: {
      tenantId: ctx.tenantId!,
      ...(status ? { status: status as "PENDING" | "APPROVED" | "REJECTED" | "CANCELED" | "SETTLED" | "FAILED" } : {}),
      ...(accountId
        ? { accountId }
        : clientAccountIds
          ? { accountId: { in: clientAccountIds } }
          : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { account: { select: { id: true, balance: true, currency: true, client: { select: { id: true, name: true } } } } },
  });
  return json(rows);
}

const NewWithdrawal = z.object({
  accountId:   z.string().min(1),
  amount:      z.number().positive().max(10_000_000),
  method:      z.enum(["WIRE", "CARD", "CRYPTO"]),
  destination: z.string().min(4).max(200),
});

export async function POST(req: Request) {
  // Patch 14 (M16) — refuse withdrawals if DEMO_MODE/MOCK has leaked.
  try {
    assertNotSandbox();
  } catch (e) {
    if (e instanceof SandboxError) {
      return new Response(
        JSON.stringify({ error: e.code, message: e.message, flags: e.flags }),
        { status: 503, headers: { "content-type": "application/json" } },
      );
    }
    throw e;
  }

  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const blocked = await requireFeature(ctx.tenantId, "WITHDRAWALS");
  if (blocked) return blocked;

  const parsed = NewWithdrawal.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const acct = await prisma.account.findUnique({
    where: { id: parsed.data.accountId },
    include: { client: { select: { id: true, email: true, kycTier: true } } },
  });
  if (!acct || acct.tenantId !== ctx.tenantId) return json400("Account not found in tenant");

  // ── CLIENT realm: verify account belongs to this client ──────
  if (ctx.realm === "CLIENT") {
    if (!acct.client || acct.client.email !== ctx.email) {
      return json400("Account does not belong to you");
    }
  }

  if (Number(acct.balance) < parsed.data.amount) return json400("Insufficient balance");
  if (acct.status === "FROZEN" || acct.status === "CLOSED") return json400(`Account ${acct.status}`);

  // ── KYC tier limit check ──────────────────────────────────────
  const kycTier = acct.client?.kycTier ?? "NONE";
  const limits = KYC_TIER_LIMITS[kycTier] ?? KYC_TIER_LIMITS.NONE;
  if (limits.maxSingleWithdrawal === 0) {
    return json400(
      `Withdrawals are not available at KYC tier ${kycTier}. ` +
      `Please complete KYC verification (at least BASIC tier) to enable withdrawals.`
    );
  }
  if (parsed.data.amount > limits.maxSingleWithdrawal) {
    return json400(
      `Withdrawal of $${parsed.data.amount.toLocaleString()} exceeds your KYC tier (${kycTier}) ` +
      `single-withdrawal limit of $${limits.maxSingleWithdrawal.toLocaleString()}. ` +
      `Please upgrade your KYC tier to increase limits.`
    );
  }

  // ── Daily withdrawal limit check ─────────────────────────────
  if (limits.maxDailyWithdrawal > 0) {
    const dailyTotal = await getDailyVolume(prisma, parsed.data.accountId, "withdrawal");
    if (dailyTotal + parsed.data.amount > limits.maxDailyWithdrawal) {
      const remaining = Math.max(0, limits.maxDailyWithdrawal - dailyTotal);
      return json400(
        `This withdrawal would bring your 24-hour total to $${(dailyTotal + parsed.data.amount).toLocaleString()}, ` +
        `exceeding your KYC tier (${kycTier}) daily withdrawal limit of $${limits.maxDailyWithdrawal.toLocaleString()}. ` +
        `Remaining daily allowance: $${remaining.toLocaleString()}.`
      );
    }
  }

  // ── AML monitoring ────────────────────────────────────────────
  const amlResult = await checkWithdrawal({
    tenantId: ctx.tenantId!,
    accountId: parsed.data.accountId,
    clientId: acct.client?.id ?? "",
    amount: parsed.data.amount,
    method: parsed.data.method,
    destination: parsed.data.destination,
    actorUserId: ctx.userId,
    actorEmail: ctx.email,
  });

  const w = await prisma.withdrawal.create({
    data: {
      tenantId: ctx.tenantId!,
      accountId: parsed.data.accountId,
      amount: parsed.data.amount,
      method: parsed.data.method,
      destination: parsed.data.destination,
      submittedBy: ctx.userId,
      currency: acct.currency,
    },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Withdrawal requested · ${parsed.data.method} ${parsed.data.amount} ${acct.currency}`,
    targetType: "WITHDRAWAL", targetId: w.id, tenantId: ctx.tenantId!,
    severity: amlResult.flags.length > 0 ? "WARN" : "INFO",
    payload: amlResult.flags.length > 0 ? { amlFlags: amlResult.flags.map(f => f.code) } : undefined,
  });

  return json({
    ...w,
    ...(amlResult.flags.length > 0 ? {
      amlReviewRequired: true,
      amlFlags: amlResult.flags.map((f) => ({ code: f.code, description: f.description })),
    } : {}),
  }, { status: 201 });
}
