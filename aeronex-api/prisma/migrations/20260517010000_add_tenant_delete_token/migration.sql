-- TenantDeleteToken
-- ─────────────────
-- Tracks pending tenant-deletion requests pending super-admin confirmation
-- via signed-link click in the notification email. Raw token is never stored —
-- we store sha256(token) and compare on confirm. Tokens have a short TTL
-- (30 minutes by default in the route handler) and are single-use.
--
-- Design notes:
--   - tenantId is a free-text reference (NOT a foreign key) so the row can
--     outlive the tenant — useful when the confirm email arrives after the
--     row has already been deleted (rare but possible if the operator clicks
--     a stale link, or fires two delete-requests).
--   - requestedByUserId is also free-text (audit value) — not FK'd, again so
--     operator account changes don't break the audit trail.
--   - reason is captured at request time and surfaced in the confirm UI so
--     the super-admin sees WHY before clicking "Confirm Deletion".

CREATE TABLE "TenantDeleteToken" (
    "id"                TEXT NOT NULL,
    "tenantId"          TEXT NOT NULL,
    "tokenHash"         TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "requestedByLabel"  TEXT NOT NULL,
    "reason"            TEXT NOT NULL,
    "expiresAt"         TIMESTAMP(3) NOT NULL,
    "consumedAt"        TIMESTAMP(3),
    "cancelledAt"       TIMESTAMP(3),
    "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantDeleteToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantDeleteToken_tokenHash_key" ON "TenantDeleteToken"("tokenHash");
CREATE INDEX "TenantDeleteToken_tenantId_idx" ON "TenantDeleteToken"("tenantId");
CREATE INDEX "TenantDeleteToken_expiresAt_idx" ON "TenantDeleteToken"("expiresAt");
