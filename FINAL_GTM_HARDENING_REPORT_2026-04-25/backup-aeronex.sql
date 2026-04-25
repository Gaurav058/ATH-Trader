--
-- PostgreSQL database dump
--

\restrict UdeUhx0J02t20N9eZJwRgaIWuwdwBMmoDVkc4Ks8Sk3k9gLDjZ20B8RAtcbwU1d

-- Dumped from database version 16.13
-- Dumped by pg_dump version 18.3

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: AccountGroupPolicy; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AccountGroupPolicy" AS ENUM (
    'TRADE_ENABLED',
    'READ_ONLY',
    'TRADE_DISABLED',
    'MARGIN_ONLY'
);


--
-- Name: AccountStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AccountStatus" AS ENUM (
    'ACTIVE',
    'READ_ONLY',
    'FROZEN',
    'CLOSED'
);


--
-- Name: AccountType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AccountType" AS ENUM (
    'LIVE',
    'DEMO',
    'IB',
    'PAMM',
    'MAM'
);


--
-- Name: AuditSeverity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AuditSeverity" AS ENUM (
    'INFO',
    'WARN',
    'CRIT'
);


--
-- Name: BillingCycle; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."BillingCycle" AS ENUM (
    'MONTHLY',
    'QUARTERLY',
    'ANNUAL'
);


--
-- Name: BridgeKind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."BridgeKind" AS ENUM (
    'FIX_4_4',
    'FIX_5_0',
    'PROPRIETARY',
    'REST'
);


--
-- Name: ComplianceState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ComplianceState" AS ENUM (
    'NOT_CONFIGURED',
    'PARTIAL',
    'CONFIGURED',
    'AT_RISK',
    'ESCALATED'
);


--
-- Name: Environment; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Environment" AS ENUM (
    'PROD',
    'STAGE',
    'DEV'
);


--
-- Name: FeatureCategory; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."FeatureCategory" AS ENUM (
    'TRADING',
    'MONEY',
    'ACCOUNT',
    'COMPLIANCE',
    'SECURITY',
    'PLATFORM'
);


--
-- Name: FeatureState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."FeatureState" AS ENUM (
    'ENABLED',
    'DISABLED',
    'RESTRICTED',
    'HIDDEN'
);


--
-- Name: FeedMode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."FeedMode" AS ENUM (
    'PRIMARY',
    'AGGREGATED',
    'STANDBY',
    'BACKUP'
);


--
-- Name: IncidentSeverity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."IncidentSeverity" AS ENUM (
    'SEV1',
    'SEV2',
    'SEV3',
    'SEV4'
);


--
-- Name: IncidentStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."IncidentStatus" AS ENUM (
    'INVESTIGATING',
    'IDENTIFIED',
    'MITIGATED',
    'RESOLVED'
);


--
-- Name: KycDocumentKind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."KycDocumentKind" AS ENUM (
    'GOVERNMENT_ID',
    'PROOF_OF_ADDRESS',
    'PROOF_OF_FUNDS',
    'SELFIE',
    'OTHER'
);


--
-- Name: KycTier; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."KycTier" AS ENUM (
    'NONE',
    'PENDING',
    'BASIC',
    'FULL',
    'REJECTED'
);


--
-- Name: Lifecycle; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Lifecycle" AS ENUM (
    'DRAFT',
    'ONBOARDING',
    'PROVISIONING',
    'CONFIG_PENDING',
    'QA_REVIEW',
    'READY',
    'LIVE',
    'RESTRICTED',
    'SUSPENDED',
    'EXPIRED',
    'ARCHIVED'
);


--
-- Name: LoginOutcome; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."LoginOutcome" AS ENUM (
    'SUCCESS',
    'BAD_PASSWORD',
    'UNKNOWN_USER',
    'TOTP_REQUIRED',
    'TOTP_FAILED',
    'LOCKED',
    'REALM_MISMATCH'
);


--
-- Name: MoneyOpStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MoneyOpStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELED',
    'SETTLED',
    'FAILED'
);


--
-- Name: PaymentState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentState" AS ENUM (
    'PAID',
    'DUE_SOON',
    'GRACE',
    'OVERDUE',
    'SUSPENSION_RISK',
    'SUSPENDED_BILLING'
);


--
-- Name: Plan; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Plan" AS ENUM (
    'STANDARD',
    'PRO',
    'ENTERPRISE',
    'CUSTOM'
);


--
-- Name: Realm; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Realm" AS ENUM (
    'INFRAOS',
    'BROKER',
    'CLIENT'
);


--
-- Name: Role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Role" AS ENUM (
    'PROVIDER_ADMIN',
    'SUPPORT',
    'SECURITY',
    'BILLING',
    'READ_ONLY',
    'BROKER_ADMIN',
    'BROKER_MANAGER',
    'BROKER_SUPPORT',
    'BROKER_RISK',
    'TRADER'
);


--
-- Name: SecurityEventType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SecurityEventType" AS ENUM (
    'ADMIN_LOGIN_ANOMALY',
    'BRUTE_FORCE',
    'GEO_UNUSUAL',
    'FAILED_2FA',
    'IMPERSONATION',
    'SECRET_EXPIRY',
    'CERT_EXPIRY',
    'PRIVILEGED_ANOMALY'
);


--
-- Name: SecurityState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SecurityState" AS ENUM (
    'SAFE',
    'GUARDED',
    'ELEVATED',
    'HIGH_RISK',
    'CRITICAL'
);


--
-- Name: ServiceState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ServiceState" AS ENUM (
    'RUNNING',
    'DEGRADED',
    'DOWN',
    'FAILOVER_ACTIVE',
    'UNKNOWN'
);


--
-- Name: SymbolGroup; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SymbolGroup" AS ENUM (
    'FX',
    'METALS',
    'INDICES',
    'CRYPTO',
    'COMMODITIES',
    'EQUITY'
);


--
-- Name: SymbolHealth; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SymbolHealth" AS ENUM (
    'HEALTHY',
    'DELAYED',
    'FEED_MISSING',
    'CHART_MISSING',
    'MAPPING_CONFLICT',
    'DISABLED'
);


--
-- Name: TicketPriority; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TicketPriority" AS ENUM (
    'P1',
    'P2',
    'P3',
    'P4'
);


--
-- Name: TicketSla; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TicketSla" AS ENUM (
    'ON_TRACK',
    'DUE_SOON',
    'BREACHED'
);


--
-- Name: TicketStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TicketStatus" AS ENUM (
    'OPEN',
    'ASSIGNED',
    'IN_PROGRESS',
    'WAITING',
    'RESOLVED',
    'APPROVED',
    'DENIED'
);


--
-- Name: TradeSide; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TradeSide" AS ENUM (
    'BUY',
    'SELL'
);


--
-- Name: TradeStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TradeStatus" AS ENUM (
    'OPEN',
    'PENDING',
    'CLOSED',
    'CANCELED',
    'REJECTED'
);


--
-- Name: TransactionKind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TransactionKind" AS ENUM (
    'DEPOSIT',
    'WITHDRAWAL',
    'TRANSFER_IN',
    'TRANSFER_OUT',
    'CREDIT_ADJUSTMENT',
    'BONUS',
    'FEE',
    'TRADE_PNL'
);


--
-- Name: WhiteLabelState; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."WhiteLabelState" AS ENUM (
    'DRAFT',
    'PARTIAL',
    'READY',
    'LIVE'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: Account; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Account" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "clientId" text NOT NULL,
    type public."AccountType" DEFAULT 'LIVE'::public."AccountType" NOT NULL,
    server text DEFAULT 'PROD-01'::text NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    leverage text DEFAULT '1:100'::text NOT NULL,
    status public."AccountStatus" DEFAULT 'ACTIVE'::public."AccountStatus" NOT NULL,
    balance numeric(18,2) DEFAULT 0 NOT NULL,
    equity numeric(18,2) DEFAULT 0 NOT NULL,
    "freeMargin" numeric(18,2) DEFAULT 0 NOT NULL,
    "marginLevel" numeric(10,2),
    restriction text,
    "groupId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: AccountGroup; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AccountGroup" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    name text NOT NULL,
    description text,
    policy public."AccountGroupPolicy" DEFAULT 'TRADE_ENABLED'::public."AccountGroupPolicy" NOT NULL,
    "maxLeverage" text,
    restriction text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: AuditEntry; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AuditEntry" (
    id text NOT NULL,
    at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "actorUserId" text,
    "actorLabel" text NOT NULL,
    role text NOT NULL,
    action text NOT NULL,
    "targetType" text NOT NULL,
    "targetId" text NOT NULL,
    "tenantId" text,
    severity public."AuditSeverity" DEFAULT 'INFO'::public."AuditSeverity" NOT NULL,
    payload jsonb
);


--
-- Name: Client; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Client" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    country text,
    kyc text DEFAULT 'NONE'::text NOT NULL,
    "kycTier" public."KycTier" DEFAULT 'NONE'::public."KycTier" NOT NULL,
    "kycNote" text,
    "kycReviewedAt" timestamp(3) without time zone,
    "kycReviewedBy" text,
    risk public."SecurityState" DEFAULT 'SAFE'::public."SecurityState" NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "maxAccounts" integer DEFAULT 3 NOT NULL
);


