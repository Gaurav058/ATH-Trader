-- AlterTable: Add mustChangePassword flag to User
-- When a broker resets a client's password, this flag is set to true.
-- The client is then forced to change their password on next login.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
