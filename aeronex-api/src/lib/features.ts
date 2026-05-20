import { prisma } from "@/lib/prisma";
import type { FeatureState } from "@prisma/client";
import { NextResponse } from "next/server";

/**
 * Canonical feature keys. Adding a new key here + re-running seedFeatures()
 * is how the platform grows its entitlement surface.
 */
export const FEATURES = {
  COPY_TRADING:       { name: "Copy Trading",            category: "TRADING",    defaultState: "DISABLED", dangerous: false },
  PAMM_MAM:           { name: "PAMM / MAM",              category: "TRADING",    defaultState: "DISABLED", dangerous: false },
  HEDGING:            { name: "Hedging",                 category: "TRADING",    defaultState: "ENABLED",  dangerous: false },
  WEEKEND_TRADING:    { name: "Weekend Trading",         category: "TRADING",    defaultState: "DISABLED", dangerous: false },
  CRYPTO_DEPOSITS:    { name: "Crypto Deposits",         category: "MONEY",      defaultState: "DISABLED", dangerous: false },
  CARD_DEPOSITS:      { name: "Card Deposits",           category: "MONEY",      defaultState: "ENABLED",  dangerous: false },
  CREDIT_BONUS:       { name: "Credit / Bonus",          category: "MONEY",      defaultState: "DISABLED", dangerous: true  },
  SELF_SERVE_2FA:     { name: "Self-Serve 2FA",          category: "SECURITY",   defaultState: "DISABLED", dangerous: false },
  SELF_SERVE_LEVERAGE:{ name: "Self-Serve Leverage",     category: "ACCOUNT",    defaultState: "DISABLED", dangerous: true  },
  WITHDRAWALS:        { name: "Withdrawals",             category: "MONEY",      defaultState: "ENABLED",  dangerous: false },
  AI_INTENT:          { name: "AI Trade Intent Parser",  category: "PLATFORM",   defaultState: "ENABLED",  dangerous: false },
  AI_ANOMALY:         { name: "AI Anomaly Detect",       category: "PLATFORM",   defaultState: "ENABLED",  dangerous: false },
  /**
   * Patch 08 (M11) — AI Risk Console.
   * Surfaces the dealer-desk risk engine page as a binding "live" tool when
   * ENABLED. While DISABLED (the default), the page renders with an Advisory
   * banner making clear that its outputs are non-binding previews. This
   * matches ZS's requirement that no AI feature claim retail-grade reliance
   * without a real evaluation harness behind it.
   */
  AI_RISK_CONSOLE:    { name: "AI Risk Console",         category: "PLATFORM",   defaultState: "DISABLED", dangerous: false },
} as const;

export type FeatureKey = keyof typeof FEATURES;

/**
 * Resolve the current state of `key` for a given tenant. Falls back to
 * the feature's defaultState when no TenantFeature row has been created.
 */
export async function getFeatureState(tenantId: string | null, key: FeatureKey): Promise<FeatureState> {
  if (!tenantId) return FEATURES[key].defaultState as FeatureState;
  const feat = await prisma.feature.findUnique({ where: { key } });
  if (!feat) return FEATURES[key].defaultState as FeatureState;
  const tf = await prisma.tenantFeature.findUnique({
    where: { tenantId_featureId: { tenantId, featureId: feat.id } },
  });
  return tf?.state ?? feat.defaultState;
}

/** Guard used inside route handlers. Returns a 423 Response when blocked. */
export async function requireFeature(tenantId: string | null, key: FeatureKey): Promise<null | NextResponse> {
  const state = await getFeatureState(tenantId, key);
  if (state === "ENABLED" || state === "RESTRICTED") return null;
  return NextResponse.json({ error: `Feature ${key} is ${state}` }, { status: 423 });
}

/** Seeds the Feature table from the FEATURES constant. Safe to re-run. */
export async function seedFeatures() {
  for (const [key, def] of Object.entries(FEATURES)) {
    await prisma.feature.upsert({
      where: { key },
      create: {
        key,
        name: def.name,
        category: def.category as any,
        defaultState: def.defaultState as any,
        dangerous: def.dangerous,
      },
      update: {
        name: def.name,
        category: def.category as any,
        dangerous: def.dangerous,
      },
    });
  }
}