--
-- Name: Deposit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Deposit" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "accountId" text NOT NULL,
    amount numeric(18,2) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    method text NOT NULL,
    reference text,
    status public."MoneyOpStatus" DEFAULT 'PENDING'::public."MoneyOpStatus" NOT NULL,
    "submittedBy" text,
    "reviewedBy" text,
    "reviewedAt" timestamp(3) without time zone,
    "rejectReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "proofUrl" text
);


--
-- Name: EmailTemplate; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."EmailTemplate" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    subject text NOT NULL,
    "bodyHtml" text NOT NULL,
    "bodyText" text,
    variables text,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Feature; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Feature" (
    id text NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    description text,
    category public."FeatureCategory" NOT NULL,
    "defaultState" public."FeatureState" DEFAULT 'DISABLED'::public."FeatureState" NOT NULL,
    dangerous boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: FeedProvider; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."FeedProvider" (
    id text NOT NULL,
    name text NOT NULL,
    mode public."FeedMode" DEFAULT 'PRIMARY'::public."FeedMode" NOT NULL,
    "latencyMs" integer DEFAULT 0 NOT NULL,
    "uptimePct" numeric(6,3) DEFAULT 0 NOT NULL,
    "tickDelayMs" integer DEFAULT 0 NOT NULL,
    symbols integer DEFAULT 0 NOT NULL,
    state public."ServiceState" DEFAULT 'RUNNING'::public."ServiceState" NOT NULL,
    "qualityScore" integer DEFAULT 0 NOT NULL,
    "capabilityFlags" jsonb,
    "credentialRef" text,
    "credentialUpdatedAt" timestamp(3) without time zone,
    enabled boolean DEFAULT true NOT NULL,
    "lastConnectionTestAt" timestamp(3) without time zone,
    "lastConnectionTestDetail" text,
    "lastConnectionTestStatus" text,
    "providerKey" text,
    "runtimeConfig" jsonb
);


--
-- Name: Incident; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Incident" (
    id text NOT NULL,
    title text NOT NULL,
    service text NOT NULL,
    severity public."IncidentSeverity" DEFAULT 'SEV3'::public."IncidentSeverity" NOT NULL,
    status public."IncidentStatus" DEFAULT 'INVESTIGATING'::public."IncidentStatus" NOT NULL,
    "startedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "resolvedAt" timestamp(3) without time zone,
    "tenantsImpacted" integer DEFAULT 0 NOT NULL
);


--
-- Name: InternalTransfer; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."InternalTransfer" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "fromAccountId" text NOT NULL,
    "toAccountId" text NOT NULL,
    amount numeric(18,2) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    status public."MoneyOpStatus" DEFAULT 'PENDING'::public."MoneyOpStatus" NOT NULL,
    "submittedBy" text,
    "reviewedBy" text,
    "reviewedAt" timestamp(3) without time zone,
    "rejectReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Invoice; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Invoice" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    period text NOT NULL,
    amount numeric(14,2) NOT NULL,
    payment public."PaymentState" DEFAULT 'PAID'::public."PaymentState" NOT NULL,
    "dueAt" timestamp(3) without time zone NOT NULL,
    "paidAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: KycSubmission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."KycSubmission" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "clientId" text NOT NULL,
    "tierRequested" public."KycTier" NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    "reviewerNote" text,
    "reviewedAt" timestamp(3) without time zone,
    "reviewedBy" text,
    documents jsonb NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: LiquidityProvider; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."LiquidityProvider" (
    id text NOT NULL,
    name text NOT NULL,
    region text NOT NULL,
    environment public."Environment" DEFAULT 'PROD'::public."Environment" NOT NULL,
    bridge public."BridgeKind" DEFAULT 'FIX_4_4'::public."BridgeKind" NOT NULL,
    state public."ServiceState" DEFAULT 'RUNNING'::public."ServiceState" NOT NULL,
    "avgSpread" numeric(8,2) DEFAULT 0 NOT NULL,
    "rejectRate" numeric(6,2) DEFAULT 0 NOT NULL,
    "slippageBps" numeric(6,2) DEFAULT 0 NOT NULL,
    "routePolicies" integer DEFAULT 0 NOT NULL
);


--
-- Name: LoginEvent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."LoginEvent" (
    id text NOT NULL,
    "userId" text,
    email text NOT NULL,
    realm public."Realm",
    outcome public."LoginOutcome" NOT NULL,
    ip text,
    "userAgent" text,
    "geoHint" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Notice; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Notice" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    severity text DEFAULT 'INFO'::text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    "publishedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: PspConfig; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PspConfig" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "pspCode" text NOT NULL,
    name text NOT NULL,
    provider text NOT NULL,
    category text NOT NULL,
    "connectionType" text DEFAULT 'API'::text NOT NULL,
    status text DEFAULT 'INACTIVE'::text NOT NULL,
    "apiKeyEnc" text,
    "webhookUrl" text,
    enabled boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Quote; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Quote" (
    symbol text NOT NULL,
    bid numeric(14,5) NOT NULL,
    ask numeric(14,5) NOT NULL,
    last numeric(14,5) NOT NULL,
    "dailyHigh" numeric(14,5),
    "dailyLow" numeric(14,5),
    "changePct" numeric(8,4) DEFAULT 0 NOT NULL,
    volume24h numeric(18,2) DEFAULT 0 NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: SecurityEvent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SecurityEvent" (
    id text NOT NULL,
    at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    type public."SecurityEventType" NOT NULL,
    actor text NOT NULL,
    source text NOT NULL,
    severity public."SecurityState" NOT NULL,
    resolved boolean DEFAULT false NOT NULL
);


--
-- Name: Session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Session" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "sessionToken" text NOT NULL,
    expires timestamp(3) without time zone NOT NULL,
    ip text,
    "userAgent" text
);


--
-- Name: SmtpConfig; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SmtpConfig" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    host text NOT NULL,
    port integer DEFAULT 587 NOT NULL,
    username text NOT NULL,
    "passwordEnc" text NOT NULL,
    "fromEmail" text NOT NULL,
    "fromName" text NOT NULL,
    encryption text DEFAULT 'TLS'::text NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: SubscriptionPlan; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SubscriptionPlan" (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    "monthlyPrice" numeric(14,2) NOT NULL,
    features jsonb,
    "isActive" boolean DEFAULT true NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: SupportTicket; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SupportTicket" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    category text NOT NULL,
    module text NOT NULL,
    priority public."TicketPriority" DEFAULT 'P3'::public."TicketPriority" NOT NULL,
    severity text DEFAULT 'MED'::text NOT NULL,
    status public."TicketStatus" DEFAULT 'OPEN'::public."TicketStatus" NOT NULL,
    assignee text,
    sla public."TicketSla" DEFAULT 'ON_TRACK'::public."TicketSla" NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "firstResponseDue" timestamp(3) without time zone,
    "resolutionDue" timestamp(3) without time zone,
    "clientId" text,
    "denyReason" text,
    description text DEFAULT ''::text NOT NULL,
    "requestPayload" jsonb,
    "resolvedAt" timestamp(3) without time zone,
    "resolvedBy" text,
    "responsePayload" jsonb,
    subject text DEFAULT ''::text NOT NULL,
    "submittedBy" text,
    "submitterEmail" text
);


--
-- Name: SymbolMaster; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SymbolMaster" (
    code text NOT NULL,
    description text NOT NULL,
    "group" public."SymbolGroup" NOT NULL,
    "pipSize" numeric(14,8) NOT NULL,
    "contractSize" integer NOT NULL,
    digits integer NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    "tenantsMapped" integer DEFAULT 0 NOT NULL,
    health public."SymbolHealth" DEFAULT 'HEALTHY'::public."SymbolHealth" NOT NULL
);


--
-- Name: SystemConfig; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SystemConfig" (
    id text NOT NULL,
    "tenantId" text,
    tier text NOT NULL,
    key text NOT NULL,
    value text NOT NULL,
    region text,
    environment text,
    "expiresAt" timestamp(3) without time zone,
    "updatedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Tenant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Tenant" (
    id text NOT NULL,
    name text NOT NULL,
    "legalEntity" text NOT NULL,
    region text NOT NULL,
    "primaryDomain" text,
    environment public."Environment" DEFAULT 'PROD'::public."Environment" NOT NULL,
    lifecycle public."Lifecycle" DEFAULT 'DRAFT'::public."Lifecycle" NOT NULL,
    launch text DEFAULT 'PLANNED'::text NOT NULL,
    plan public."Plan" DEFAULT 'STANDARD'::public."Plan" NOT NULL,
    payment public."PaymentState" DEFAULT 'PAID'::public."PaymentState" NOT NULL,
    "billingCycle" public."BillingCycle" DEFAULT 'MONTHLY'::public."BillingCycle" NOT NULL,
    "nextRenewal" timestamp(3) without time zone,
    outstanding numeric(14,2) DEFAULT 0 NOT NULL,
    compliance public."ComplianceState" DEFAULT 'NOT_CONFIGURED'::public."ComplianceState" NOT NULL,
    kyc text DEFAULT 'NONE'::text NOT NULL,
    security public."SecurityState" DEFAULT 'SAFE'::public."SecurityState" NOT NULL,
    "criticalAlerts" integer DEFAULT 0 NOT NULL,
    "modulesActive" integer DEFAULT 0 NOT NULL,
    feed public."ServiceState" DEFAULT 'RUNNING'::public."ServiceState" NOT NULL,
    integrations integer DEFAULT 0 NOT NULL,
    "whiteLabel" public."WhiteLabelState" DEFAULT 'DRAFT'::public."WhiteLabelState" NOT NULL,
    "ownerUserId" text,
    "supportEngineer" text,
    "lastUpdatedBy" text,
    "lastActivity" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "marginCallLevel" integer DEFAULT 80 NOT NULL,
    "stopOutLevel" integer DEFAULT 50 NOT NULL,
    "autoLiquidate" boolean DEFAULT false NOT NULL,
    "autoFreezeOnBreach" boolean DEFAULT true NOT NULL,
    "riskNotes" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "traderAgreementVersion" integer
);


