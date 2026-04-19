# AeroNex — Live Production Integration Guide

> Everything your team needs to take AeroNex from demo mode to live trading across all three portals (InfraOS, Broker Terminal, Client Terminal).

---

## Current Architecture Status

| Layer | Status | What Works Now |
|-------|--------|----------------|
| Multi-tenant Auth (NextAuth v5 + 3-realm RBAC) | Production-ready | Login, JWT sessions, 2FA TOTP, step-up auth |
| Database Schema (18 Prisma models, 20+ enums) | Production-ready | All CRUD via 26 API route families |
| Margin Engine + Risk Policies | Production-ready | Recompute, auto-liquidate, Z-score anomalies |
| Audit Trail + Compliance | Production-ready | CRIT/WARN/INFO severity, per-realm scoping |
| Feature Entitlements | Production-ready | Per-tenant feature flags |
| SSE Quote Stream | Functional (synthetic) | `/api/quotes/stream` with jittered DB prices |
| OHLC Chart Data | Functional (synthetic) | Deterministic candles seeded from live quotes |
| Trade Execution | Functional (internal) | Opens/closes positions, updates ledger |
| Payment Processing | Stub only | Ledger records exist, no external gateway |
| KYC Verification | Stub only | Accepts documents, no external provider |
| Email/SMS Notifications | Not wired | Routes exist, no delivery service |

---

## Phase 1 — Real-Time Market Data Feed (Critical Path)

This is the single most important integration. Without live prices, nothing else matters.

### Option A: cTrader Open API (Recommended for Forex/CFD Brokers)

cTrader is the most popular white-label platform for retail forex brokers.

- **What it provides**: Real-time bid/ask quotes, OHLC bars, symbol specs, trade execution
- **API Type**: Protocol Buffers over WebSocket
- **Cost**: Free with cTrader broker license (Spotware partnership)
- **Get started**: https://connect.spotware.com
- **Env vars needed**:
```env
CTRADER_CLIENT_ID="your-app-client-id"
CTRADER_CLIENT_SECRET="your-app-secret"
CTRADER_ACCOUNT_ID="your-ctid-account"
CTRADER_ENV="live"   # or "demo"
```

### Option B: MetaTrader 5 Manager API

If targeting MT5 brokers instead of cTrader.

- **What it provides**: Real-time quotes, trade management, account operations
- **API Type**: Native C++ DLL (use via Node.js FFI or Python bridge)
- **Cost**: Requires MetaQuotes broker license ($100K+ setup)
- **Env vars needed**:
```env
MT5_MANAGER_HOST="your-mt5-server.com"
MT5_MANAGER_PORT=443
MT5_MANAGER_LOGIN=1000
MT5_MANAGER_PASSWORD="manager-password"
```

### Option C: Third-Party Data Feeds (No Broker License Needed)

For development, demo, or prop-trading platforms:

| Provider | Coverage | Cost | API Type |
|----------|----------|------|----------|
| **Polygon.io** | Forex, Stocks, Crypto | $29-199/mo | REST + WebSocket |
| **Twelve Data** | Forex, Stocks, Crypto, ETFs | Free tier + $29/mo | REST + WebSocket |
| **Alpha Vantage** | Forex, Stocks, Crypto | Free (5/min) + $49/mo | REST only |
| **FCSAPI** | Forex, Crypto | Free tier + paid | REST + WebSocket |
| **Finnhub** | Forex, Stocks, Crypto | Free tier + $49/mo | REST + WebSocket |
| **TradingView** | All markets (chart widget) | Free widget, $15+/mo data | Widget embed |

**Recommended for fastest go-live**: Polygon.io or Twelve Data (both have WebSocket + REST, generous free tiers).

```env
# Polygon.io
POLYGON_API_KEY="your-polygon-key"
POLYGON_WS_URL="wss://socket.polygon.io/forex"

# OR Twelve Data
TWELVEDATA_API_KEY="your-twelve-data-key"
TWELVEDATA_WS_URL="wss://ws.twelvedata.com/v1"
```

### Integration Point in Your Codebase

Replace the synthetic jitter in `aeronex-api/src/app/api/quotes/route.ts` and `quotes/stream/route.ts`:

```
aeronex-api/
  src/
    lib/
      feed-provider.ts          ← NEW: WebSocket client to external feed
      feed-adapters/
        polygon.ts              ← NEW: Polygon.io message parser
        twelvedata.ts           ← NEW: Twelve Data message parser
        ctrader.ts              ← NEW: cTrader protobuf decoder
    app/api/
      quotes/route.ts           ← MODIFY: read from feed-provider instead of DB jitter
      quotes/stream/route.ts    ← MODIFY: pipe external WS → SSE to frontends
      ohlc/route.ts             ← MODIFY: store + serve real candles
```

---

## Phase 2 — Payment Gateway (Required for Live Deposits/Withdrawals)

### Option A: Stripe (Recommended)

Best for card payments, bank transfers, and crypto on-ramps.

