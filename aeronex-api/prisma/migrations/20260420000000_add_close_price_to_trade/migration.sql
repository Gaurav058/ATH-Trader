-- Add closePrice column to Trade table
ALTER TABLE "Trade" ADD COLUMN IF NOT EXISTS "closePrice" DECIMAL(14,5) NULL;
