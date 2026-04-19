-- CreateEnum
CREATE TYPE "Realm" AS ENUM ('INFRAOS', 'BROKER', 'CLIENT');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PROVIDER_ADMIN', 'SUPPORT', 'SECURITY', 'BILLING', 'READ_ONLY', 'BROKER_ADMIN', 'BROKER_MANAGER', 'BROKER_SUPPORT', 'BROKER_RISK', 'TRADER');

-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('PROD', 'STAGE', 'DEV');

-- CreateEnum
CREATE TYPE "Lifecycle" AS ENUM ('DRAFT', 'ONBOARDING', 'PROVISIONING', 'CONFIG_PENDING', 'QA_REVIEW', 'READY', 'LIVE', 'RESTRICTED', 'SUSPENDED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PaymentState" AS ENUM ('PAID', 'DUE_SOON', 'GRACE', 'OVERDUE', 'SUSPENSION_RISK', 'SUSPENDED_BILLING');

-- CreateEnum
CREATE TYPE "ComplianceState" AS ENUM ('NOT_CONFIGURED', 'PARTIAL', 'CONFIGURED', 'AT_RISK', 'ESCALATED');

-- CreateEnum
CREATE TYPE "SecurityState" AS ENUM ('SAFE', 'GUARDED', 'ELEVATED', 'HIGH_RISK', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ServiceState" AS ENUM ('RUNNING', 'DEGRADED', 'DOWN', 'FAILOVER_ACTIVE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "WhiteLabelState" AS ENUM ('DRAFT', 'PARTIAL', 'READY', 'LIVE');

-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('STANDARD', 'PRO', 'ENTERPRISE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'QUARTERLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "KycTier" AS ENUM ('NONE', 'PENDING', 'BASIC', 'FULL', 'REJECTED');

-- CreateEnum
CREATE TYPE "KycDocumentKind" AS ENUM ('GOVERNMENT_ID', 'PROOF_OF_ADDRESS', 'PROOF_OF_FUNDS', 'SELFIE', 'OTHER');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('LIVE', 'DEMO', 'IB', 'PAMM', 'MAM');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'READ_ONLY', 'FROZEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "AccountGroupPolicy" AS ENUM ('TRADE_ENABLED', 'READ_ONLY', 'TRADE_DISABLED', 'MARGIN_ONLY');

-- CreateEnum
CREATE TYPE "TradeSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "TradeStatus" AS ENUM ('OPEN', 'PENDING', 'CLOSED', 'CANCELED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('P1', 'P2', 'P3', 'P4');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED');

-- CreateEnum
CREATE TYPE "TicketSla" AS ENUM ('ON_TRACK', 'DUE_SOON', 'BREACHED');

-- CreateEnum
CREATE TYPE "FeedMode" AS ENUM ('PRIMARY', 'AGGREGATED', 'STANDBY', 'BACKUP');

-- CreateEnum
CREATE TYPE "BridgeKind" AS ENUM ('FIX_4_4', 'FIX_5_0', 'PROPRIETARY', 'REST');

-- CreateEnum
CREATE TYPE "SymbolGroup" AS ENUM ('FX', 'METALS', 'INDICES', 'CRYPTO', 'COMMODITIES', 'EQUITY');

-- CreateEnum
CREATE TYPE "SymbolHealth" AS ENUM ('HEALTHY', 'DELAYED', 'FEED_MISSING', 'CHART_MISSING', 'MAPPING_CONFLICT', 'DISABLED');

-- CreateEnum
CREATE TYPE "AuditSeverity" AS ENUM ('INFO', 'WARN', 'CRIT');

-- CreateEnum
CREATE TYPE "SecurityEventType" AS ENUM ('ADMIN_LOGIN_ANOMALY', 'BRUTE_FORCE', 'GEO_UNUSUAL', 'FAILED_2FA', 'IMPERSONATION', 'SECRET_EXPIRY', 'CERT_EXPIRY', 'PRIVILEGED_ANOMALY');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('SEV1', 'SEV2', 'SEV3', 'SEV4');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('INVESTIGATING', 'IDENTIFIED', 'MITIGATED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "MoneyOpStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELED', 'SETTLED', 'FAILED');

-- CreateEnum
CREATE TYPE "TransactionKind" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT', 'CREDIT_ADJUSTMENT', 'BONUS', 'FEE', 'TRADE_PNL');

-- CreateEnum
CREATE TYPE "FeatureCategory" AS ENUM ('TRADING', 'MONEY', 'ACCOUNT', 'COMPLIANCE', 'SECURITY', 'PLATFORM');

-- CreateEnum
CREATE TYPE "FeatureState" AS ENUM ('ENABLED', 'DISABLED', 'RESTRICTED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "LoginOutcome" AS ENUM ('SUCCESS', 'BAD_PASSWORD', 'UNKNOWN_USER', 'TOTP_REQUIRED', 'TOTP_FAILED', 'LOCKED', 'REALM_MISMATCH');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "realm" "Realm" NOT NULL,
    "role" "Role" NOT NULL,
    "tenantId" TEXT,
    "clientAccountId" TEXT,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFactorSecret" TEXT,
    "twoFactorPending" TEXT,
    "twoFactorEnrolledAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "lastLoginIp" TEXT,
    "lastLoginUa" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalEntity" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "primaryDomain" TEXT,
    "environment" "Environment" NOT NULL DEFAULT 'PROD',
    "lifecycle" "Lifecycle" NOT NULL DEFAULT 'DRAFT',
    "launch" TEXT NOT NULL DEFAULT 'PLANNED',
    "plan" "Plan" NOT NULL DEFAULT 'STANDARD',
    "payment" "PaymentState" NOT NULL DEFAULT 'PAID',
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
    "nextRenewal" TIMESTAMP(3),
    "outstanding" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "compliance" "ComplianceState" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "kyc" TEXT NOT NULL DEFAULT 'NONE',
    "security" "SecurityState" NOT NULL DEFAULT 'SAFE',
    "criticalAlerts" INTEGER NOT NULL DEFAULT 0,
    "modulesActive" INTEGER NOT NULL DEFAULT 0,
    "feed" "ServiceState" NOT NULL DEFAULT 'RUNNING',
    "integrations" INTEGER NOT NULL DEFAULT 0,
    "whiteLabel" "WhiteLabelState" NOT NULL DEFAULT 'DRAFT',
    "ownerUserId" TEXT,
    "supportEngineer" TEXT,
    "lastUpdatedBy" TEXT,
    "lastActivity" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "marginCallLevel" INTEGER NOT NULL DEFAULT 80,
    "stopOutLevel" INTEGER NOT NULL DEFAULT 50,
    "autoLiquidate" BOOLEAN NOT NULL DEFAULT false,
    "autoFreezeOnBreach" BOOLEAN NOT NULL DEFAULT true,
    "riskNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "country" TEXT,
    "kyc" TEXT NOT NULL DEFAULT 'NONE',
    "kycTier" "KycTier" NOT NULL DEFAULT 'NONE',
    "kycNote" TEXT,
    "kycReviewedAt" TIMESTAMP(3),
    "kycReviewedBy" TEXT,
    "risk" "SecurityState" NOT NULL DEFAULT 'SAFE',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycSubmission" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tierRequested" "KycTier" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewerNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "documents" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KycSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "type" "AccountType" NOT NULL DEFAULT 'LIVE',
    "server" TEXT NOT NULL DEFAULT 'PROD-01',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "leverage" TEXT NOT NULL DEFAULT '1:100',
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "equity" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "freeMargin" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "marginLevel" DECIMAL(10,2),
    "restriction" TEXT,
    "groupId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountGroup" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "policy" "AccountGroupPolicy" NOT NULL DEFAULT 'TRADE_ENABLED',
    "maxLeverage" TEXT,
    "restriction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trade" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "TradeSide" NOT NULL,
    "volume" DECIMAL(12,2) NOT NULL,
    "openPrice" DECIMAL(14,5) NOT NULL,
    "sl" DECIMAL(14,5),
    "tp" DECIMAL(14,5),
    "pnl" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" "TradeStatus" NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "lp" TEXT,

    CONSTRAINT "Trade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "payment" "PaymentState" NOT NULL DEFAULT 'PAID',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'P3',
    "severity" TEXT NOT NULL DEFAULT 'MED',
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "assignee" TEXT,
    "sla" "TicketSla" NOT NULL DEFAULT 'ON_TRACK',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstResponseDue" TIMESTAMP(3),
    "resolutionDue" TIMESTAMP(3),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedProvider" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "FeedMode" NOT NULL DEFAULT 'PRIMARY',
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "uptimePct" DECIMAL(6,3) NOT NULL DEFAULT 0,
    "tickDelayMs" INTEGER NOT NULL DEFAULT 0,
    "symbols" INTEGER NOT NULL DEFAULT 0,
    "state" "ServiceState" NOT NULL DEFAULT 'RUNNING',
    "qualityScore" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FeedProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantFeedBinding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "override" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantFeedBinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiquidityProvider" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "environment" "Environment" NOT NULL DEFAULT 'PROD',
    "bridge" "BridgeKind" NOT NULL DEFAULT 'FIX_4_4',
    "state" "ServiceState" NOT NULL DEFAULT 'RUNNING',
    "avgSpread" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "rejectRate" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "slippageBps" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "routePolicies" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LiquidityProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantLPBinding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "lpId" TEXT NOT NULL,
    "routePolicy" TEXT NOT NULL DEFAULT 'A-Book Pass-through',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantLPBinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SymbolMaster" (
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "group" "SymbolGroup" NOT NULL,
    "pipSize" DECIMAL(14,8) NOT NULL,
    "contractSize" INTEGER NOT NULL,
    "digits" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "tenantsMapped" INTEGER NOT NULL DEFAULT 0,
    "health" "SymbolHealth" NOT NULL DEFAULT 'HEALTHY',

    CONSTRAINT "SymbolMaster_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "AuditEntry" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "actorLabel" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "tenantId" TEXT,
    "severity" "AuditSeverity" NOT NULL DEFAULT 'INFO',
    "payload" JSONB,

    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityEvent" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" "SecurityEventType" NOT NULL,
    "actor" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "severity" "SecurityState" NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "severity" "IncidentSeverity" NOT NULL DEFAULT 'SEV3',
    "status" "IncidentStatus" NOT NULL DEFAULT 'INVESTIGATING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "tenantsImpacted" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "status" "MoneyOpStatus" NOT NULL DEFAULT 'PENDING',
    "submittedBy" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Withdrawal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "method" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "status" "MoneyOpStatus" NOT NULL DEFAULT 'PENDING',
    "submittedBy" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InternalTransfer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fromAccountId" TEXT NOT NULL,
    "toAccountId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "MoneyOpStatus" NOT NULL DEFAULT 'PENDING',
    "submittedBy" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InternalTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "kind" "TransactionKind" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "balanceAfter" DECIMAL(18,2) NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quote" (
    "symbol" TEXT NOT NULL,
    "bid" DECIMAL(14,5) NOT NULL,
    "ask" DECIMAL(14,5) NOT NULL,
    "last" DECIMAL(14,5) NOT NULL,
    "dailyHigh" DECIMAL(14,5),
    "dailyLow" DECIMAL(14,5),
    "changePct" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "volume24h" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("symbol")
);

-- CreateTable
CREATE TABLE "Watchlist" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Default',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Watchlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WatchlistSymbol" (
    "id" TEXT NOT NULL,
    "watchlistId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WatchlistSymbol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feature" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "FeatureCategory" NOT NULL,
    "defaultState" "FeatureState" NOT NULL DEFAULT 'DISABLED',
    "dangerous" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Feature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantFeature" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "featureId" TEXT NOT NULL,
    "state" "FeatureState" NOT NULL,
    "notes" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantFeature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "realm" "Realm",
    "outcome" "LoginOutcome" NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "geoHint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "User_realm_role_idx" ON "User"("realm", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Client_tenantId_idx" ON "Client"("tenantId");

-- CreateIndex
CREATE INDEX "Client_kycTier_idx" ON "Client"("kycTier");

-- CreateIndex
CREATE UNIQUE INDEX "Client_tenantId_code_key" ON "Client"("tenantId", "code");

-- CreateIndex
CREATE INDEX "KycSubmission_tenantId_status_idx" ON "KycSubmission"("tenantId", "status");

-- CreateIndex
CREATE INDEX "KycSubmission_clientId_createdAt_idx" ON "KycSubmission"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "Account_tenantId_idx" ON "Account"("tenantId");

-- CreateIndex
CREATE INDEX "Account_clientId_idx" ON "Account"("clientId");

-- CreateIndex
CREATE INDEX "Account_groupId_idx" ON "Account"("groupId");

-- CreateIndex
CREATE INDEX "AccountGroup_tenantId_idx" ON "AccountGroup"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountGroup_tenantId_name_key" ON "AccountGroup"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Trade_tenantId_status_idx" ON "Trade"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Trade_accountId_status_idx" ON "Trade"("accountId", "status");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_payment_idx" ON "Invoice"("tenantId", "payment");

-- CreateIndex
CREATE INDEX "SupportTicket_tenantId_status_idx" ON "SupportTicket"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Notice_tenantId_publishedAt_idx" ON "Notice"("tenantId", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TenantFeedBinding_tenantId_providerId_key" ON "TenantFeedBinding"("tenantId", "providerId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantLPBinding_tenantId_lpId_key" ON "TenantLPBinding"("tenantId", "lpId");

-- CreateIndex
CREATE INDEX "AuditEntry_tenantId_at_idx" ON "AuditEntry"("tenantId", "at");

-- CreateIndex
CREATE INDEX "AuditEntry_targetType_targetId_idx" ON "AuditEntry"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "SecurityEvent_severity_resolved_idx" ON "SecurityEvent"("severity", "resolved");

-- CreateIndex
CREATE INDEX "Deposit_tenantId_status_idx" ON "Deposit"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Deposit_accountId_idx" ON "Deposit"("accountId");

-- CreateIndex
CREATE INDEX "Withdrawal_tenantId_status_idx" ON "Withdrawal"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Withdrawal_accountId_idx" ON "Withdrawal"("accountId");

-- CreateIndex
CREATE INDEX "InternalTransfer_tenantId_status_idx" ON "InternalTransfer"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Transaction_tenantId_accountId_createdAt_idx" ON "Transaction"("tenantId", "accountId", "createdAt");

-- CreateIndex
CREATE INDEX "Watchlist_tenantId_ownerUserId_idx" ON "Watchlist"("tenantId", "ownerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "WatchlistSymbol_watchlistId_symbol_key" ON "WatchlistSymbol"("watchlistId", "symbol");

-- CreateIndex
CREATE UNIQUE INDEX "Feature_key_key" ON "Feature"("key");

-- CreateIndex
CREATE INDEX "Feature_category_idx" ON "Feature"("category");

-- CreateIndex
CREATE INDEX "TenantFeature_tenantId_idx" ON "TenantFeature"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantFeature_tenantId_featureId_key" ON "TenantFeature"("tenantId", "featureId");

-- CreateIndex
CREATE INDEX "LoginEvent_userId_createdAt_idx" ON "LoginEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LoginEvent_email_createdAt_idx" ON "LoginEvent"("email", "createdAt");

-- CreateIndex
CREATE INDEX "LoginEvent_outcome_createdAt_idx" ON "LoginEvent"("outcome", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KycSubmission" ADD CONSTRAINT "KycSubmission_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "AccountGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountGroup" ADD CONSTRAINT "AccountGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantFeedBinding" ADD CONSTRAINT "TenantFeedBinding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantFeedBinding" ADD CONSTRAINT "TenantFeedBinding_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "FeedProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantLPBinding" ADD CONSTRAINT "TenantLPBinding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantLPBinding" ADD CONSTRAINT "TenantLPBinding_lpId_fkey" FOREIGN KEY ("lpId") REFERENCES "LiquidityProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEntry" ADD CONSTRAINT "AuditEntry_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEntry" ADD CONSTRAINT "AuditEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalTransfer" ADD CONSTRAINT "InternalTransfer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalTransfer" ADD CONSTRAINT "InternalTransfer_fromAccountId_fkey" FOREIGN KEY ("fromAccountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalTransfer" ADD CONSTRAINT "InternalTransfer_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Watchlist" ADD CONSTRAINT "Watchlist_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WatchlistSymbol" ADD CONSTRAINT "WatchlistSymbol_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES "Watchlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantFeature" ADD CONSTRAINT "TenantFeature_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantFeature" ADD CONSTRAINT "TenantFeature_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "Feature"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantFeature" ADD CONSTRAINT "TenantFeature_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginEvent" ADD CONSTRAINT "LoginEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
