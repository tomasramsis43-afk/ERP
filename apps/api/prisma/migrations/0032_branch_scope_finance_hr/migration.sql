-- Branch isolation for treasury, ledger and HR.
-- Existing rows keep branchId NULL (visible to system-wide users only) unless an owner can be derived.
ALTER TABLE "FinancialAccount" ADD COLUMN "branchId" TEXT;
ALTER TABLE "JournalEntry"     ADD COLUMN "branchId" TEXT;
ALTER TABLE "PayrollRun"       ADD COLUMN "branchId" TEXT;
ALTER TABLE "Employee"         ADD COLUMN "branchId" TEXT;

CREATE INDEX "FinancialAccount_branchId_idx" ON "FinancialAccount"("branchId");
CREATE INDEX "JournalEntry_branchId_idx"     ON "JournalEntry"("branchId");
CREATE INDEX "PayrollRun_branchId_idx"       ON "PayrollRun"("branchId");
CREATE INDEX "Employee_branchId_idx"         ON "Employee"("branchId");

ALTER TABLE "FinancialAccount" ADD CONSTRAINT "FinancialAccount_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "JournalEntry"     ADD CONSTRAINT "JournalEntry_branchId_fkey"     FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PayrollRun"       ADD CONSTRAINT "PayrollRun_branchId_fkey"       FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Employee"         ADD CONSTRAINT "Employee_branchId_fkey"         FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill from the user who created / is linked to the row.
UPDATE "JournalEntry" j SET "branchId" = u."branchId" FROM "User" u WHERE j."createdById" = u."id" AND u."branchId" IS NOT NULL;
UPDATE "PayrollRun"   r SET "branchId" = u."branchId" FROM "User" u WHERE r."createdById" = u."id" AND u."branchId" IS NOT NULL;
UPDATE "Employee"     e SET "branchId" = u."branchId" FROM "User" u WHERE e."userId"      = u."id" AND u."branchId" IS NOT NULL;
UPDATE "FinancialAccount" f SET "branchId" = u."branchId"
  FROM "Representative" r JOIN "User" u ON u."id" = r."userId"
  WHERE r."financialAccountId" = f."id" AND u."branchId" IS NOT NULL;