- **Capabilities**: Cards, ACH, SEPA, Wire, Apple Pay, Google Pay
- **Cost**: 2.9% + $0.30 per transaction
- **Compliance**: PCI DSS Level 1 (Stripe handles card data)
- **Get started**: https://dashboard.stripe.com/register

```env
STRIPE_SECRET_KEY="sk_live_..."
STRIPE_PUBLISHABLE_KEY="pk_live_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
STRIPE_CONNECT_ACCOUNT_ID=""  # For marketplace/multi-tenant payouts
```

**Integration points:**
```
aeronex-api/
  src/
    lib/
      stripe.ts                 ← NEW: Stripe SDK wrapper
    app/api/
      money/deposits/route.ts   ← MODIFY: create Stripe PaymentIntent
      money/withdrawals/route.ts ← MODIFY: create Stripe Transfer/Payout
      webhooks/stripe/route.ts  ← NEW: handle payment_intent.succeeded, etc.
```

### Option B: Payment Processors for Forex Industry

Traditional forex brokers often use specialized PSPs:

| Provider | Specialty | Regions |
|----------|-----------|---------|
| **Praxis Cashier** | Forex/CFD broker payments | Global |
| **PayRetailers** | LATAM forex deposits | Latin America |
| **FasaPay** | Asian forex payments | SEA |
| **Skrill/Neteller** | E-wallet for trading | Global |
| **B2BinPay** | Crypto deposits for brokers | Global |

### Option C: Crypto Payments

```env
# Coinbase Commerce
COINBASE_COMMERCE_API_KEY="your-key"
COINBASE_COMMERCE_WEBHOOK_SECRET="your-webhook-secret"

# OR direct blockchain via Alchemy/Infura
ALCHEMY_API_KEY="your-alchemy-key"
ETH_DEPOSIT_WALLET="0x..."
BTC_DEPOSIT_WALLET="bc1..."
```

---

## Phase 3 — KYC/AML Verification (Required for Regulated Brokers)

### Option A: Veriff (Recommended)

- **What it does**: ID document verification, selfie match, liveness check
- **Cost**: ~$2-5 per verification
- **Compliance**: Meets EU MiFID II, US FinCEN, UK FCA requirements
- **Get started**: https://www.veriff.com

```env
VERIFF_API_KEY="your-veriff-api-key"
VERIFF_API_SECRET="your-veriff-secret"
VERIFF_BASE_URL="https://stationapi.veriff.com/v1"
```

### Option B: Sumsub

- **What it does**: Full KYC/AML suite with ongoing monitoring
- **Cost**: Volume-based pricing
- **Popular with**: Forex brokers, crypto exchanges

```env
SUMSUB_APP_TOKEN="your-token"
SUMSUB_SECRET_KEY="your-secret"
SUMSUB_BASE_URL="https://api.sumsub.com"
```

### Other KYC Providers

| Provider | Best For | Cost Range |
|----------|----------|------------|
| **Jumio** | Enterprise, banking | $3-8/verification |
| **Onfido** | UK/EU focus | $2-5/verification |
| **IDology** | US market | Contact sales |
| **Trulioo** | Global coverage | Contact sales |

**Integration point:**
```
aeronex-api/
  src/
    lib/
      kyc-provider.ts           ← NEW: Veriff/Sumsub SDK wrapper
    app/api/
      clients/[id]/kyc/route.ts ← MODIFY: submit docs to external KYC provider
      webhooks/kyc/route.ts     ← NEW: handle verification callbacks
```

---

## Phase 4 — Email & SMS Notifications

### Email: SendGrid (Recommended)

```env
SENDGRID_API_KEY="SG.your-key..."
SENDGRID_FROM_EMAIL="noreply@aeronex.io"
SENDGRID_FROM_NAME="AeroNex"

# Template IDs (create in SendGrid dashboard)
SENDGRID_TEMPLATE_WELCOME="d-abc123..."
SENDGRID_TEMPLATE_DEPOSIT_CONFIRMED="d-def456..."
SENDGRID_TEMPLATE_WITHDRAWAL_APPROVED="d-ghi789..."
SENDGRID_TEMPLATE_MARGIN_CALL="d-jkl012..."
SENDGRID_TEMPLATE_KYC_APPROVED="d-mno345..."
SENDGRID_TEMPLATE_PASSWORD_RESET="d-pqr678..."
```

**Alternatives**: Postmark ($15/mo, better deliverability), AWS SES ($0.10/1000 emails, cheapest at scale), Resend (developer-friendly).

### SMS: Twilio

```env
TWILIO_ACCOUNT_SID="AC..."
TWILIO_AUTH_TOKEN="your-auth-token"
TWILIO_PHONE_NUMBER="+1234567890"
TWILIO_VERIFY_SERVICE_SID="VA..."  # For 2FA SMS codes
```

**Integration point:**
```
aeronex-api/
  src/
    lib/
      email.ts                  ← NEW: SendGrid wrapper
      sms.ts                    ← NEW: Twilio wrapper
      notifications.ts          ← NEW: routing logic (email vs SMS vs push)
```

