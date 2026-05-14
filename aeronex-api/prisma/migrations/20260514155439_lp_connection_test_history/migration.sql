-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketStatus" ADD VALUE 'APPROVED';
ALTER TYPE "TicketStatus" ADD VALUE 'DENIED';

-- DropIndex
DROP INDEX "LiquidityProvider_providerKey_idx";

-- DropIndex
DROP INDEX "TenantFeedBinding_tenantId_providerId_key";

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "maxAccounts" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "LiquidityProvider" ALTER COLUMN "lastConnectionTestAt" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SupportTicket" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "denyReason" TEXT,
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "requestPayload" JSONB,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "resolvedBy" TEXT,
ADD COLUMN     "responsePayload" JSONB,
ADD COLUMN     "subject" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "submittedBy" TEXT,
ADD COLUMN     "submitterEmail" TEXT;

-- AlterTable
ALTER TABLE "TenantFeedBinding" ALTER COLUMN "lastChangedAt" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "lastRetestAt" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TenantLPBinding" ALTER COLUMN "lastChangedAt" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "lastRetestAt" SET DATA TYPE TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "SupportTicket_clientId_idx" ON "SupportTicket"("clientId");

-- AddForeignKey
ALTER TABLE "SystemConfig" ADD CONSTRAINT "SystemConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
