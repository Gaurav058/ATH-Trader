/**
 * AML Transaction Monitoring — Anti-Money Laundering checks.
 *
 * Runs pre-transaction checks on deposits and withdrawals:
 *  1. Single transaction threshold (configurable per method)
 *  2. Cumulative daily volume threshold
 *  3. Velocity checks (too many transactions in short period)
 *  4. Structuring detection (multiple just-under-threshold amounts)
 *
 * When a check triggers, the transaction is flagged for manual review
 * instead of being automatically processed. An audit entry with severity
 * CRIT is created, and the deposit/withdrawal status stays PENDING.
 *
 * REGULATORY NOTE: These are baseline checks. A production deployment
 * serving regulated markets MUST integrate with a licensed AML/CTF
 * screening provider (e.g., Chainalysis, Refinitiv World-Check, ComplyAdvantage).
 */

import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

// ─── Thresholds (configurable via env) ──────────────────────────

/** Single transaction reporting threshold in USD */
const SINGLE_THRESHOLD = Number(process.env.AML_SINGLE_THRESHOLD ?? 10_000);

/** Cumulative daily deposit/withdrawal threshold in USD */
const DAILY_THRESHOLD = Number(process.env.AML_DAILY_THRESHOLD ?? 25_000);

/** Max number of deposits/withdrawals per account per 24h before flagging */
const VELOCITY_MAX = Number(process.env.AML_VELOCITY_MAX ?? 10);

/** Structuring detection: flag if 3+ transactions are within 15% of threshold */
const STRUCTURING_WINDOW_HOURS = 24;
const STRUCTURING_COUNT = 3;
const STRUCTURING_PROXIMITY_PCT = 0.15; // 15% below threshold

export interface AmlCheckResult {
  passed: boolean;
  flags: AmlFlag[];
}

export interface AmlFlag {
  code: string;
  severity: "WARN" | "CRIT";
  description: string;
  details: Record<string, unknown>;
}

// ─── Pre-Transaction Check ──────────────────────────────────────

export async function checkDeposit(params: {
  tenantId: string;
  accountId: string;
  clientId: string;
  amount: number;
  method: string;
  actorUserId: string;
  actorEmail: string;
}): Promise<AmlCheckResult> {
  const flags: AmlFlag[] = [];

  // 1. Single transaction threshold
  if (params.amount >= SINGLE_THRESHOLD) {
    flags.push({
      code: "AML_LARGE_DEPOSIT",
      severity: "CRIT",
      description: `Deposit of $${params.amount.toLocaleString()} exceeds single-transaction reporting threshold ($${SINGLE_THRESHOLD.toLocaleString()}).`,
      details: { amount: params.amount, threshold: SINGLE_THRESHOLD },
    });
  }

  // 2. Daily cumulative volume
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentDeposits = await prisma.deposit.findMany({
    where: {
      accountId: params.accountId,
      createdAt: { gte: dayAgo },
      status: { notIn: ["REJECTED", "CANCELED", "FAILED"] },
    },
    select: { amount: true },
  });
  const dailyTotal = recentDeposits.reduce((sum, d) => sum + Number(d.amount), 0) + params.amount;
  if (dailyTotal >= DAILY_THRESHOLD) {
    flags.push({
      code: "AML_DAILY_VOLUME",
      severity: "CRIT",
      description: `Daily deposit volume ($${dailyTotal.toLocaleString()}) exceeds daily threshold ($${DAILY_THRESHOLD.toLocaleString()}).`,
      details: { dailyTotal, threshold: DAILY_THRESHOLD, priorCount: recentDeposits.length },
    });
  }

  // 3. Velocity check
  if (recentDeposits.length >= VELOCITY_MAX) {
    flags.push({
      code: "AML_HIGH_VELOCITY",
      severity: "WARN",
      description: `${recentDeposits.length} deposits in the last 24 hours (threshold: ${VELOCITY_MAX}).`,
      details: { count: recentDeposits.length, maxAllowed: VELOCITY_MAX },
    });
  }

  // 4. Structuring detection
  const structuringFloor = SINGLE_THRESHOLD * (1 - STRUCTURING_PROXIMITY_PCT);
  const nearThresholdCount = recentDeposits.filter(
    (d) => Number(d.amount) >= structuringFloor && Number(d.amount) < SINGLE_THRESHOLD
  ).length;
  // Check if the current transaction also falls in the structuring band
  const currentInBand = params.amount >= structuringFloor && params.amount < SINGLE_THRESHOLD;
  const totalStructuringCount = nearThresholdCount + (currentInBand ? 1 : 0);
  if (totalStructuringCount >= STRUCTURING_COUNT) {
    flags.push({
      code: "AML_STRUCTURING",
      severity: "CRIT",
      description: `Potential structuring detected: ${totalStructuringCount} deposits just below the $${SINGLE_THRESHOLD.toLocaleString()} threshold in 24 hours.`,
      details: {
        count: totalStructuringCount,
        band: `$${structuringFloor.toLocaleString()} – $${SINGLE_THRESHOLD.toLocaleString()}`,
      },
    });
  }

  // Log flags to audit trail
  if (flags.length > 0) {
    await audit({
      actorUserId: params.actorUserId,
      actorLabel: params.actorEmail,
      role: "SYSTEM",
      action: "AML_FLAG_DEPOSIT",
      targetType: "ACCOUNT",
      targetId: params.accountId,
      tenantId: params.tenantId,
      severity: flags.some((f) => f.severity === "CRIT") ? "CRIT" : "WARN",
      payload: { flags, amount: params.amount, method: params.method, clientId: params.clientId },
    });
  }

  return { passed: flags.length === 0, flags };
}