--
-- Name: TenantBranding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TenantBranding" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    name text NOT NULL,
    subtitle text DEFAULT 'Trading Terminal'::text NOT NULL,
    "primary" text DEFAULT '#3b82f6'::text NOT NULL,
    domain text,
    wordmark text,
    "logoUrl" text,
    "faviconUrl" text,
    "cssVariables" text,
    preset text DEFAULT 'DARK'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: TenantFeature; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TenantFeature" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "featureId" text NOT NULL,
    state public."FeatureState" NOT NULL,
    notes text,
    "updatedById" text,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TenantFeedBinding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TenantFeedBinding" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "providerId" text NOT NULL,
    override text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    environment public."Environment" DEFAULT 'PROD'::public."Environment" NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    "overridePolicy" text
);


--
-- Name: TenantLPBinding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TenantLPBinding" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "lpId" text NOT NULL,
    "routePolicy" text DEFAULT 'A-Book Pass-through'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Trade; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Trade" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "accountId" text NOT NULL,
    symbol text NOT NULL,
    side public."TradeSide" NOT NULL,
    volume numeric(12,2) NOT NULL,
    "openPrice" numeric(14,5) NOT NULL,
    sl numeric(14,5),
    tp numeric(14,5),
    pnl numeric(18,2) DEFAULT 0 NOT NULL,
    status public."TradeStatus" DEFAULT 'OPEN'::public."TradeStatus" NOT NULL,
    "openedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "closedAt" timestamp(3) without time zone,
    lp text,
    "closePrice" numeric(14,5)
);


--
-- Name: Transaction; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Transaction" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "accountId" text NOT NULL,
    kind public."TransactionKind" NOT NULL,
    amount numeric(18,2) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    "balanceAfter" numeric(18,2) NOT NULL,
    "refType" text,
    "refId" text,
    description text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: User; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."User" (
    id text NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    "passwordHash" text NOT NULL,
    realm public."Realm" NOT NULL,
    role public."Role" NOT NULL,
    "tenantId" text,
    "clientAccountId" text,
    "twoFactorEnabled" boolean DEFAULT false NOT NULL,
    "twoFactorSecret" text,
    "twoFactorPending" text,
    "twoFactorEnrolledAt" timestamp(3) without time zone,
    "lastLoginAt" timestamp(3) without time zone,
    "lastLoginIp" text,
    "lastLoginUa" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "mustChangePassword" boolean DEFAULT false NOT NULL,
    "agreementSigned" boolean DEFAULT false NOT NULL,
    "notificationPreferences" jsonb,
    preferences jsonb,
    "termsAcceptedAt" timestamp(3) without time zone,
    "acceptedTraderAgreementVersion" integer
);


