BEGIN;

-- Payroll periods are unique within an organization, not globally.
-- Payroll is a company-wide operation; branch-scoped operators cannot create a partial
-- payroll run that would block or overlap the organization's full payroll.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "PayrollRun" WHERE "organizationId" IS NULL) THEN
    RAISE EXCEPTION 'Cannot scope payroll runs: organizationId is NULL on existing rows';
  END IF;
END $$;

DROP INDEX IF EXISTS "PayrollRun_period_key";
ALTER TABLE "PayrollRun" ALTER COLUMN "organizationId" SET NOT NULL;
CREATE UNIQUE INDEX "PayrollRun_organizationId_period_key"
  ON "PayrollRun"("organizationId", "period");

COMMIT;
