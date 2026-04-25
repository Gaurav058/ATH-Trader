-- Trader Agreement Versioning (additive, nullable)
ALTER TABLE "User" ADD COLUMN "acceptedTraderAgreementVersion" INTEGER;
ALTER TABLE "Tenant" ADD COLUMN "traderAgreementVersion" INTEGER;
