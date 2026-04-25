/**
 * KYC Provider Integration — Pluggable identity verification.
 *
 * This module provides a provider-agnostic interface for KYC document
 * verification. The default implementation is a MOCK that auto-approves
 * after a delay (for dev/staging). Swap `getProvider()` with a real
 * provider (Jumio, Onfido, Sumsub, etc.) for production.
 *
 * SETUP:
 *   1. Set KYC_PROVIDER env var to select provider ("mock", "onfido", "sumsub")
 *   2. Set provider-specific env vars (API keys, webhook secrets)
 *   3. The provider is auto-loaded on first use
 */

export interface KycDocument {
  kind: "GOVERNMENT_ID" | "PROOF_OF_ADDRESS" | "PROOF_OF_FUNDS" | "SELFIE" | "OTHER";
  filename: string;
  hash: string;
  sizeKb: number;
  /** Base64-encoded file content (for provider submission) */
  content?: string;
}

export interface KycVerificationRequest {
  submissionId: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  country?: string;
  tierRequested: "BASIC" | "FULL";
  documents: KycDocument[];
}

export interface KycVerificationResult {
  /** Provider's external check ID */
  externalCheckId: string;
  /** Current check status */
  status: "PENDING" | "APPROVED" | "REJECTED" | "REVIEW_NEEDED";
  /** Human-readable reason (e.g., "Document expired") */
  reason?: string;
  /** Risk score 0-100 (100 = highest risk) */
  riskScore?: number;
  /** Provider-specific raw response */
  rawResponse?: unknown;
}

export interface KycProvider {
  /** Provider name for logging */
  name: string;
  /** Submit documents for verification. Returns external check ID. */
  submitVerification(req: KycVerificationRequest): Promise<KycVerificationResult>;
  /** Poll / retrieve status of a pending check. */
  getCheckStatus(externalCheckId: string): Promise<KycVerificationResult>;
}

// ─── Mock Provider (dev/staging) ──────────────────────────────────

class MockKycProvider implements KycProvider {
  name = "mock";

  async submitVerification(req: KycVerificationRequest): Promise<KycVerificationResult> {
    const checkId = `mock-${req.submissionId}-${Date.now()}`;

    // Simulate basic validation logic
    const hasId = req.documents.some((d) => d.kind === "GOVERNMENT_ID");
    const hasAddress = req.documents.some((d) => d.kind === "PROOF_OF_ADDRESS");
    const hasFunds = req.documents.some((d) => d.kind === "PROOF_OF_FUNDS");

    let status: KycVerificationResult["status"] = "PENDING";
    let reason: string | undefined;

    if (req.tierRequested === "BASIC") {
      if (!hasId) {
        status = "REJECTED";
        reason = "Government ID document required for BASIC tier.";
      } else {
        status = "APPROVED";
      }
    } else if (req.tierRequested === "FULL") {
      if (!hasId || !hasAddress || !hasFunds) {
        const missing: string[] = [];
        if (!hasId) missing.push("Government ID");
        if (!hasAddress) missing.push("Proof of Address");
        if (!hasFunds) missing.push("Proof of Funds");
        status = "REJECTED";
        reason = `Missing documents for FULL tier: ${missing.join(", ")}`;
      } else {
        status = "APPROVED";
      }
    }

    console.log(`[KYC MOCK] ${req.clientEmail}: ${req.tierRequested} → ${status}`);

    return {
      externalCheckId: checkId,
      status,
      reason,
      riskScore: status === "APPROVED" ? 10 : 75,
    };
  }

  async getCheckStatus(externalCheckId: string): Promise<KycVerificationResult> {
    // Mock always returns completed
    return {
      externalCheckId,
      status: "APPROVED",
      riskScore: 10,
    };
  }
}

// ─── Onfido Scaffold (production) ─────────────────────────────────

class OnfidoKycProvider implements KycProvider {
  name = "onfido";
  private apiKey: string;
  private baseUrl: string;

  constructor() {
    this.apiKey = process.env.ONFIDO_API_KEY ?? "";
    this.baseUrl = process.env.ONFIDO_BASE_URL ?? "https://api.onfido.com/v3.6";
    if (!this.apiKey) {
      console.warn("[KYC] ONFIDO_API_KEY not set. Onfido provider will fail on requests.");
    }
  }