--
-- Name: Watchlist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Watchlist" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "ownerUserId" text NOT NULL,
    name text DEFAULT 'Default'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: WatchlistSymbol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."WatchlistSymbol" (
    id text NOT NULL,
    "watchlistId" text NOT NULL,
    symbol text NOT NULL,
    "addedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Withdrawal; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Withdrawal" (
    id text NOT NULL,
    "tenantId" text NOT NULL,
    "accountId" text NOT NULL,
    amount numeric(18,2) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    method text NOT NULL,
    destination text NOT NULL,
    status public."MoneyOpStatus" DEFAULT 'PENDING'::public."MoneyOpStatus" NOT NULL,
    "submittedBy" text,
    "reviewedBy" text,
    "reviewedAt" timestamp(3) without time zone,
    "rejectReason" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


--
-- Data for Name: Account; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Account" (id, "tenantId", "clientId", type, server, currency, leverage, status, balance, equity, "freeMargin", "marginLevel", restriction, "groupId", "createdAt", "updatedAt") FROM stdin;
ACC-100045	BRK-1001	cmo0l391n000t11k0p3no3srj	LIVE	PROD-01	USD	1:200	ACTIVE	0.00	0.00	0.00	\N	\N	\N	2026-04-15 21:50:09.816	2026-04-24 21:43:22.267
ACC-GPTKMY	BRK-1001	cmo0l391n000t11k0p3no3srj	LIVE	PROD-01	USD	1:100	ACTIVE	0.00	0.00	0.00	\N	\N	\N	2026-04-18 14:18:21.119	2026-04-24 21:43:22.289
ACC-PJ4BBW	BRK-1001	cmo0l391n000t11k0p3no3srj	LIVE	PROD-01	USD	1:200	ACTIVE	0.00	0.00	0.00	\N	\N	\N	2026-04-18 19:51:21.458	2026-04-24 21:43:22.293
\.


--
-- Data for Name: AccountGroup; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."AccountGroup" (id, "tenantId", name, description, policy, "maxLeverage", restriction, "createdAt", "updatedAt") FROM stdin;
cmo4zq5qg005miisj0km1i18t	BRK-1001	Updated Audit Group	\N	TRADE_ENABLED	\N	\N	2026-04-18 23:50:57.928	2026-04-18 23:59:33.222
cmo5034ku001s7evvjxpfj5fp	BRK-1001	Test Group	\N	TRADE_ENABLED	\N	\N	2026-04-19 00:01:02.958	2026-04-19 00:01:02.958
cmo5034ng001w7evv3ic9vo7n	BRK-1001	Updated-1776557079579	\N	TRADE_ENABLED	1:500	\N	2026-04-19 00:01:03.053	2026-04-19 00:04:39.635
cmo508xtm005v7evvteeqbhn7	BRK-1001	Audit Test Group 1776557134099	\N	TRADE_ENABLED	1:500	\N	2026-04-19 00:05:34.139	2026-04-19 00:05:34.139
cmo506ub700347evv5znw7rf1	BRK-1001	Updated Group 1776557134160	\N	TRADE_ENABLED	1:500	\N	2026-04-19 00:03:56.276	2026-04-19 00:05:34.211
\.


--
-- Data for Name: AuditEntry; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."AuditEntry" (id, at, "actorUserId", "actorLabel", role, action, "targetType", "targetId", "tenantId", severity, payload) FROM stdin;
\.


--
-- Data for Name: Client; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Client" (id, "tenantId", code, name, email, country, kyc, "kycTier", "kycNote", "kycReviewedAt", "kycReviewedBy", risk, status, "createdAt", "updatedAt", "maxAccounts") FROM stdin;
cmo5magwx000212i0g9igogg0	BRK-1001	CL-0002	Test User	testuser_1776594155832@test.com	United Arab Emirates	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-19 10:22:37.088	2026-04-19 10:22:37.088	3
cmo5mbgeu00027ssynyb1mru3	BRK-1001	CL-0003	Test User	testuser_1776594202406@test.com	United Arab Emirates	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-19 10:23:23.094	2026-04-19 10:23:23.094	3
cmo5mchir0002ljd8fn8jnz28	BRK-1001	CL-0004	Test RegUser	testuser_1776594250668@test.com	United Arab Emirates	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-19 10:24:11.188	2026-04-19 10:24:11.188	3
cmo5xi7p60002hyl7cpl24m0s	BRK-1001	CL-0005	jhon doe	jhon@example.com	United Arab Emirates	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-19 15:36:34.169	2026-04-19 15:36:34.169	3
cmo5y7u0x000gq6i7zjfa9m9s	BRK-1001	CL-0006	QA Runtime	qa.20260419195629@example.com	AE	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-19 15:56:29.506	2026-04-19 15:56:29.506	3
cmo0l391n000t11k0p3no3srj	BRK-1001	CL-0001	A. Trader	trader@example.com	AE	PENDING	PENDING	\N	\N	\N	SAFE	ACTIVE	2026-04-15 21:50:09.803	2026-04-19 15:56:29.802	3
cmo6j4a7v001311vylj1sed4o	BRK-1001	CL-0007	Test QAUser	qa-test-88461@example.com	AE	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-20 01:41:35.803	2026-04-20 01:41:35.803	3
cmo7nvj5j000gcgqyuqxvd46o	BRK-1001	CL-0008	raj raj	raj@gmail.com	India	NONE	NONE	\N	\N	\N	SAFE	ACTIVE	2026-04-20 20:42:31.733	2026-04-20 20:42:31.733	3
\.


--
-- Data for Name: Deposit; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Deposit" (id, "tenantId", "accountId", amount, currency, method, reference, status, "submittedBy", "reviewedBy", "reviewedAt", "rejectReason", "createdAt", "updatedAt", "proofUrl") FROM stdin;
\.


--
-- Data for Name: EmailTemplate; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."EmailTemplate" (id, "tenantId", code, name, subject, "bodyHtml", "bodyText", variables, "isActive", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Feature; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Feature" (id, key, name, description, category, "defaultState", dangerous, "createdAt", "updatedAt") FROM stdin;
cmo1qnceq00042evcd2wpf894	COPY_TRADING	Copy Trading	\N	TRADING	DISABLED	f	2026-04-16 17:13:31.538	2026-04-19 00:05:36.064
cmo1qncf100052evcajnn8q4h	PAMM_MAM	PAMM / MAM	\N	TRADING	DISABLED	f	2026-04-16 17:13:31.55	2026-04-19 00:05:36.072
cmo1qncf300062evctg67ctx4	HEDGING	Hedging	\N	TRADING	ENABLED	f	2026-04-16 17:13:31.552	2026-04-19 00:05:36.077
cmo1qncf500072evc3gehjn12	WEEKEND_TRADING	Weekend Trading	\N	TRADING	DISABLED	f	2026-04-16 17:13:31.553	2026-04-19 00:05:36.082
cmo1qncf700082evcnt3oc2g7	CRYPTO_DEPOSITS	Crypto Deposits	\N	MONEY	DISABLED	f	2026-04-16 17:13:31.555	2026-04-19 00:05:36.085
cmo1qncf900092evcg1lnzz01	CARD_DEPOSITS	Card Deposits	\N	MONEY	ENABLED	f	2026-04-16 17:13:31.557	2026-04-19 00:05:36.088
cmo1qncfb000a2evcgrxdf2rb	CREDIT_BONUS	Credit / Bonus	\N	MONEY	DISABLED	t	2026-04-16 17:13:31.56	2026-04-19 00:05:36.091
cmo1qncfe000b2evctj2a1c0p	SELF_SERVE_2FA	Self-Serve 2FA	\N	SECURITY	DISABLED	f	2026-04-16 17:13:31.562	2026-04-19 00:05:36.095
cmo1qncfg000c2evcaldmmd91	SELF_SERVE_LEVERAGE	Self-Serve Leverage	\N	ACCOUNT	DISABLED	t	2026-04-16 17:13:31.565	2026-04-19 00:05:36.098
cmo1qncfi000d2evcz8z107e6	WITHDRAWALS	Withdrawals	\N	MONEY	ENABLED	f	2026-04-16 17:13:31.567	2026-04-19 00:05:36.101
cmo1qncfk000e2evc31q81jae	AI_INTENT	AI Trade Intent Parser	\N	PLATFORM	ENABLED	f	2026-04-16 17:13:31.569	2026-04-19 00:05:36.104
cmo1qncfm000f2evctsdhoes7	AI_ANOMALY	AI Anomaly Detect	\N	PLATFORM	ENABLED	f	2026-04-16 17:13:31.571	2026-04-19 00:05:36.107
\.


--
-- Data for Name: FeedProvider; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."FeedProvider" (id, name, mode, "latencyMs", "uptimePct", "tickDelayMs", symbols, state, "qualityScore", "capabilityFlags", "credentialRef", "credentialUpdatedAt", enabled, "lastConnectionTestAt", "lastConnectionTestDetail", "lastConnectionTestStatus", "providerKey", "runtimeConfig") FROM stdin;
FP-TD1	Twelve Data	PRIMARY	0	0.000	0	0	RUNNING	0	["QUOTES", "SYMBOLS", "HISTORY"]	env:TWELVE_DATA_API_KEY	\N	t	\N	\N	\N	twelve-data	{"probeSymbol": "EURUSD", "searchLimit": 10, "requestTimeoutMs": 8000}
FP-001	OneZero Feed Core	STANDBY	0	0.000	0	0	UNKNOWN	0	\N	\N	\N	t	\N	\N	\N	internal-simulated	\N
FP-002	PrimeXM Stream	STANDBY	0	0.000	0	0	UNKNOWN	0	\N	\N	\N	t	\N	\N	\N	internal-simulated	\N
FP-004	Cboe FX Cold	STANDBY	0	0.000	0	0	UNKNOWN	0	\N	\N	\N	t	\N	\N	\N	internal-simulated	\N
FP-003	Integral OCX Backup	STANDBY	0	0.000	0	0	UNKNOWN	0	\N	\N	\N	t	\N	\N	\N	internal-simulated	\N
FP-005	Barchart Reference	STANDBY	0	0.000	0	0	UNKNOWN	0	\N	\N	\N	t	\N	\N	\N	internal-simulated	\N
\.


--
-- Data for Name: Incident; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Incident" (id, title, service, severity, status, "startedAt", "resolvedAt", "tenantsImpacted") FROM stdin;
\.


--
-- Data for Name: InternalTransfer; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."InternalTransfer" (id, "tenantId", "fromAccountId", "toAccountId", amount, currency, status, "submittedBy", "reviewedBy", "reviewedAt", "rejectReason", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Invoice; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Invoice" (id, "tenantId", period, amount, payment, "dueAt", "paidAt", "createdAt") FROM stdin;
\.


--
-- Data for Name: KycSubmission; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."KycSubmission" (id, "tenantId", "clientId", "tierRequested", status, "reviewerNote", "reviewedAt", "reviewedBy", documents, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: LiquidityProvider; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."LiquidityProvider" (id, name, region, environment, bridge, state, "avgSpread", "rejectRate", "slippageBps", "routePolicies") FROM stdin;
LP-01	FXMarketNet Prime	Global	PROD	FIX_4_4	RUNNING	0.32	0.80	2.10	4
LP-02	PrimeFX Liquidity	EU	PROD	FIX_5_0	RUNNING	0.28	0.60	1.80	3
LP-03	CoreDepth Aggregator	APAC	PROD	PROPRIETARY	DEGRADED	0.41	1.40	3.20	2
LP-04	TrueEight Execution	MEA	STAGE	FIX_4_4	RUNNING	0.36	0.90	2.40	2
LP-05	Harbor REST Gateway	LATAM	PROD	REST	FAILOVER_ACTIVE	0.52	1.90	4.00	1
LP-09	twelve feed provider	Global	PROD	FIX_4_4	RUNNING	0.00	0.00	0.00	0
\.


--
-- Data for Name: LoginEvent; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."LoginEvent" (id, "userId", email, realm, outcome, ip, "userAgent", "geoHint", "createdAt") FROM stdin;
cmodfv42v00012i92u8ir2wua	cmo0l3914000n11k0mu1f4yp7	admin@halcyonfx.com	BROKER	BAD_PASSWORD	::1	node	local	2026-04-24 21:44:52.311
cmodfv43900032i920j5ry1f1	cmo0l390c000h11k033kap6c5	admin@aeronex.io	INFRAOS	BAD_PASSWORD	::1	node	local	2026-04-24 21:44:52.341
cmodfv45p00052i920u9g4d3e	cmo0l391g000r11k08z3le2zm	trader@example.com	CLIENT	BAD_PASSWORD	::1	node	local	2026-04-24 21:44:52.342
cmodfwuth00072i921mo4ih80	cmo0l3914000n11k0mu1f4yp7	admin@halcyonfx.com	BROKER	SUCCESS	::1	node	local	2026-04-24 21:46:13.637
cmodfwuyn00092i92wnfj2fa2	cmo0l390c000h11k033kap6c5	admin@aeronex.io	INFRAOS	SUCCESS	::1	node	local	2026-04-24 21:46:13.823
cmodfwuyo000b2i92ffdz3u78	cmo0l391g000r11k08z3le2zm	trader@example.com	CLIENT	BAD_PASSWORD	::1	node	local	2026-04-24 21:46:13.824
cmodfxzug000d2i92z5mjod59	cmo0l3914000n11k0mu1f4yp7	admin@halcyonfx.com	BROKER	SUCCESS	::1	node	local	2026-04-24 21:47:06.808
cmodfxzzy000f2i92dp4zupnl	cmo0l390c000h11k033kap6c5	admin@aeronex.io	INFRAOS	SUCCESS	::1	node	local	2026-04-24 21:47:07.006
cmodfy003000h2i923t33vqg0	cmo0l391g000r11k08z3le2zm	trader@example.com	CLIENT	SUCCESS	::1	node	local	2026-04-24 21:47:07.011
\.


--
-- Data for Name: Notice; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Notice" (id, "tenantId", severity, title, body, "publishedAt") FROM stdin;
\.


--
-- Data for Name: PspConfig; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PspConfig" (id, "tenantId", "pspCode", name, provider, category, "connectionType", status, "apiKeyEnc", "webhookUrl", enabled, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Quote; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Quote" (symbol, bid, ask, last, "dailyHigh", "dailyLow", "changePct", volume24h, "updatedAt") FROM stdin;
\.


--
-- Data for Name: SecurityEvent; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SecurityEvent" (id, at, type, actor, source, severity, resolved) FROM stdin;
\.


--
-- Data for Name: Session; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Session" (id, "userId", "sessionToken", expires, ip, "userAgent") FROM stdin;
\.


--
-- Data for Name: SmtpConfig; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SmtpConfig" (id, "tenantId", host, port, username, "passwordEnc", "fromEmail", "fromName", encryption, verified, "createdAt", "updatedAt") FROM stdin;
cmo5yatzw000pxgi6xvjvx8t4	BRK-1001	smtp.example.com	587	qa-user	7a06a3822d191915aeca8e8e1fc1b13d:40c214459c06ce47d433624dbbd61c70	noreply@example.com	AeroNex QA	TLS	f	2026-04-19 15:58:49.436	2026-04-19 15:58:49.436
\.


--
-- Data for Name: SubscriptionPlan; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SubscriptionPlan" (id, code, name, "monthlyPrice", features, "isActive", "sortOrder", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: SupportTicket; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SupportTicket" (id, "tenantId", category, module, priority, severity, status, assignee, sla, "createdAt", "firstResponseDue", "resolutionDue", "clientId", "denyReason", description, "requestPayload", "resolvedAt", "resolvedBy", "responsePayload", subject, "submittedBy", "submitterEmail") FROM stdin;
\.


--
-- Data for Name: SymbolMaster; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SymbolMaster" (code, description, "group", "pipSize", "contractSize", digits, status, "tenantsMapped", health) FROM stdin;
EURUSD	Euro vs US Dollar	FX	0.00010000	100000	5	ACTIVE	7	HEALTHY
GBPUSD	Pound vs US Dollar	FX	0.00010000	100000	5	ACTIVE	7	HEALTHY
USDJPY	US Dollar vs Yen	FX	0.01000000	100000	3	ACTIVE	7	DELAYED
XAUUSD	Gold Spot	METALS	0.01000000	100	2	ACTIVE	7	HEALTHY
US30	Dow Jones 30	INDICES	0.10000000	1	1	ACTIVE	6	HEALTHY
NAS100	Nasdaq 100	INDICES	0.10000000	1	1	ACTIVE	6	HEALTHY
BTCUSD	Bitcoin vs USD	CRYPTO	0.01000000	1	2	ACTIVE	4	DELAYED
ETHUSD	Ether vs USD	CRYPTO	0.01000000	1	2	ACTIVE	4	HEALTHY
WTI	WTI Crude Oil	COMMODITIES	0.01000000	1000	2	ACTIVE	3	FEED_MISSING
XAGUSD	Silver Spot	METALS	0.00100000	5000	3	ACTIVE	5	MAPPING_CONFLICT
AUDNZD	AUD vs NZD	FX	0.00010000	100000	5	ACTIVE	0	HEALTHY
GBOCAD	GBPCAD	FX	0.00010000	100000	5	ACTIVE	0	HEALTHY
AUDJPY	AUD vs JPY	FX	0.00010000	100000	5	ACTIVE	0	HEALTHY
AUDITX	Audit Test Symbol	FX	0.00010000	100000	5	ACTIVE	0	HEALTHY
HACK	hack	FX	0.01000000	1	2	ACTIVE	0	HEALTHY
SIGNTEST	Sign-off test	FX	0.00010000	100000	5	ACTIVE	0	HEALTHY
US500	S&P 500	INDICES	0.10000000	1	1	ACTIVE	0	HEALTHY
\.


--
-- Data for Name: SystemConfig; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SystemConfig" (id, "tenantId", tier, key, value, region, environment, "expiresAt", "updatedById", "createdAt", "updatedAt") FROM stdin;
cmo5fcgrh00008npyqfacap2m	\N	GLOBAL	TEST_KEY	updated_after_restart	\N	\N	\N	cmo0l390c000h11k033kap6c5	2026-04-19 07:08:12.893	2026-04-19 07:29:26.137
cmo5gv547000mliajq58q7hwe	\N	GLOBAL	ATH_TEST_KEY	ath-audit-pass	\N	\N	\N	cmo0l390c000h11k033kap6c5	2026-04-19 07:50:43.88	2026-04-19 07:50:43.88
cmo5kuzyt0008xb90hdxkwqbc	\N	GLOBAL	CLEANUP_TEST	post-cleanup-ok	\N	\N	\N	cmo0l390c000h11k033kap6c5	2026-04-19 09:42:35.669	2026-04-19 09:42:46.439
\.


--
-- Data for Name: Tenant; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Tenant" (id, name, "legalEntity", region, "primaryDomain", environment, lifecycle, launch, plan, payment, "billingCycle", "nextRenewal", outstanding, compliance, kyc, security, "criticalAlerts", "modulesActive", feed, integrations, "whiteLabel", "ownerUserId", "supportEngineer", "lastUpdatedBy", "lastActivity", "marginCallLevel", "stopOutLevel", "autoLiquidate", "autoFreezeOnBreach", "riskNotes", "createdAt", "updatedAt", "traderAgreementVersion") FROM stdin;
BRK-1001	Halcyon Markets	Halcyon Markets Ltd (SC)	MEA	trade.halcyonfx.com	PROD	LIVE	PLANNED	ENTERPRISE	PAID	ANNUAL	\N	0.00	CONFIGURED	NONE	SAFE	0	0	FAILOVER_ACTIVE	0	LIVE	\N	\N	cmo0l390c000h11k033kap6c5	2026-04-21 13:15:11.459	100	50	t	t	\N	2026-04-15 21:50:09.658	2026-04-22 01:35:45.494	\N
\.


--
-- Data for Name: TenantBranding; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TenantBranding" (id, "tenantId", name, subtitle, "primary", domain, wordmark, "logoUrl", "faviconUrl", "cssVariables", preset, "createdAt", "updatedAt") FROM stdin;
cmo5yatx4000lxgi6jxa0dm6i	BRK-1001	Halcyon QA 20260419195849	Trading Terminal	#2563eb	qa.local	\N	\N	\N	\N	DARK	2026-04-19 15:58:49.337	2026-04-19 15:58:49.337
\.


--
-- Data for Name: TenantFeature; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TenantFeature" (id, "tenantId", "featureId", state, notes, "updatedById", "updatedAt", "createdAt") FROM stdin;
cmo3isf7c000tiisjh0yhxtp4	BRK-1001	cmo1qnceq00042evcd2wpf894	DISABLED	\N	\N	2026-04-17 23:09:12.043	2026-04-17 23:09:03.864
cmo3ism8n001hiisjofytv7tb	BRK-1001	cmo1qncf300062evctg67ctx4	ENABLED	\N	\N	2026-04-17 23:09:14.374	2026-04-17 23:09:12.983
cmo3isofl001tiisjtlgd8v57	BRK-1001	cmo1qncf100052evcajnn8q4h	DISABLED	\N	\N	2026-04-17 23:09:17.042	2026-04-17 23:09:15.826
cmo3isq9o0021iisj6ufr4yey	BRK-1001	cmo1qncf500072evc3gehjn12	DISABLED	\N	\N	2026-04-17 23:09:19.236	2026-04-17 23:09:18.205
cmo8mufup000xdz2hvcrrc5g2	BRK-1001	cmo1qncfg000c2evcaldmmd91	HIDDEN	\N	cmo0l390c000h11k033kap6c5	2026-04-21 13:01:27.361	2026-04-21 13:01:27.361
\.


--
-- Data for Name: TenantFeedBinding; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TenantFeedBinding" (id, "tenantId", "providerId", override, "createdAt", environment, "isDefault", "overridePolicy") FROM stdin;
cmob6orqq0001sixkhyylygke	BRK-1001	FP-TD1	\N	2026-04-23 07:52:27.505	PROD	t	tenant-default
\.


--
-- Data for Name: TenantLPBinding; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TenantLPBinding" (id, "tenantId", "lpId", "routePolicy", "createdAt") FROM stdin;
cmo0l38zu000911k0td77fggz	BRK-1001	LP-01	A-Book Pass-through	2026-04-15 21:50:09.738
\.


--
-- Data for Name: Trade; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Trade" (id, "tenantId", "accountId", symbol, side, volume, "openPrice", sl, tp, pnl, status, "openedAt", "closedAt", lp, "closePrice") FROM stdin;
\.


--
-- Data for Name: Transaction; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Transaction" (id, "tenantId", "accountId", kind, amount, currency, "balanceAfter", "refType", "refId", description, "createdAt") FROM stdin;
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."User" (id, email, name, "passwordHash", realm, role, "tenantId", "clientAccountId", "twoFactorEnabled", "twoFactorSecret", "twoFactorPending", "twoFactorEnrolledAt", "lastLoginAt", "lastLoginIp", "lastLoginUa", "createdAt", "updatedAt", "mustChangePassword", "agreementSigned", "notificationPreferences", preferences, "termsAcceptedAt", "acceptedTraderAgreementVersion") FROM stdin;
cmo5xi7py0004hyl71sgwr1qg	jhon@example.com	jhon doe	$2a$10$C.ETgxlUHdBoWuEywe91LuZC4qN.beBZgBS.CyoHdHjnRBjwfkdeu	CLIENT	TRADER	BRK-1001	\N	f	\N	\N	\N	2026-04-24 20:12:06.86	::ffff:127.0.0.1	node	2026-04-19 15:36:34.198	2026-04-24 21:46:47.625	f	f	\N	\N	2026-04-19 15:36:34.195	\N
cmo7nvj5v000icgqy3k7t7r60	raj@gmail.com	raj raj	$2a$10$LugAm1gMbP2xLfOY8hmoKOOqDPJIOaWbUGeSNPEo5vOYIuzyiowmG	CLIENT	TRADER	BRK-1001	\N	f	\N	\N	\N	2026-04-24 20:12:07.103	::ffff:127.0.0.1	node	2026-04-20 20:42:31.746	2026-04-24 21:46:47.833	f	f	\N	\N	2026-04-20 20:42:31.742	\N
cmo0l391a000p11k0u8bavbfb	manager@halcyonfx.com	H. Manager	$2a$10$OAk3buHX3zOE8NtFTQsi4.v8T5kEoNy.Q/rIBv3MxJiI4TEPpATKO	BROKER	BROKER_MANAGER	BRK-1001	\N	f	\N	\N	\N	2026-04-24 20:36:24.513	::1	node	2026-04-15 21:50:09.79	2026-04-24 21:46:48.265	f	f	\N	\N	\N	\N
cmo0l390x000l11k041zjnqfl	security@aeronex.io	V. Okafor	$2a$10$9Wvx3lbvbyV9a.ywSMWze.AHyOLOozhtb.gsN0C/z2SrQVFw1ettC	INFRAOS	SECURITY	\N	\N	f	\N	\N	\N	2026-04-24 20:36:25.079	::1	node	2026-04-15 21:50:09.777	2026-04-24 21:46:48.679	f	f	\N	\N	\N	\N
cmo0l390q000j11k0xwvw8606	support@aeronex.io	R. Kaur	$2a$10$3mDXe/XI4zTugh49/Re.5OcRN.lS270vYm.PWeS1NcVYhSb/WSHjm	INFRAOS	SUPPORT	\N	\N	f	\N	\N	\N	2026-04-24 20:36:25.361	::1	node	2026-04-15 21:50:09.771	2026-04-24 21:46:48.883	f	f	\N	\N	\N	\N
cmo0l3914000n11k0mu1f4yp7	admin@halcyonfx.com	H. Admin	$2a$10$zpI4PXqHH277ZcT7d5Ar1uMHtBMFddY4Y7.7Sh6F3TNm/t9XFSmbe	BROKER	BROKER_ADMIN	BRK-1001	\N	f	\N	\N	\N	2026-04-24 21:47:07.004	::1	node	2026-04-15 21:50:09.784	2026-04-24 21:47:07.006	f	f	\N	\N	\N	\N
cmo0l390c000h11k033kap6c5	admin@aeronex.io	N. Osei	$2a$10$4x7XlV42pFeRENPlfTH2leUHu1R8NJRAk.l.XKAHI.1p.Bj6jhFqm	INFRAOS	PROVIDER_ADMIN	\N	\N	f	\N	\N	\N	2026-04-24 21:47:07.009	::1	node	2026-04-15 21:50:09.756	2026-04-24 21:47:07.01	f	f	\N	\N	\N	\N
cmo0l391g000r11k08z3le2zm	trader@example.com	A. Trader	$2a$10$xYy/pfKy1RYnXY5isxCyO.ICfbuzfBGGAmHyDTXr6K37fKGbL7YEe	CLIENT	TRADER	BRK-1001	\N	f	\N	\N	\N	2026-04-24 21:47:07.013	::1	node	2026-04-15 21:50:09.797	2026-04-24 21:47:07.015	f	t	\N	{"qa": "runtime", "theme": "dark"}	\N	\N
\.


--
-- Data for Name: Watchlist; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Watchlist" (id, "tenantId", "ownerUserId", name, "createdAt") FROM stdin;
\.


--
-- Data for Name: WatchlistSymbol; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."WatchlistSymbol" (id, "watchlistId", symbol, "addedAt") FROM stdin;
\.


--
-- Data for Name: Withdrawal; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Withdrawal" (id, "tenantId", "accountId", amount, currency, method, destination, status, "submittedBy", "reviewedBy", "reviewedAt", "rejectReason", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public._prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) FROM stdin;
5c1feb3e-f5d8-4946-b47f-f3986826cabc	f7c6e8bfc32737db74cab11e1d9f156dd0af3bb5739e8d061996dd12cdfe8ff5	2026-04-16 01:49:47.029305+04	20260415214945_init	\N	\N	2026-04-16 01:49:45.738968+04	1
df08311b-dfbc-4739-8c2b-5600a9659411	41eeeb0b40b75f1147e74673611a8cd69be15f4c06ec2d86c8f559e7fb334dca	2026-04-19 11:15:59.976565+04	20260419000000_add_must_change_password		\N	2026-04-19 11:15:59.976565+04	0
0531af2e-3f88-4ca5-ad0a-bd5fe6440eb0	334f8dbaa6a98c844f7fa5ae9d73f35ec01be0fca0e6914e673c0a8d96f601c1	2026-04-19 11:16:01.880138+04	20260419020000_add_platform_config_models		\N	2026-04-19 11:16:01.880138+04	0
79d77c32-533c-4398-89ac-d406dd80d345	fa314c2d6ecf3c80224aeb4ab1e4da4dcf005883b838fafc5f91ef20925882db	2026-04-19 14:16:37.472817+04	20260419030000_add_terms_accepted_at		\N	2026-04-19 14:16:37.472817+04	0
23cf14ff-f329-48d9-997b-798fb9f87f70	9bdc9c6690c77429c97a3b1c6835326bcdc1008c3c79e8a2aebf2e278d4d2a5c	\N	20260420000000_add_close_price_to_trade	A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20260420000000_add_close_price_to_trade\n\nDatabase error code: 42501\n\nDatabase error:\nERROR: must be owner of table Trade\n\nDbError { severity: "ERROR", parsed_severity: Some(Error), code: SqlState(E42501), message: "must be owner of table Trade", detail: None, hint: None, position: None, where_: None, schema: None, table: None, column: None, datatype: None, constraint: None, file: Some("aclchk.c"), line: Some(2952), routine: Some("aclcheck_error") }\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name="20260420000000_add_close_price_to_trade"\n             at schema-engine\\connectors\\sql-schema-connector\\src\\apply_migration.rs:106\n   1: schema_core::commands::apply_migrations::Applying migration\n           with migration_name="20260420000000_add_close_price_to_trade"\n             at schema-engine\\core\\src\\commands\\apply_migrations.rs:91\n   2: schema_core::state::ApplyMigrations\n             at schema-engine\\core\\src\\state.rs:226	2026-04-20 08:37:55.052137+04	2026-04-20 08:34:07.798388+04	0
76f4526a-f975-47f5-8401-99048dc1ae64	9bdc9c6690c77429c97a3b1c6835326bcdc1008c3c79e8a2aebf2e278d4d2a5c	2026-04-20 08:37:55.059529+04	20260420000000_add_close_price_to_trade		\N	2026-04-20 08:37:55.059529+04	0
228f8691-3a66-416f-a327-554bb582b50a	e5ca2b1c947477f50435d6da6c2631af97f2b4be09f386cad117b1a0b0b22bab	\N	20260425042109_trader_agreement_versioning	A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20260425042109_trader_agreement_versioning\n\nDatabase error code: 42601\n\nDatabase error:\nERROR: syntax error at or near "﻿"\n\nPosition:\n[1m  0[0m\n[1m  1[1;31m ﻿-- Trader Agreement Versioning (additive, nullable, no defaults required for backfill)[0m\n\nDbError { severity: "ERROR", parsed_severity: Some(Error), code: SqlState(E42601), message: "syntax error at or near \\"\\u{feff}\\"", detail: None, hint: None, position: Some(Original(1)), where_: None, schema: None, table: None, column: None, datatype: None, constraint: None, file: Some("scan.l"), line: Some(1248), routine: Some("scanner_yyerror") }\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name="20260425042109_trader_agreement_versioning"\n             at schema-engine\\connectors\\sql-schema-connector\\src\\apply_migration.rs:106\n   1: schema_core::commands::apply_migrations::Applying migration\n           with migration_name="20260425042109_trader_agreement_versioning"\n             at schema-engine\\core\\src\\commands\\apply_migrations.rs:91\n   2: schema_core::state::ApplyMigrations\n             at schema-engine\\core\\src\\state.rs:226	2026-04-25 04:21:29.335627+04	2026-04-25 04:21:16.372557+04	0
92c0b9fa-7982-4cf6-9f50-cf1623114c44	76d01aff1c4cb6ab7b126f42f26a572ada762941c5726169d195079e42abcbe9	\N	20260423133000_align_feed_provider_runtime_governance	A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20260423133000_align_feed_provider_runtime_governance\n\nDatabase error code: 42501\n\nDatabase error:\nERROR: must be owner of table FeedProvider\n\nDbError { severity: "ERROR", parsed_severity: Some(Error), code: SqlState(E42501), message: "must be owner of table FeedProvider", detail: None, hint: None, position: None, where_: None, schema: None, table: None, column: None, datatype: None, constraint: None, file: Some("aclchk.c"), line: Some(2952), routine: Some("aclcheck_error") }\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name="20260423133000_align_feed_provider_runtime_governance"\n             at schema-engine\\connectors\\sql-schema-connector\\src\\apply_migration.rs:106\n   1: schema_core::commands::apply_migrations::Applying migration\n           with migration_name="20260423133000_align_feed_provider_runtime_governance"\n             at schema-engine\\core\\src\\commands\\apply_migrations.rs:91\n   2: schema_core::state::ApplyMigrations\n             at schema-engine\\core\\src\\state.rs:226	2026-04-23 12:46:56.985704+04	2026-04-23 12:36:14.490694+04	0
eda5db4a-c8e8-4a23-ab3f-dc72890fd3c3	76d01aff1c4cb6ab7b126f42f26a572ada762941c5726169d195079e42abcbe9	2026-04-23 12:46:56.990227+04	20260423133000_align_feed_provider_runtime_governance		\N	2026-04-23 12:46:56.990227+04	0
69acbb83-4c57-46f7-b239-26eca226ccf2	f8eadf0414de9566fc91d3084e23650734679eb386efb704e960236ed4b09dbf	2026-04-25 04:21:30.742304+04	20260425042109_trader_agreement_versioning	\N	\N	2026-04-25 04:21:30.718579+04	1
\.


--
-- Name: AccountGroup AccountGroup_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AccountGroup"
    ADD CONSTRAINT "AccountGroup_pkey" PRIMARY KEY (id);


--
-- Name: Account Account_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Account"
    ADD CONSTRAINT "Account_pkey" PRIMARY KEY (id);


--
-- Name: AuditEntry AuditEntry_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditEntry"
    ADD CONSTRAINT "AuditEntry_pkey" PRIMARY KEY (id);


--
-- Name: Client Client_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Client"
    ADD CONSTRAINT "Client_pkey" PRIMARY KEY (id);


--
-- Name: Deposit Deposit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Deposit"
    ADD CONSTRAINT "Deposit_pkey" PRIMARY KEY (id);


--
-- Name: EmailTemplate EmailTemplate_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."EmailTemplate"
    ADD CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY (id);


--
-- Name: Feature Feature_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Feature"
    ADD CONSTRAINT "Feature_pkey" PRIMARY KEY (id);


--
-- Name: FeedProvider FeedProvider_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."FeedProvider"
    ADD CONSTRAINT "FeedProvider_pkey" PRIMARY KEY (id);


--
-- Name: Incident Incident_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Incident"
    ADD CONSTRAINT "Incident_pkey" PRIMARY KEY (id);


--
-- Name: InternalTransfer InternalTransfer_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InternalTransfer"
    ADD CONSTRAINT "InternalTransfer_pkey" PRIMARY KEY (id);


--
-- Name: Invoice Invoice_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Invoice"
    ADD CONSTRAINT "Invoice_pkey" PRIMARY KEY (id);


--
-- Name: KycSubmission KycSubmission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."KycSubmission"
    ADD CONSTRAINT "KycSubmission_pkey" PRIMARY KEY (id);


--
-- Name: LiquidityProvider LiquidityProvider_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."LiquidityProvider"
    ADD CONSTRAINT "LiquidityProvider_pkey" PRIMARY KEY (id);


--
-- Name: LoginEvent LoginEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."LoginEvent"
    ADD CONSTRAINT "LoginEvent_pkey" PRIMARY KEY (id);


--
-- Name: Notice Notice_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notice"
    ADD CONSTRAINT "Notice_pkey" PRIMARY KEY (id);


--
-- Name: PspConfig PspConfig_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PspConfig"
    ADD CONSTRAINT "PspConfig_pkey" PRIMARY KEY (id);


--
-- Name: Quote Quote_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Quote"
    ADD CONSTRAINT "Quote_pkey" PRIMARY KEY (symbol);


--
-- Name: SecurityEvent SecurityEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SecurityEvent"
    ADD CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY (id);


--
-- Name: Session Session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Session"
    ADD CONSTRAINT "Session_pkey" PRIMARY KEY (id);


--
-- Name: SmtpConfig SmtpConfig_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SmtpConfig"
    ADD CONSTRAINT "SmtpConfig_pkey" PRIMARY KEY (id);


--
-- Name: SubscriptionPlan SubscriptionPlan_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SubscriptionPlan"
    ADD CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY (id);


--
-- Name: SupportTicket SupportTicket_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SupportTicket"
    ADD CONSTRAINT "SupportTicket_pkey" PRIMARY KEY (id);


--
-- Name: SymbolMaster SymbolMaster_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SymbolMaster"
    ADD CONSTRAINT "SymbolMaster_pkey" PRIMARY KEY (code);


--
-- Name: SystemConfig SystemConfig_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SystemConfig"
    ADD CONSTRAINT "SystemConfig_pkey" PRIMARY KEY (id);


--
-- Name: TenantBranding TenantBranding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantBranding"
    ADD CONSTRAINT "TenantBranding_pkey" PRIMARY KEY (id);


--
-- Name: TenantFeature TenantFeature_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeature"
    ADD CONSTRAINT "TenantFeature_pkey" PRIMARY KEY (id);


--
-- Name: TenantFeedBinding TenantFeedBinding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeedBinding"
    ADD CONSTRAINT "TenantFeedBinding_pkey" PRIMARY KEY (id);


--
-- Name: TenantLPBinding TenantLPBinding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantLPBinding"
    ADD CONSTRAINT "TenantLPBinding_pkey" PRIMARY KEY (id);


--
-- Name: Tenant Tenant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Tenant"
    ADD CONSTRAINT "Tenant_pkey" PRIMARY KEY (id);


--
-- Name: Trade Trade_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Trade"
    ADD CONSTRAINT "Trade_pkey" PRIMARY KEY (id);


--
-- Name: Transaction Transaction_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Transaction"
    ADD CONSTRAINT "Transaction_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: WatchlistSymbol WatchlistSymbol_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WatchlistSymbol"
    ADD CONSTRAINT "WatchlistSymbol_pkey" PRIMARY KEY (id);


--
-- Name: Watchlist Watchlist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Watchlist"
    ADD CONSTRAINT "Watchlist_pkey" PRIMARY KEY (id);


--
-- Name: Withdrawal Withdrawal_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Withdrawal"
    ADD CONSTRAINT "Withdrawal_pkey" PRIMARY KEY (id);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: AccountGroup_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AccountGroup_tenantId_idx" ON public."AccountGroup" USING btree ("tenantId");


--
-- Name: AccountGroup_tenantId_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "AccountGroup_tenantId_name_key" ON public."AccountGroup" USING btree ("tenantId", name);


--
-- Name: Account_clientId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Account_clientId_idx" ON public."Account" USING btree ("clientId");


--
-- Name: Account_groupId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Account_groupId_idx" ON public."Account" USING btree ("groupId");


--
-- Name: Account_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Account_tenantId_idx" ON public."Account" USING btree ("tenantId");


--
-- Name: AuditEntry_targetType_targetId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AuditEntry_targetType_targetId_idx" ON public."AuditEntry" USING btree ("targetType", "targetId");


--
-- Name: AuditEntry_tenantId_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AuditEntry_tenantId_at_idx" ON public."AuditEntry" USING btree ("tenantId", at);


--
-- Name: Client_kycTier_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Client_kycTier_idx" ON public."Client" USING btree ("kycTier");


--
-- Name: Client_tenantId_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Client_tenantId_code_key" ON public."Client" USING btree ("tenantId", code);


--
-- Name: Client_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Client_tenantId_idx" ON public."Client" USING btree ("tenantId");


--
-- Name: Deposit_accountId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Deposit_accountId_idx" ON public."Deposit" USING btree ("accountId");


--
-- Name: Deposit_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Deposit_tenantId_status_idx" ON public."Deposit" USING btree ("tenantId", status);


--
-- Name: EmailTemplate_tenantId_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "EmailTemplate_tenantId_code_key" ON public."EmailTemplate" USING btree ("tenantId", code);


--
-- Name: EmailTemplate_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "EmailTemplate_tenantId_idx" ON public."EmailTemplate" USING btree ("tenantId");


--
-- Name: Feature_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Feature_category_idx" ON public."Feature" USING btree (category);


--
-- Name: Feature_key_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Feature_key_key" ON public."Feature" USING btree (key);


--
-- Name: InternalTransfer_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InternalTransfer_tenantId_status_idx" ON public."InternalTransfer" USING btree ("tenantId", status);


--
-- Name: Invoice_tenantId_payment_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Invoice_tenantId_payment_idx" ON public."Invoice" USING btree ("tenantId", payment);


--
-- Name: KycSubmission_clientId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "KycSubmission_clientId_createdAt_idx" ON public."KycSubmission" USING btree ("clientId", "createdAt");


--
-- Name: KycSubmission_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "KycSubmission_tenantId_status_idx" ON public."KycSubmission" USING btree ("tenantId", status);


--
-- Name: LoginEvent_email_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "LoginEvent_email_createdAt_idx" ON public."LoginEvent" USING btree (email, "createdAt");


--
-- Name: LoginEvent_outcome_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "LoginEvent_outcome_createdAt_idx" ON public."LoginEvent" USING btree (outcome, "createdAt");


--
-- Name: LoginEvent_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "LoginEvent_userId_createdAt_idx" ON public."LoginEvent" USING btree ("userId", "createdAt");


--
-- Name: Notice_tenantId_publishedAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Notice_tenantId_publishedAt_idx" ON public."Notice" USING btree ("tenantId", "publishedAt");


--
-- Name: PspConfig_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "PspConfig_tenantId_idx" ON public."PspConfig" USING btree ("tenantId");


--
-- Name: PspConfig_tenantId_pspCode_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PspConfig_tenantId_pspCode_key" ON public."PspConfig" USING btree ("tenantId", "pspCode");


--
-- Name: SecurityEvent_severity_resolved_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "SecurityEvent_severity_resolved_idx" ON public."SecurityEvent" USING btree (severity, resolved);


--
-- Name: Session_sessionToken_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Session_sessionToken_key" ON public."Session" USING btree ("sessionToken");


--
-- Name: Session_userId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Session_userId_idx" ON public."Session" USING btree ("userId");


--
-- Name: SmtpConfig_tenantId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SmtpConfig_tenantId_key" ON public."SmtpConfig" USING btree ("tenantId");


--
-- Name: SubscriptionPlan_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SubscriptionPlan_code_key" ON public."SubscriptionPlan" USING btree (code);


--
-- Name: SupportTicket_clientId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "SupportTicket_clientId_idx" ON public."SupportTicket" USING btree ("clientId");


--
-- Name: SupportTicket_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "SupportTicket_tenantId_status_idx" ON public."SupportTicket" USING btree ("tenantId", status);


--
-- Name: SystemConfig_tenantId_key_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "SystemConfig_tenantId_key_idx" ON public."SystemConfig" USING btree ("tenantId", key);


--
-- Name: SystemConfig_tenantId_tier_key_region_environment_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SystemConfig_tenantId_tier_key_region_environment_key" ON public."SystemConfig" USING btree ("tenantId", tier, key, region, environment);


--
-- Name: TenantBranding_tenantId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TenantBranding_tenantId_key" ON public."TenantBranding" USING btree ("tenantId");


--
-- Name: TenantFeature_tenantId_featureId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TenantFeature_tenantId_featureId_key" ON public."TenantFeature" USING btree ("tenantId", "featureId");


--
-- Name: TenantFeature_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "TenantFeature_tenantId_idx" ON public."TenantFeature" USING btree ("tenantId");


--
-- Name: TenantFeedBinding_tenantId_providerId_environment_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TenantFeedBinding_tenantId_providerId_environment_key" ON public."TenantFeedBinding" USING btree ("tenantId", "providerId", environment);


--
-- Name: TenantFeedBinding_tenantId_providerId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TenantFeedBinding_tenantId_providerId_key" ON public."TenantFeedBinding" USING btree ("tenantId", "providerId");


--
-- Name: TenantLPBinding_tenantId_lpId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TenantLPBinding_tenantId_lpId_key" ON public."TenantLPBinding" USING btree ("tenantId", "lpId");


--
-- Name: Trade_accountId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Trade_accountId_status_idx" ON public."Trade" USING btree ("accountId", status);


--
-- Name: Trade_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Trade_tenantId_status_idx" ON public."Trade" USING btree ("tenantId", status);


--
-- Name: Transaction_tenantId_accountId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Transaction_tenantId_accountId_createdAt_idx" ON public."Transaction" USING btree ("tenantId", "accountId", "createdAt");


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: User_realm_role_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_realm_role_idx" ON public."User" USING btree (realm, role);


--
-- Name: User_tenantId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_tenantId_idx" ON public."User" USING btree ("tenantId");


--
-- Name: WatchlistSymbol_watchlistId_symbol_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "WatchlistSymbol_watchlistId_symbol_key" ON public."WatchlistSymbol" USING btree ("watchlistId", symbol);


--
-- Name: Watchlist_tenantId_ownerUserId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Watchlist_tenantId_ownerUserId_idx" ON public."Watchlist" USING btree ("tenantId", "ownerUserId");


--
-- Name: Withdrawal_accountId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Withdrawal_accountId_idx" ON public."Withdrawal" USING btree ("accountId");


--
-- Name: Withdrawal_tenantId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Withdrawal_tenantId_status_idx" ON public."Withdrawal" USING btree ("tenantId", status);


--
-- Name: AccountGroup AccountGroup_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AccountGroup"
    ADD CONSTRAINT "AccountGroup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Account Account_clientId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Account"
    ADD CONSTRAINT "Account_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES public."Client"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Account Account_groupId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Account"
    ADD CONSTRAINT "Account_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES public."AccountGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Account Account_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Account"
    ADD CONSTRAINT "Account_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: AuditEntry AuditEntry_actorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditEntry"
    ADD CONSTRAINT "AuditEntry_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: AuditEntry AuditEntry_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditEntry"
    ADD CONSTRAINT "AuditEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Client Client_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Client"
    ADD CONSTRAINT "Client_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Deposit Deposit_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Deposit"
    ADD CONSTRAINT "Deposit_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Deposit Deposit_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Deposit"
    ADD CONSTRAINT "Deposit_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: EmailTemplate EmailTemplate_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."EmailTemplate"
    ADD CONSTRAINT "EmailTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: InternalTransfer InternalTransfer_fromAccountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InternalTransfer"
    ADD CONSTRAINT "InternalTransfer_fromAccountId_fkey" FOREIGN KEY ("fromAccountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: InternalTransfer InternalTransfer_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InternalTransfer"
    ADD CONSTRAINT "InternalTransfer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: InternalTransfer InternalTransfer_toAccountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InternalTransfer"
    ADD CONSTRAINT "InternalTransfer_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Invoice Invoice_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Invoice"
    ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: KycSubmission KycSubmission_clientId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."KycSubmission"
    ADD CONSTRAINT "KycSubmission_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES public."Client"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: LoginEvent LoginEvent_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."LoginEvent"
    ADD CONSTRAINT "LoginEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Notice Notice_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notice"
    ADD CONSTRAINT "Notice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: PspConfig PspConfig_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PspConfig"
    ADD CONSTRAINT "PspConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Session Session_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Session"
    ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: SmtpConfig SmtpConfig_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SmtpConfig"
    ADD CONSTRAINT "SmtpConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: SupportTicket SupportTicket_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SupportTicket"
    ADD CONSTRAINT "SupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantBranding TenantBranding_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantBranding"
    ADD CONSTRAINT "TenantBranding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantFeature TenantFeature_featureId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeature"
    ADD CONSTRAINT "TenantFeature_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES public."Feature"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantFeature TenantFeature_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeature"
    ADD CONSTRAINT "TenantFeature_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantFeature TenantFeature_updatedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeature"
    ADD CONSTRAINT "TenantFeature_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TenantFeedBinding TenantFeedBinding_providerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeedBinding"
    ADD CONSTRAINT "TenantFeedBinding_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES public."FeedProvider"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantFeedBinding TenantFeedBinding_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantFeedBinding"
    ADD CONSTRAINT "TenantFeedBinding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantLPBinding TenantLPBinding_lpId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantLPBinding"
    ADD CONSTRAINT "TenantLPBinding_lpId_fkey" FOREIGN KEY ("lpId") REFERENCES public."LiquidityProvider"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TenantLPBinding TenantLPBinding_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TenantLPBinding"
    ADD CONSTRAINT "TenantLPBinding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Trade Trade_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Trade"
    ADD CONSTRAINT "Trade_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Trade Trade_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Trade"
    ADD CONSTRAINT "Trade_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Transaction Transaction_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Transaction"
    ADD CONSTRAINT "Transaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Transaction Transaction_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Transaction"
    ADD CONSTRAINT "Transaction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: User User_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: WatchlistSymbol WatchlistSymbol_watchlistId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WatchlistSymbol"
    ADD CONSTRAINT "WatchlistSymbol_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES public."Watchlist"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Watchlist Watchlist_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Watchlist"
    ADD CONSTRAINT "Watchlist_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Withdrawal Withdrawal_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Withdrawal"
    ADD CONSTRAINT "Withdrawal_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."Account"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Withdrawal Withdrawal_tenantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Withdrawal"
    ADD CONSTRAINT "Withdrawal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES public."Tenant"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict UdeUhx0J02t20N9eZJwRgaIWuwdwBMmoDVkc4Ks8Sk3k9gLDjZ20B8RAtcbwU1d

