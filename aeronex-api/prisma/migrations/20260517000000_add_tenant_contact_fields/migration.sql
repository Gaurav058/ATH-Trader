-- Add contact phone & physical address to Tenant model.
--
-- Both columns are nullable so this migration is non-destructive: existing
-- tenant rows remain valid until an operator backfills the new info via the
-- tenant settings dialog. New tenants created via /api/tenants will be
-- prompted to fill them in the New Tenant form (server-side schema treats
-- them as optional to preserve backwards compatibility with any external
-- tooling that POSTs to this endpoint).

ALTER TABLE "Tenant" ADD COLUMN "contactPhone" TEXT;
ALTER TABLE "Tenant" ADD COLUMN "contactAddress" TEXT;