export async function checkWithdrawal(params: {
  tenantId: string;
  accountId: string;
  clientId: string;
  amount: number;
  method: string;
  destination: string;
  actorUserId: string;
  actorEmail: string;
}): Promise<AmlCheckResult> {
  const flags: AmlFlag[] = [];

  // 1. Single transaction threshold
  if (params.amount >= SINGLE_THRESHOLD) {
    flags.push({
      code: "AML_LARGE_WITHDRAWAL",
      severity: "CRIT",
      description: `Withdrawal of $${params.amount.toLocaleString()} exceeds single-transaction reporting threshold ($${SINGLE_THRESHOLD.toLocaleString()}).`,
      details: { amount: params.amount, threshold: SINGLE_THRESHOLD },
    });
  }

  // 2. Daily cumulative volume
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentWithdrawals = await prisma.withdrawal.findMany({
    where: {
      accountId: params.accountId,
      createdAt: { gte: dayAgo },
      status: { notIn: ["REJECTED", "CANCELED", "FAILED"] },
    },
    select: { amount: true },
  });
  const dailyTotal = recentWithdrawals.reduce((sum, w) => sum + Number(w.amount), 0) + params.amount;
  if (dailyTotal >= DAILY_THRESHOLD) {
    flags.push({
      code: "AML_DAILY_VOLUME",
      severity: "CRIT",
      description: `Daily withdrawal volume ($${dailyTotal.toLocaleString()}) exceeds daily threshold ($${DAILY_THRESHOLD.toLocaleString()}).`,
      details: { dailyTotal, threshold: DAILY_THRESHOLD, priorCount: recentWithdrawals.length },
    });
  }

  // 3. Velocity check
  if (recentWithdrawals.length >= VELOCITY_MAX) {
    flags.push({
      code: "AML_HIGH_VELOCITY",
      severity: "WARN",
      description: `${recentWithdrawals.length} withdrawals in the last 24 hours (threshold: ${VELOCITY_MAX}).`,
      details: { count: recentWithdrawals.length, maxAllowed: VELOCITY_MAX },
    });
  }

  // 4. Structuring detection
  const structuringFloor = SINGLE_THRESHOLD * (1 - STRUCTURING_PROXIMITY_PCT);
  const nearThresholdCount = recentWithdrawals.filter(
    (w) => Number(w.amount) >= structuringFloor && Number(w.amount) < SINGLE_THRESHOLD
  ).length;
  const currentInBand = params.amount >= structuringFloor && params.amount < SINGLE_THRESHOLD;
  const totalStructuringCount = nearThresholdCount + (currentInBand ? 1 : 0);
  if (totalStructuringCount >= STRUCTURING_COUNT) {
    flags.push({
      code: "AML_STRUCTURING",
      severity: "CRIT",
      description: `Potential structuring detected: ${totalStructuringCount} withdrawals just below the $${SINGLE_THRESHOLD.toLocaleString()} threshold in 24 hours.`,
      details: {
        count: totalStructuringCount,
        band: `$${structuringFloor.toLocaleString()} – $${SINGLE_THRESHOLD.toLocaleString()}`,
      },
    });
  }

  // Log flags to audit trail
  if (flags.length > 0) {
    await audit({
      actorUserId: params.actorUserId,
      actorLabel: params.actorEmail,
      role: "SYSTEM",
      action: "AML_FLAG_WITHDRAWAL",
      targetType: "ACCOUNT",
      targetId: params.accountId,
      tenantId: params.tenantId,
      severity: flags.some((f) => f.severity === "CRIT") ? "CRIT" : "WARN",
      payload: { flags, amount: params.amount, method: params.method, destination: params.destination, clientId: params.clientId },
    });
  }

  return { passed: flags.length === 0, flags };
}
