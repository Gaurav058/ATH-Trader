/**
 * Financial Data Retention Policy.
 *
 * Enforces minimum retention periods for financial records to comply with
 * regulatory requirements. Records within the retention window CANNOT be
 * deleted, even by INFRAOS PROVIDER_ADMIN.
 *
 * Default retention periods (configurable via env):
 *   - Deposits/Withdrawals: 7 years (FATF, MiFID II, FinCEN)
 *   - Transactions (ledger): 7 years
 *   - Trades: 7 years
 *   - Audit entries: 7 years (never deletable via API)
 *   - KYC submissions: 5 years after relationship ends
 *
 * IMPORTANT: These are MINIMUM periods. Data may be kept longer.
 * Deletion is a hard block — not a soft warning.
 */

/** Retention periods in milliseconds */
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export const RETENTION_PERIODS = {
  DEPOSIT: Number(process.env.RETENTION_YEARS_FINANCIAL ?? 7) * YEAR_MS,
  WITHDRAWAL: Number(process.env.RETENTION_YEARS_FINANCIAL ?? 7) * YEAR_MS,
  TRANSACTION: Number(process.env.RETENTION_YEARS_FINANCIAL ?? 7) * YEAR_MS,
  TRADE: Number(process.env.RETENTION_YEARS_FINANCIAL ?? 7) * YEAR_MS,
  KYC_SUBMISSION: Number(process.env.RETENTION_YEARS_KYC ?? 5) * YEAR_MS,
  AUDIT: Number(process.env.RETENTION_YEARS_AUDIT ?? 7) * YEAR_MS,
} as const;

export type RetainableEntity = keyof typeof RETENTION_PERIODS;

/**
 * Check if a record is still within its retention period.
 * @param entity - Type of financial record
 * @param createdAt - When the record was created
 * @returns { retained: true, expiresAt } if within retention, { retained: false } if expired
 */
/** @internal — Not currently imported anywhere; kept for future retention checks. */
function isRetained(
  entity: RetainableEntity,
  createdAt: Date
): { retained: boolean; expiresAt: Date; remainingDays: number } {
  const retentionMs = RETENTION_PERIODS[entity];
  const expiresAt = new Date(createdAt.getTime() + retentionMs);
  const now = new Date();
  const retained = now < expiresAt;
  const remainingDays = retained ? Math.ceil((expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : 0;

  return { retained, expiresAt, remainingDays };
}

/**
 * Check if a tenant has ANY records within the retention period for a given entity type.
 * Used to block bulk cleanup operations.
 */
export async function hasRetainedRecords(
  prismaClient: {
    deposit: { findFirst: Function };
    withdrawal: { findFirst: Function };
    transaction: { findFirst: Function };
    trade: { findFirst: Function };
  },
  tenantId: string,
  entity: RetainableEntity
): Promise<{ hasRetained: boolean; oldestRetainedDate?: Date; retentionYears: number }> {
  const retentionMs = RETENTION_PERIODS[entity];
  const retentionYears = retentionMs / YEAR_MS;
  const cutoffDate = new Date(Date.now() - retentionMs);

  // Any record created AFTER the cutoff date is still within retention
  const modelMap: Record<string, string> = {
    DEPOSIT: "deposit",
    WITHDRAWAL: "withdrawal",
    TRANSACTION: "transaction",
    TRADE: "trade",
  };

  const modelName = modelMap[entity];
  if (!modelName) return { hasRetained: false, retentionYears };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const model = (prismaClient as any)[modelName];
  const oldest = await model.findFirst({
    where: { tenantId, createdAt: { gte: cutoffDate } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });

  return {
    hasRetained: !!oldest,
    oldestRetainedDate: oldest?.createdAt,
    retentionYears,
  };
}

/**
 * Build a human-readable retention block message for API responses.
 */
export function retentionBlockMessage(entity: string, retentionYears: number): string {
  return (
    `Cannot delete ${entity.toLowerCase()} records: financial data retention policy requires ` +
    `records to be kept for ${retentionYears} years. This is a regulatory requirement. ` +
    `Records will become eligible for deletion after the retention period expires.`
  );
}
