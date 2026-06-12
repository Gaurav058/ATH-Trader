-- Phase 5E (2026-06-11): per-portal logo override.
--
-- Adds TenantBranding.brokerLogoUrl. Nullable so existing rows keep
-- functioning — when brokerLogoUrl is null the broker portal falls back
-- to logoUrl (the existing default/client logo).
--
-- TEXT type matches logoUrl for consistency; storage is base64 data URI
-- capped at 2.8 MB by the Zod schema in
-- /api/config/branding/route.ts (MAX_LOGO_BASE64_BYTES).
ALTER TABLE "TenantBranding" ADD COLUMN IF NOT EXISTS "brokerLogoUrl" TEXT;
