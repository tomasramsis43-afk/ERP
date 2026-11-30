BEGIN;

-- Employee codes are local to each organization, like branch-specific HR records.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Employee" WHERE "organizationId" IS NULL) THEN
    RAISE EXCEPTION 'Cannot scope employee codes: organizationId is NULL on existing rows';
  END IF;
END $$;

DROP INDEX IF EXISTS "Employee_code_key";
ALTER TABLE "Employee" ALTER COLUMN "organizationId" SET NOT NULL;
CREATE UNIQUE INDEX "Employee_organizationId_code_key"
  ON "Employee"("organizationId", "code");

COMMIT;
