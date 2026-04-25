import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { checkDeposit } from "@/lib/aml-monitor";
import { KYC_TIER_LIMITS, getDailyVolume } from "@/lib/kyc-provider";
import { z } from "zod";

/** GET /api/money/deposits — list deposits scoped to tenant. */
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
    // If accountId specified, verify ownership
    if (accountId && !clientAccountIds.includes(accountId)) {
      return json400("Account not found");
    }
  }

  const deposits = await prisma.deposit.findMany({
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
    include: { account: { select: { id: true, currency: true, client: { select: { id: true, name: true } } } } },
  });
  return json(deposits);
}

/** POST /api/money/deposits — submit a new deposit request. */
const NewDeposit = z.object({
  accountId: z.string().min(1),
  amount:    z.number().positive().max(10_000_000),
  method:    z.enum(["WIRE", "CARD", "CRYPTO", "INTERNAL"]),
  reference: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = NewDeposit.safeParse(await req.json().catch(() => ({})));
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

  // ── Account status check ─────────────────────────────────────
  if (acct.status === "FROZEN") return json400("Account is frozen. Contact your broker.");
  if (acct.status === "CLOSED") return json400("Cannot deposit to a closed account.");

  // ── KYC tier limit check ──────────────────────────────────────
  const kycTier = acct.client?.kycTier ?? "NONE";
  const limits = KYC_TIER_LIMITS[kycTier] ?? KYC_TIER_LIMITS.NONE;
  if (parsed.data.amount > limits.maxSingleDeposit) {
    return json400(
      `Deposit of $${parsed.data.amount.toLocaleString()} exceeds your KYC tier (${kycTier}) ` +
      `single-deposit limit of $${limits.maxSingleDeposit.toLocaleString()}. ` +
      `Please upgrade your KYC tier to increase limits.`
    );
  }

  // ── Daily deposit limit check ────────────────────────────────
  if (limits.maxDailyDeposit > 0) {
    const dailyTotal = await getDailyVolume(prisma, parsed.data.accountId, "deposit");
    if (dailyTotal + parsed.data.amount > limits.maxDailyDeposit) {
      const remaining = Math.max(0, limits.maxDailyDeposit - dailyTotal);
      return json400(
        `This deposit would bring your 24-hour total to $${(dailyTotal + parsed.data.amount).toLocaleString()}, ` +
        `exceeding your KYC tier (${kycTier}) daily deposit limit of $${limits.maxDailyDeposit.toLocaleString()}. ` +
        `Remaining daily allowance: $${remaining.toLocaleString()}.`
      );
    }
  }

  // ── AML monitoring ────────────────────────────────────────────
  const amlResult = await checkDeposit({
    tenantId: ctx.tenantId!,
    accountId: parsed.data.accountId,
    clientId: acct.client?.id ?? "",
    amount: parsed.data.amount,
    method: parsed.data.method,
    actorUserId: ctx.userId,
    actorEmail: ctx.email,
  });

  const dep = await prisma.deposit.create({
    data: {
      tenantId: ctx.tenantId!,
      accountId: parsed.data.accountId,
      amount: parsed.data.amount,
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
      submittedBy: ctx.userId,
      currency: acct.currency,
    },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Deposit requested · ${parsed.data.method} ${parsed.data.amount} ${acct.currency}`,
    targetType: "DEPOSIT", targetId: dep.id, tenantId: ctx.tenantId!,
    severity: amlResult.flags.length > 0 ? "WARN" : "INFO",
    payload: amlResult.flags.length > 0 ? { amlFlags: amlResult.flags.map(f => f.code) } : undefined,
  });

  return json({
    ...dep,
    ...(amlResult.flags.length > 0 ? {
      amlReviewRequired: true,
      amlFlags: amlResult.flags.map((f) => ({ code: f.code, description: f.description })),
    } : {}),
  }, { status: 201 });
}