  async submitVerification(req: KycVerificationRequest): Promise<KycVerificationResult> {
    // Step 1: Create applicant
    const applicantRes = await fetch(`${this.baseUrl}/applicants`, {
      method: "POST",
      headers: {
        Authorization: `Token token=${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        first_name: req.clientName.split(" ")[0] ?? req.clientName,
        last_name: req.clientName.split(" ").slice(1).join(" ") || "N/A",
        email: req.clientEmail,
      }),
    });

    if (!applicantRes.ok) {
      const err = await applicantRes.text();
      throw new Error(`Onfido applicant creation failed: ${err}`);
    }

    const applicant = (await applicantRes.json()) as { id: string };

    // Step 2: Upload documents
    for (const doc of req.documents) {
      if (!doc.content) continue;
      const formData = new FormData();
      formData.append("type", mapDocumentKind(doc.kind));
      formData.append("applicant_id", applicant.id);
      // In production, upload actual file content as multipart
      // This is a scaffold — real implementation needs file handling
    }

    // Step 3: Create check
    const checkRes = await fetch(`${this.baseUrl}/checks`, {
      method: "POST",
      headers: {
        Authorization: `Token token=${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        applicant_id: applicant.id,
        report_names: ["document", "facial_similarity_photo"],
      }),
    });

    if (!checkRes.ok) {
      const err = await checkRes.text();
      throw new Error(`Onfido check creation failed: ${err}`);
    }

    const check = (await checkRes.json()) as { id: string; status: string };

    return {
      externalCheckId: check.id,
      status: "PENDING",
    };
  }

  async getCheckStatus(externalCheckId: string): Promise<KycVerificationResult> {
    const res = await fetch(`${this.baseUrl}/checks/${externalCheckId}`, {
      headers: { Authorization: `Token token=${this.apiKey}` },
    });

    if (!res.ok) throw new Error(`Onfido check status fetch failed`);

    const check = (await res.json()) as { id: string; status: string; result: string };

    return {
      externalCheckId: check.id,
      status: check.result === "clear" ? "APPROVED" : check.result === "consider" ? "REVIEW_NEEDED" : "PENDING",
    };
  }
}

function mapDocumentKind(kind: string): string {
  const map: Record<string, string> = {
    GOVERNMENT_ID: "passport",
    PROOF_OF_ADDRESS: "utility_bill",
    PROOF_OF_FUNDS: "bank_statement",
    SELFIE: "live_photo",
    OTHER: "unknown",
  };
  return map[kind] ?? "unknown";
}

// ─── Provider Factory ─────────────────────────────────────────────

let _provider: KycProvider | null = null;

export function getKycProvider(): KycProvider {
  if (_provider) return _provider;

  const providerName = (process.env.KYC_PROVIDER ?? "mock").toLowerCase();

  switch (providerName) {
    case "onfido":
      _provider = new OnfidoKycProvider();
      break;
    case "mock":
    default:
      _provider = new MockKycProvider();
      break;
  }

  console.log(`[KYC] Using provider: ${_provider.name}`);
  return _provider;
}

// ─── KYC Tier Limits ──────────────────────────────────────────────

export interface KycLimits {
  maxSingleDeposit: number;
  maxSingleWithdrawal: number;
  maxDailyDeposit: number;
  maxDailyWithdrawal: number;
}

/**
 * Query the 24-hour deposit or withdrawal volume for an account.
 * Used to enforce daily KYC tier limits.
 */
export async function getDailyVolume(
  prisma: { deposit: any; withdrawal: any },
  accountId: string,
  type: "deposit" | "withdrawal",
): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // Only count PENDING + APPROVED + SETTLED (not REJECTED/CANCELED/FAILED)
  const activeFn = type === "deposit" ? prisma.deposit : prisma.withdrawal;
  const result = await activeFn.aggregate({
    where: {
      accountId,
      createdAt: { gte: since },
      status: { in: ["PENDING", "APPROVED", "SETTLED"] },
    },
    _sum: { amount: true },
  });
  return Number(result._sum?.amount ?? 0);
}

/** Limits per KYC tier. Amounts in USD. */
export const KYC_TIER_LIMITS: Record<string, KycLimits> = {
  NONE: {
    maxSingleDeposit: 500,
    maxSingleWithdrawal: 0, // No withdrawals without KYC
    maxDailyDeposit: 1000,
    maxDailyWithdrawal: 0,
  },
  PENDING: {
    maxSingleDeposit: 500,
    maxSingleWithdrawal: 0,
    maxDailyDeposit: 1000,
    maxDailyWithdrawal: 0,
  },
  BASIC: {
    maxSingleDeposit: 10_000,
    maxSingleWithdrawal: 5_000,
    maxDailyDeposit: 25_000,
    maxDailyWithdrawal: 10_000,
  },
  FULL: {
    maxSingleDeposit: 1_000_000,
    maxSingleWithdrawal: 500_000,
    maxDailyDeposit: 5_000_000,
    maxDailyWithdrawal: 2_000_000,
  },
  REJECTED: {
    maxSingleDeposit: 0,
    maxSingleWithdrawal: 0,
    maxDailyDeposit: 0,
    maxDailyWithdrawal: 0,
  },
};
