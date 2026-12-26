-- Manufacturing: item roles, recipes (BOM), production orders and their costs.
-- CreateEnum
CREATE TYPE "ProductItemType" AS ENUM ('TRADE', 'RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED');

-- CreateEnum
CREATE TYPE "ProductionOrderStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProductionCostKind" AS ENUM ('LABOUR', 'OVERHEAD');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MovementType" ADD VALUE 'PRODUCTION_IN';
ALTER TYPE "MovementType" ADD VALUE 'PRODUCTION_OUT';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "itemType" "ProductItemType" NOT NULL DEFAULT 'TRADE';

-- CreateTable
CREATE TABLE "Bom" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "outputQty" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "wastePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "labourPerUnit" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "overheadPerUnit" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT DEFAULT default_org_id(),

    CONSTRAINT "Bom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BomLine" (
    "id" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "wholeUnits" BOOLEAN NOT NULL DEFAULT false,
    "organizationId" TEXT DEFAULT default_org_id(),

    CONSTRAINT "BomLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionOrder" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "status" "ProductionOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "bomId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "plannedQty" DECIMAL(18,4) NOT NULL,
    "goodQty" DECIMAL(18,4),
    "materialWarehouseId" TEXT NOT NULL,
    "outputWarehouseId" TEXT NOT NULL,
    "orderDate" DATE NOT NULL,
    "issuedDate" DATE,
    "completedDate" DATE,
    "batchNo" TEXT,
    "expiryDate" DATE,
    "estimatedCost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "materialCost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "labourCost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "overheadCost" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(18,4),
    "note" TEXT,
    "cancelReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT DEFAULT default_org_id(),
    "branchId" TEXT,

    CONSTRAINT "ProductionOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionOrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "requiredQty" DECIMAL(18,4) NOT NULL,
    "issuedQty" DECIMAL(18,4),
    "unitCost" DECIMAL(18,4),
    "organizationId" TEXT DEFAULT default_org_id(),

    CONSTRAINT "ProductionOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionCost" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "kind" "ProductionCostKind" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "costDate" DATE NOT NULL,
    "note" TEXT,
    "idempotencyKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT DEFAULT default_org_id(),

    CONSTRAINT "ProductionCost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bom_number_key" ON "Bom"("number");

-- CreateIndex
CREATE INDEX "Bom_productId_idx" ON "Bom"("productId");

-- CreateIndex
CREATE INDEX "Bom_organizationId_idx" ON "Bom"("organizationId");

-- CreateIndex
CREATE INDEX "BomLine_productId_idx" ON "BomLine"("productId");

-- CreateIndex
CREATE INDEX "BomLine_organizationId_idx" ON "BomLine"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "BomLine_bomId_productId_key" ON "BomLine"("bomId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionOrder_number_key" ON "ProductionOrder"("number");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionOrder_idempotencyKey_key" ON "ProductionOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ProductionOrder_status_orderDate_idx" ON "ProductionOrder"("status", "orderDate");

-- CreateIndex
CREATE INDEX "ProductionOrder_productId_idx" ON "ProductionOrder"("productId");

-- CreateIndex
CREATE INDEX "ProductionOrder_bomId_idx" ON "ProductionOrder"("bomId");

-- CreateIndex
CREATE INDEX "ProductionOrder_materialWarehouseId_idx" ON "ProductionOrder"("materialWarehouseId");

-- CreateIndex
CREATE INDEX "ProductionOrder_outputWarehouseId_idx" ON "ProductionOrder"("outputWarehouseId");

-- CreateIndex
CREATE INDEX "ProductionOrder_organizationId_idx" ON "ProductionOrder"("organizationId");

-- CreateIndex
CREATE INDEX "ProductionOrder_branchId_idx" ON "ProductionOrder"("branchId");

-- CreateIndex
CREATE INDEX "ProductionOrderLine_productId_idx" ON "ProductionOrderLine"("productId");

-- CreateIndex
CREATE INDEX "ProductionOrderLine_organizationId_idx" ON "ProductionOrderLine"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionOrderLine_orderId_productId_key" ON "ProductionOrderLine"("orderId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionCost_idempotencyKey_key" ON "ProductionCost"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ProductionCost_orderId_idx" ON "ProductionCost"("orderId");

-- CreateIndex
CREATE INDEX "ProductionCost_organizationId_idx" ON "ProductionCost"("organizationId");

-- AddForeignKey
ALTER TABLE "Bom" ADD CONSTRAINT "Bom_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BomLine" ADD CONSTRAINT "BomLine_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "Bom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BomLine" ADD CONSTRAINT "BomLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "Bom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_materialWarehouseId_fkey" FOREIGN KEY ("materialWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_outputWarehouseId_fkey" FOREIGN KEY ("outputWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrderLine" ADD CONSTRAINT "ProductionOrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrderLine" ADD CONSTRAINT "ProductionOrderLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionCost" ADD CONSTRAINT "ProductionCost_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Accounts used by production postings, for every company that already has a chart of accounts.
-- (New companies get them from the default chart.)
INSERT INTO "Account" ("id", "code", "nameAr", "nameEn", "type", "normalBalance", "isPostable", "parentId", "organizationId")
SELECT gen_random_uuid()::text, v.code, v.name_ar, v.name_en, v.type::"AccountType", 'DEBIT'::"NormalBalance", true, p."id", p."organizationId"
FROM (VALUES
  ('181', 'إنتاج تحت التشغيل', 'Work in Progress', 'ASSET', '1'),
  ('631', 'أجور إنتاج محمّلة على المنتجات', 'Production Labour Absorbed', 'EXPENSE', '5'),
  ('632', 'مصاريف تشغيل محمّلة على المنتجات', 'Production Overhead Absorbed', 'EXPENSE', '5')
) AS v(code, name_ar, name_en, type, parent)
JOIN "Account" p ON p."code" = v.parent
WHERE NOT EXISTS (
  SELECT 1 FROM "Account" a WHERE a."code" = v.code AND a."organizationId" IS NOT DISTINCT FROM p."organizationId"
);
