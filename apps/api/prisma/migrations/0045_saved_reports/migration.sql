-- Saved reports: a user's named report + filter set (relative preset or fixed dates), reusable later.
-- Purpose: let users re-open a report with the same settings without re-entering filters.
-- Compatibility: additive only (one new table, no change to existing tables or APIs).
-- Rollback: DROP TABLE "SavedReport";  (no other object depends on it)

CREATE TABLE "SavedReport" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT DEFAULT default_org_id(),

    CONSTRAINT "SavedReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedReport_organizationId_createdById_name_key" ON "SavedReport"("organizationId", "createdById", "name");
CREATE INDEX "SavedReport_organizationId_createdById_idx" ON "SavedReport"("organizationId", "createdById");
CREATE INDEX "SavedReport_organizationId_isShared_idx" ON "SavedReport"("organizationId", "isShared");