---

## Phase 5 — Infrastructure & Observability

### Error Tracking: Sentry

```env
SENTRY_DSN="https://abc123@o12345.ingest.sentry.io/67890"
SENTRY_AUTH_TOKEN="sntrys_..."
SENTRY_ORG="aeronex"
SENTRY_PROJECT="aeronex-api"
```

### Logging: Datadog or Axiom

```env
# Datadog
DD_API_KEY="your-datadog-key"
DD_SITE="datadoghq.com"

# OR Axiom (simpler, cheaper)
AXIOM_TOKEN="xaat-..."
AXIOM_ORG_ID="aeronex"
AXIOM_DATASET="aeronex-logs"
```

### Uptime Monitoring: BetterUptime or Checkly

```env
BETTERUPTIME_API_TOKEN="your-token"
```

### GeoIP Enrichment (for Login Events)

```env
# MaxMind GeoIP2
MAXMIND_ACCOUNT_ID="your-account-id"
MAXMIND_LICENSE_KEY="your-license-key"
# Downloads GeoLite2-City.mmdb for offline lookups
```

---

## Phase 6 — Hosting & Deployment

### Recommended Stack

| Service | Purpose | Cost |
|---------|---------|------|
| **Vercel** | Next.js hosting (all 4 apps) | $20/mo per app |
| **Supabase** or **Neon** | Managed PostgreSQL | Free tier → $25/mo |
| **Redis (Upstash)** | Rate limiting, session cache | Free tier → $10/mo |
| **Cloudflare** | DNS, CDN, DDoS protection | Free tier |

### Environment Variables for Production

```env
# All 4 apps need these
NODE_ENV="production"
AUTH_SECRET="generate-a-random-64-char-string-here"

# API (aeronex-api)
DATABASE_URL="postgresql://user:pass@your-db-host:5432/aeronex?schema=public&sslmode=require"
NEXTAUTH_URL="https://api.aeronex.io"
REDIS_URL="redis://default:pass@your-redis.upstash.io:6379"

# InfraOS
NEXTAUTH_URL="https://infra.aeronex.io"
NEXT_PUBLIC_API_URL="https://api.aeronex.io"

# Broker Terminal
NEXTAUTH_URL="https://broker.aeronex.io"
NEXT_PUBLIC_API_URL="https://api.aeronex.io"

# Client Terminal
NEXTAUTH_URL="https://app.aeronex.io"
NEXT_PUBLIC_API_URL="https://api.aeronex.io"
```

---

## Phase 7 — Regulatory & Compliance Keys

If operating as a regulated broker, you will also need:

| Requirement | Service/Body | Notes |
|-------------|-------------|-------|
| **Broker License** | CySEC, FCA, ASIC, FSCA, etc. | Jurisdiction-dependent |
| **SSL Certificates** | Let's Encrypt (free) or DigiCert | Required for all domains |
| **PCI DSS** | Stripe handles this if using Stripe | Self-assessment if handling cards directly |
| **Data Residency** | AWS/GCP region selection | EU brokers must keep data in EU |
| **AML Reporting** | GoAML, AUSTRAC, FinCEN | Suspicious transaction reporting |

---

## Quick-Start Priority Order

For the fastest path to a working live demo:

1. **Polygon.io or Twelve Data API key** → Live prices in 1 hour
2. **Stripe test keys** → Payment flow working in 2 hours
3. **SendGrid free tier** → Email notifications in 30 minutes
4. **Veriff sandbox** → KYC flow working in 2 hours
5. **Sentry free tier** → Error tracking in 15 minutes
6. **Vercel deploy** → All 4 apps live in 1 hour

Total estimated time from zero to live demo: **1-2 days** with all API keys in hand.

---

## Summary: All API Keys You Need

```env
# ─── MARKET DATA (pick one) ───
POLYGON_API_KEY=""
# or TWELVEDATA_API_KEY=""
# or CTRADER_CLIENT_ID="" + CTRADER_CLIENT_SECRET=""

# ─── PAYMENTS (pick one) ───
STRIPE_SECRET_KEY=""
STRIPE_PUBLISHABLE_KEY=""
STRIPE_WEBHOOK_SECRET=""

# ─── KYC (pick one) ───
VERIFF_API_KEY=""
VERIFF_API_SECRET=""
# or SUMSUB_APP_TOKEN="" + SUMSUB_SECRET_KEY=""

# ─── NOTIFICATIONS ───
SENDGRID_API_KEY=""
TWILIO_ACCOUNT_SID=""
TWILIO_AUTH_TOKEN=""
TWILIO_PHONE_NUMBER=""

# ─── OBSERVABILITY ───
SENTRY_DSN=""
MAXMIND_LICENSE_KEY=""

# ─── INFRASTRUCTURE ───
DATABASE_URL=""
REDIS_URL=""
AUTH_SECRET=""
```
