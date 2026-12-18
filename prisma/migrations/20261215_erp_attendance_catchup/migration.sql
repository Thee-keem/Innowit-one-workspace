-- DEF-014: ERP / Attendance schema catch-up (ADDITIVE ONLY, fully idempotent).
--
-- ROOT CAUSE this migration repairs
--   The baseline migration set never created 16 enum types and 24 tables that
--   prisma/schema.prisma declares (SupplierQuote, SupplierQuoteItem, RFQ, RFQItem,
--   PurchaseRequisition, RequisitionItem, PurchaseOrderItem, SalesOrderAllocation,
--   GRNItem, BOM*, WorkCenter, Production*, Asset*, Depreciation*, MaintenanceRecord,
--   _AssetDepreciationRuns). Any Prisma query touching those relations failed at the
--   database level, so the ERP and Attendance routes answered HTTP 500 instead of 200.
--
-- HOW IT WAS PRODUCED
--   1. prisma migrate diff --from-url <db at migration state> --to-schema-datamodel
--      prisma/schema.prisma --script     (authoritative, dependency-ordered DDL)
--   2. Reduced to the additive subset. The diff also emitted destructive repairs
--      (DROP TABLE, DROP COLUMN, DROP CONSTRAINT, DROP INDEX, ALTER COLUMN ... SET DATA
--      TYPE, RENAME, enum rebuild). Those were NOT included, and each ALTER TABLE was
--      re-split into individual clauses so a kept ADD COLUMN could never drag a
--      destructive clause along with it.
--
-- IDEMPOTENCY
--   CREATE TYPE     guarded by EXCEPTION WHEN duplicate_object
--   CREATE TABLE    IF NOT EXISTS
--   ADD COLUMN      IF NOT EXISTS
--   CREATE INDEX    IF NOT EXISTS
--   ADD CONSTRAINT  guarded by EXCEPTION WHEN duplicate_object
--   ADD ENUM VALUE  IF NOT EXISTS
--
-- KNOWN LIMITATION: ADD COLUMN ... NOT NULL without a default fails on a table that
-- already contains rows. On a fresh database (the DEF-014 evidence target) this is a
-- no-op, and on the current production database the affected tables are empty.

DO $$
BEGIN
    CREATE TYPE "RequisitionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CONVERTED_TO_RFQ');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "RFQStatus" AS ENUM ('DRAFT', 'ISSUED', 'CLOSED', 'AWARDED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "QuoteStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "POStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CANCELLED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "InspectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'QUARANTINED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "ProductionOrderStatus" AS ENUM ('PLANNED', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "IssueMethod" AS ENUM ('MANUAL', 'BACKFLUSH', 'PREFLUSH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "QualityStatus" AS ENUM ('PASS', 'FAIL', 'REWORK');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "OperationStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "AssetCategory" AS ENUM ('LAND', 'BUILDING', 'VEHICLE', 'EQUIPMENT', 'FURNITURE', 'IT_HARDWARE', 'SOFTWARE', 'LEASEHOLD_IMPROVEMENT', 'PLANT_MACHINERY', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "AssetStatus" AS ENUM ('DRAFT', 'ACTIVE', 'UNDER_MAINTENANCE', 'RETIRED', 'DISPOSED', 'TRANSFERRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "DepreciationMethod" AS ENUM ('STRAIGHT_LINE', 'DECLINING_BALANCE', 'SUM_OF_YEARS_DIGITS', 'UNITS_OF_PRODUCTION', 'NONE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "DepreciationRunStatus" AS ENUM ('DRAFT', 'CALCULATED', 'POSTED', 'REVERSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "DisposalMethod" AS ENUM ('SALE', 'SCRAP', 'DONATION', 'TRADE_IN', 'WRITE_OFF', 'LOSS', 'THEFT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "MaintenanceType" AS ENUM ('PREVENTIVE', 'CORRECTIVE', 'PREDICTIVE', 'EMERGENCY', 'INSPECTION', 'CALIBRATION');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    CREATE TYPE "DealStage_new" AS ENUM ('NEW_LEAD', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'APPROVED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'ALLOCATED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_ALLOCATED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'SHIPPED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_SHIPPED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'INVOICED';

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'CLOSED';

ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'TRANSFER_IN';

ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'TRANSFER_OUT';

ALTER TABLE "Bin" ADD COLUMN IF NOT EXISTS     "description" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "approvedAt" TIMESTAMP(3);

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "approvedBy" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "notes" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "quoteId" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "requisitionId" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "rfqId" TEXT;

ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS     "status" "POStatus" NOT NULL DEFAULT 'DRAFT';

ALTER TABLE "ReorderSuggestion" ADD COLUMN IF NOT EXISTS     "updatedAt" TIMESTAMP(3) NOT NULL;

ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS     "updatedAt" TIMESTAMP(3) NOT NULL;

ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS     "approvedAt" TIMESTAMP(3);

ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS     "approvedBy" TEXT;

ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS     "createdBy" TEXT;

ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS     "expectedDate" TIMESTAMP(3);

ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS     "notes" TEXT;

ALTER TABLE "SalesOrderItem" ADD COLUMN IF NOT EXISTS     "description" TEXT;

ALTER TABLE "StockMovement" ADD COLUMN IF NOT EXISTS     "landedCost" DECIMAL(14,2) NOT NULL DEFAULT 0.00;

CREATE TABLE IF NOT EXISTS "SalesOrderAllocation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "salesOrderLineId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "allocatedBy" TEXT NOT NULL,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesOrderAllocation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "description" TEXT,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 16.00,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "receivedQty" DECIMAL(12,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PurchaseRequisition" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "requisitionNo" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "departmentId" TEXT,
    "requiredDate" TIMESTAMP(3) NOT NULL,
    "status" "RequisitionStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "totalEstimated" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" "CurrencyCode" NOT NULL DEFAULT 'KES',
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedById" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseRequisition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RequisitionItem" (
    "id" TEXT NOT NULL,
    "requisitionId" TEXT NOT NULL,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'PCS',
    "estimatedUnitCost" DECIMAL(14,2) NOT NULL,
    "estimatedTotalCost" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "RequisitionItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RFQ" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "rfqNumber" TEXT NOT NULL,
    "requisitionId" TEXT NOT NULL,
    "status" "RFQStatus" NOT NULL DEFAULT 'DRAFT',
    "issuedDate" TIMESTAMP(3) NOT NULL,
    "closingDate" TIMESTAMP(3) NOT NULL,
    "terms" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RFQ_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RFQItem" (
    "id" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'PCS',
    "specs" TEXT,

    CONSTRAINT "RFQItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupplierQuote" (
    "id" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "quoteNumber" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "currency" "CurrencyCode" NOT NULL DEFAULT 'KES',
    "paymentTerms" INTEGER,
    "notes" TEXT,
    "selectedAt" TIMESTAMP(3),
    "selectedById" TEXT,
    "selectionReason" TEXT,

    CONSTRAINT "SupplierQuote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupplierQuoteItem" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "totalPrice" DECIMAL(14,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 16.00,
    "notes" TEXT,

    CONSTRAINT "SupplierQuoteItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GRNItem" (
    "id" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "purchaseOrderItemId" TEXT,
    "productId" TEXT NOT NULL,
    "orderedQty" DECIMAL(12,2) NOT NULL,
    "receivedQty" DECIMAL(12,2) NOT NULL,
    "acceptedQty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "rejectedQty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "landedCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "batchId" TEXT,
    "serialNumbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expiryDate" TIMESTAMP(3),
    "binId" TEXT,
    "inspectionStatus" "InspectionStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,

    CONSTRAINT "GRNItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BOM" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT '1.0',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "BOM_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BOMLine" (
    "id" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitOfMeasure" TEXT NOT NULL DEFAULT 'PCS',
    "scrapRate" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "lineNumber" INTEGER NOT NULL,
    "isPhantom" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BOMLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BOMOperation" (
    "id" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "operationNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "workCenterId" TEXT,
    "setupTimeMinutes" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "runTimeMinutes" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "quantityPerCycle" INTEGER NOT NULL DEFAULT 1,
    "isOutsourced" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BOMOperation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WorkCenter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "capacityPerDay" DECIMAL(8,2) NOT NULL DEFAULT 480,
    "costPerHour" DECIMAL(14,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkCenter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ProductionOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "status" "ProductionOrderStatus" NOT NULL DEFAULT 'PLANNED',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "plannedQty" DECIMAL(12,2) NOT NULL,
    "completedQty" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "scrapQty" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "startDate" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "actualStartDate" TIMESTAMP(3),
    "actualEndDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "ProductionOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ProductionMaterialIssue" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "bomLineId" TEXT,
    "plannedQty" DECIMAL(12,2) NOT NULL,
    "issuedQty" DECIMAL(12,2) NOT NULL,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,
    "issueMethod" "IssueMethod" NOT NULL DEFAULT 'MANUAL',
    "referenceDoc" TEXT,
    "issuedAt" TIMESTAMP(3),
    "issuedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionMaterialIssue_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ProductionOutput" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,
    "qualityStatus" "QualityStatus" NOT NULL DEFAULT 'PASS',
    "referenceDoc" TEXT,
    "completedAt" TIMESTAMP(3),
    "completedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionOutput_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ProductionOperation" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "bomOperationId" TEXT,
    "operationNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "workCenterId" TEXT,
    "status" "OperationStatus" NOT NULL DEFAULT 'PENDING',
    "plannedStartTime" TIMESTAMP(3),
    "plannedEndTime" TIMESTAMP(3),
    "actualStartTime" TIMESTAMP(3),
    "actualEndTime" TIMESTAMP(3),
    "setupTimeMinutes" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "runTimeMinutes" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "completedQty" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "scrapQty" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "assignedTo" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionOperation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Asset" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT,
    "assetNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "AssetCategory" NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'DRAFT',
    "acquisitionDate" TIMESTAMP(3) NOT NULL,
    "acquisitionCost" DECIMAL(14,2) NOT NULL,
    "residualValue" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "usefulLifeMonths" INTEGER NOT NULL,
    "depreciationMethod" "DepreciationMethod" NOT NULL DEFAULT 'STRAIGHT_LINE',
    "depreciationRate" DECIMAL(5,2),
    "accumulatedDepreciation" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "lastDepreciationDate" TIMESTAMP(3),
    "nextDepreciationDate" TIMESTAMP(3),
    "location" TEXT,
    "assignedTo" TEXT,
    "costCentreId" TEXT,
    "serialNumber" TEXT,
    "barcode" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "warrantyExpiryDate" TIMESTAMP(3),
    "assetAccountId" TEXT NOT NULL,
    "accumulatedDepAccountId" TEXT NOT NULL,
    "depreciationExpenseId" TEXT NOT NULL,
    "disposedAt" TIMESTAMP(3),
    "disposalMethod" "DisposalMethod",
    "disposalProceeds" DECIMAL(14,2),
    "gainLossOnDisposal" DECIMAL(14,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "postedBy" TEXT,
    "postedAt" TIMESTAMP(3),

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DepreciationRun" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "runDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "DepreciationRunStatus" NOT NULL DEFAULT 'DRAFT',
    "totalDepreciation" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "assetCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "postedBy" TEXT,
    "postedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "postedJournalId" TEXT,

    CONSTRAINT "DepreciationRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DepreciationEntry" (
    "id" TEXT NOT NULL,
    "depreciationRunId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "periodDepreciation" DECIMAL(14,2) NOT NULL,
    "accumulatedDepreciation" DECIMAL(14,2) NOT NULL,
    "bookValueBefore" DECIMAL(14,2) NOT NULL,
    "bookValueAfter" DECIMAL(14,2) NOT NULL,
    "daysInPeriod" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepreciationEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DepreciationSchedule" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "scheduledDepreciation" DECIMAL(14,2) NOT NULL,
    "accumulatedDepreciation" DECIMAL(14,2) NOT NULL,
    "bookValue" DECIMAL(14,2) NOT NULL,
    "isPosted" BOOLEAN NOT NULL DEFAULT false,
    "postedRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepreciationSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AssetTransfer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "fromBranchId" TEXT,
    "toBranchId" TEXT,
    "fromCostCentreId" TEXT,
    "toCostCentreId" TEXT,
    "fromEmployeeId" TEXT,
    "toEmployeeId" TEXT,
    "transferDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "notes" TEXT,
    "authorizedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetTransfer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MaintenanceRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "maintenanceDate" TIMESTAMP(3) NOT NULL,
    "maintenanceType" "MaintenanceType" NOT NULL,
    "description" TEXT NOT NULL,
    "cost" DECIMAL(14,2) NOT NULL,
    "performedBy" TEXT,
    "vendorId" TEXT,
    "nextMaintenanceDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "_AssetDepreciationRuns" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "SalesOrderAllocation_organizationId_idx" ON "SalesOrderAllocation"("organizationId");

CREATE INDEX IF NOT EXISTS "SalesOrderAllocation_salesOrderId_idx" ON "SalesOrderAllocation"("salesOrderId");

CREATE INDEX IF NOT EXISTS "SalesOrderAllocation_salesOrderLineId_idx" ON "SalesOrderAllocation"("salesOrderLineId");

CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");

CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_productId_idx" ON "PurchaseOrderItem"("productId");

CREATE INDEX IF NOT EXISTS "PurchaseRequisition_organizationId_status_idx" ON "PurchaseRequisition"("organizationId", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_organizationId_requisitionNo_key" ON "PurchaseRequisition"("organizationId", "requisitionNo");

CREATE INDEX IF NOT EXISTS "RequisitionItem_requisitionId_idx" ON "RequisitionItem"("requisitionId");

CREATE UNIQUE INDEX IF NOT EXISTS "RFQ_requisitionId_key" ON "RFQ"("requisitionId");

CREATE INDEX IF NOT EXISTS "RFQ_organizationId_status_idx" ON "RFQ"("organizationId", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "RFQ_organizationId_rfqNumber_key" ON "RFQ"("organizationId", "rfqNumber");

CREATE INDEX IF NOT EXISTS "RFQItem_rfqId_idx" ON "RFQItem"("rfqId");

CREATE INDEX IF NOT EXISTS "SupplierQuote_rfqId_idx" ON "SupplierQuote"("rfqId");

CREATE INDEX IF NOT EXISTS "SupplierQuote_supplierId_idx" ON "SupplierQuote"("supplierId");

CREATE INDEX IF NOT EXISTS "SupplierQuoteItem_quoteId_idx" ON "SupplierQuoteItem"("quoteId");

CREATE INDEX IF NOT EXISTS "GRNItem_grnId_idx" ON "GRNItem"("grnId");

CREATE INDEX IF NOT EXISTS "GRNItem_productId_idx" ON "GRNItem"("productId");

CREATE INDEX IF NOT EXISTS "BOM_productId_idx" ON "BOM"("productId");

CREATE INDEX IF NOT EXISTS "BOM_isActive_idx" ON "BOM"("isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "BOM_organizationId_productId_version_key" ON "BOM"("organizationId", "productId", "version");

CREATE INDEX IF NOT EXISTS "BOMLine_bomId_idx" ON "BOMLine"("bomId");

CREATE INDEX IF NOT EXISTS "BOMLine_productId_idx" ON "BOMLine"("productId");

CREATE UNIQUE INDEX IF NOT EXISTS "BOMLine_bomId_productId_key" ON "BOMLine"("bomId", "productId");

CREATE INDEX IF NOT EXISTS "BOMOperation_bomId_idx" ON "BOMOperation"("bomId");

CREATE UNIQUE INDEX IF NOT EXISTS "BOMOperation_bomId_operationNumber_key" ON "BOMOperation"("bomId", "operationNumber");

CREATE INDEX IF NOT EXISTS "WorkCenter_organizationId_idx" ON "WorkCenter"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS "WorkCenter_organizationId_code_key" ON "WorkCenter"("organizationId", "code");

CREATE INDEX IF NOT EXISTS "ProductionOrder_organizationId_status_idx" ON "ProductionOrder"("organizationId", "status");

CREATE INDEX IF NOT EXISTS "ProductionOrder_productId_idx" ON "ProductionOrder"("productId");

CREATE INDEX IF NOT EXISTS "ProductionOrder_dueDate_idx" ON "ProductionOrder"("dueDate");

CREATE UNIQUE INDEX IF NOT EXISTS "ProductionOrder_organizationId_orderNumber_key" ON "ProductionOrder"("organizationId", "orderNumber");

CREATE INDEX IF NOT EXISTS "ProductionMaterialIssue_productionOrderId_idx" ON "ProductionMaterialIssue"("productionOrderId");

CREATE INDEX IF NOT EXISTS "ProductionMaterialIssue_productId_idx" ON "ProductionMaterialIssue"("productId");

CREATE INDEX IF NOT EXISTS "ProductionOutput_productionOrderId_idx" ON "ProductionOutput"("productionOrderId");

CREATE INDEX IF NOT EXISTS "ProductionOutput_productId_idx" ON "ProductionOutput"("productId");

CREATE INDEX IF NOT EXISTS "ProductionOperation_productionOrderId_idx" ON "ProductionOperation"("productionOrderId");

CREATE INDEX IF NOT EXISTS "ProductionOperation_workCenterId_idx" ON "ProductionOperation"("workCenterId");

CREATE UNIQUE INDEX IF NOT EXISTS "ProductionOperation_productionOrderId_operationNumber_key" ON "ProductionOperation"("productionOrderId", "operationNumber");

CREATE INDEX IF NOT EXISTS "Asset_organizationId_status_idx" ON "Asset"("organizationId", "status");

CREATE INDEX IF NOT EXISTS "Asset_organizationId_category_idx" ON "Asset"("organizationId", "category");

CREATE INDEX IF NOT EXISTS "Asset_assignedTo_idx" ON "Asset"("assignedTo");

CREATE INDEX IF NOT EXISTS "Asset_costCentreId_idx" ON "Asset"("costCentreId");

CREATE UNIQUE INDEX IF NOT EXISTS "Asset_organizationId_assetNumber_key" ON "Asset"("organizationId", "assetNumber");

CREATE INDEX IF NOT EXISTS "DepreciationRun_organizationId_status_idx" ON "DepreciationRun"("organizationId", "status");

CREATE INDEX IF NOT EXISTS "DepreciationRun_runDate_idx" ON "DepreciationRun"("runDate");

CREATE UNIQUE INDEX IF NOT EXISTS "DepreciationRun_organizationId_periodId_key" ON "DepreciationRun"("organizationId", "periodId");

CREATE INDEX IF NOT EXISTS "DepreciationEntry_assetId_idx" ON "DepreciationEntry"("assetId");

CREATE UNIQUE INDEX IF NOT EXISTS "DepreciationEntry_depreciationRunId_assetId_key" ON "DepreciationEntry"("depreciationRunId", "assetId");

CREATE INDEX IF NOT EXISTS "DepreciationSchedule_assetId_periodStart_idx" ON "DepreciationSchedule"("assetId", "periodStart");

CREATE INDEX IF NOT EXISTS "DepreciationSchedule_periodStart_periodEnd_idx" ON "DepreciationSchedule"("periodStart", "periodEnd");

CREATE UNIQUE INDEX IF NOT EXISTS "DepreciationSchedule_assetId_periodStart_periodEnd_key" ON "DepreciationSchedule"("assetId", "periodStart", "periodEnd");

CREATE INDEX IF NOT EXISTS "AssetTransfer_organizationId_assetId_idx" ON "AssetTransfer"("organizationId", "assetId");

CREATE INDEX IF NOT EXISTS "AssetTransfer_transferDate_idx" ON "AssetTransfer"("transferDate");

CREATE INDEX IF NOT EXISTS "MaintenanceRecord_organizationId_assetId_idx" ON "MaintenanceRecord"("organizationId", "assetId");

CREATE INDEX IF NOT EXISTS "MaintenanceRecord_maintenanceDate_idx" ON "MaintenanceRecord"("maintenanceDate");

CREATE UNIQUE INDEX IF NOT EXISTS "_AssetDepreciationRuns_AB_unique" ON "_AssetDepreciationRuns"("A", "B");

CREATE INDEX IF NOT EXISTS "_AssetDepreciationRuns_B_index" ON "_AssetDepreciationRuns"("B");

CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_directKey_key" ON "Conversation"("directKey");

CREATE INDEX IF NOT EXISTS "Conversation_directKey_idx" ON "Conversation"("directKey");

CREATE INDEX IF NOT EXISTS "CustomerContact_customerId_idx" ON "CustomerContact"("customerId");

CREATE INDEX IF NOT EXISTS "Deal_customerId_idx" ON "Deal"("customerId");

CREATE INDEX IF NOT EXISTS "Deal_assignedToId_idx" ON "Deal"("assignedToId");

CREATE INDEX IF NOT EXISTS "Deal_stage_idx" ON "Deal"("stage");

CREATE INDEX IF NOT EXISTS "Deal_expectedCloseDate_idx" ON "Deal"("expectedCloseDate");

CREATE INDEX IF NOT EXISTS "Deal_createdAt_idx" ON "Deal"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "Message_idempotencyKey_key" ON "Message"("idempotencyKey");

CREATE INDEX IF NOT EXISTS "Message_organizationId_channelId_createdAt_idx" ON "Message"("organizationId", "channelId", "createdAt");

CREATE INDEX IF NOT EXISTS "Message_organizationId_recipientId_createdAt_idx" ON "Message"("organizationId", "recipientId", "createdAt");

CREATE INDEX IF NOT EXISTS "Message_idempotencyKey_senderId_channelId_idx" ON "Message"("idempotencyKey", "senderId", "channelId");

CREATE INDEX IF NOT EXISTS "Message_idempotencyKey_senderId_recipientId_idx" ON "Message"("idempotencyKey", "senderId", "recipientId");

CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "ProductCostLayer_remainingQty_idx" ON "ProductCostLayer"("remainingQty");

CREATE INDEX IF NOT EXISTS "PurchaseOrder_status_idx" ON "PurchaseOrder"("status");

CREATE INDEX IF NOT EXISTS "ReorderRule_organizationId_idx" ON "ReorderRule"("organizationId");

CREATE INDEX IF NOT EXISTS "ReorderRule_productId_idx" ON "ReorderRule"("productId");

CREATE INDEX IF NOT EXISTS "ReorderSuggestion_productId_idx" ON "ReorderSuggestion"("productId");

CREATE INDEX IF NOT EXISTS "Reservation_organizationId_productId_warehouseId_status_idx" ON "Reservation"("organizationId", "productId", "warehouseId", "status");

CREATE INDEX IF NOT EXISTS "Reservation_sourceDocumentId_idx" ON "Reservation"("sourceDocumentId");

CREATE INDEX IF NOT EXISTS "SalesOrder_warehouseId_idx" ON "SalesOrder"("warehouseId");

CREATE INDEX IF NOT EXISTS "Task_dueDate_idx" ON "Task"("dueDate");

DO $$
BEGIN
    ALTER TABLE "ReadCursor" ADD CONSTRAINT "ReadCursor_lastReadMessageId_fkey" FOREIGN KEY ("lastReadMessageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Customer" ADD CONSTRAINT "Customer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Bin" ADD CONSTRAINT "Bin_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "WarehouseStock" ADD CONSTRAINT "WarehouseStock_binId_fkey" FOREIGN KEY ("binId") REFERENCES "Bin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductCostLayer" ADD CONSTRAINT "ProductCostLayer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductCostLayer" ADD CONSTRAINT "ProductCostLayer_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_binId_fkey" FOREIGN KEY ("binId") REFERENCES "Bin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ReorderRule" ADD CONSTRAINT "ReorderRule_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ReorderSuggestion" ADD CONSTRAINT "ReorderSuggestion_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ReorderSuggestion" ADD CONSTRAINT "ReorderSuggestion_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_warehouseId_organizationId_fkey" FOREIGN KEY ("warehouseId", "organizationId") REFERENCES "Warehouse"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_binId_fkey" FOREIGN KEY ("binId") REFERENCES "Bin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferOperation" ADD CONSTRAINT "StockTransferOperation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferOperation" ADD CONSTRAINT "StockTransferOperation_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferOperation" ADD CONSTRAINT "StockTransferOperation_destWarehouseId_fkey" FOREIGN KEY ("destWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferLine" ADD CONSTRAINT "StockTransferLine_transferOperationId_fkey" FOREIGN KEY ("transferOperationId") REFERENCES "StockTransferOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferLine" ADD CONSTRAINT "StockTransferLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferLine" ADD CONSTRAINT "StockTransferLine_outMovementId_fkey" FOREIGN KEY ("outMovementId") REFERENCES "StockMovement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "StockTransferLine" ADD CONSTRAINT "StockTransferLine_inMovementId_fkey" FOREIGN KEY ("inMovementId") REFERENCES "StockMovement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SalesOrderAllocation" ADD CONSTRAINT "SalesOrderAllocation_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "SalesOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SalesOrderAllocation" ADD CONSTRAINT "SalesOrderAllocation_salesOrderLineId_fkey" FOREIGN KEY ("salesOrderLineId") REFERENCES "SalesOrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "RFQ"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "SupplierQuote"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RequisitionItem" ADD CONSTRAINT "RequisitionItem_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RequisitionItem" ADD CONSTRAINT "RequisitionItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RFQ" ADD CONSTRAINT "RFQ_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RFQ" ADD CONSTRAINT "RFQ_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RFQItem" ADD CONSTRAINT "RFQItem_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "RFQ"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "RFQItem" ADD CONSTRAINT "RFQItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SupplierQuote" ADD CONSTRAINT "SupplierQuote_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "RFQ"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SupplierQuote" ADD CONSTRAINT "SupplierQuote_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SupplierQuoteItem" ADD CONSTRAINT "SupplierQuoteItem_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "SupplierQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SupplierQuoteItem" ADD CONSTRAINT "SupplierQuoteItem_rfqItemId_fkey" FOREIGN KEY ("rfqItemId") REFERENCES "RFQItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceiptNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "PurchaseOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "GRNItem" ADD CONSTRAINT "GRNItem_binId_fkey" FOREIGN KEY ("binId") REFERENCES "Bin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "SupplierBill" ADD CONSTRAINT "SupplierBill_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOM" ADD CONSTRAINT "BOM_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOM" ADD CONSTRAINT "BOM_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOMLine" ADD CONSTRAINT "BOMLine_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BOM"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOMLine" ADD CONSTRAINT "BOMLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOMOperation" ADD CONSTRAINT "BOMOperation_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BOM"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "BOMOperation" ADD CONSTRAINT "BOMOperation_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "WorkCenter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "WorkCenter" ADD CONSTRAINT "WorkCenter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BOM"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionMaterialIssue" ADD CONSTRAINT "ProductionMaterialIssue_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionMaterialIssue" ADD CONSTRAINT "ProductionMaterialIssue_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionMaterialIssue" ADD CONSTRAINT "ProductionMaterialIssue_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionMaterialIssue" ADD CONSTRAINT "ProductionMaterialIssue_bomLineId_fkey" FOREIGN KEY ("bomLineId") REFERENCES "BOMLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOutput" ADD CONSTRAINT "ProductionOutput_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOutput" ADD CONSTRAINT "ProductionOutput_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOutput" ADD CONSTRAINT "ProductionOutput_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOperation" ADD CONSTRAINT "ProductionOperation_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOperation" ADD CONSTRAINT "ProductionOperation_bomOperationId_fkey" FOREIGN KEY ("bomOperationId") REFERENCES "BOMOperation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "ProductionOperation" ADD CONSTRAINT "ProductionOperation_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "WorkCenter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Asset" ADD CONSTRAINT "Asset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Asset" ADD CONSTRAINT "Asset_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "Asset" ADD CONSTRAINT "Asset_costCentreId_fkey" FOREIGN KEY ("costCentreId") REFERENCES "CostCentre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationRun" ADD CONSTRAINT "DepreciationRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationRun" ADD CONSTRAINT "DepreciationRun_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationRun" ADD CONSTRAINT "DepreciationRun_postedJournalId_fkey" FOREIGN KEY ("postedJournalId") REFERENCES "JournalEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationEntry" ADD CONSTRAINT "DepreciationEntry_depreciationRunId_fkey" FOREIGN KEY ("depreciationRunId") REFERENCES "DepreciationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationEntry" ADD CONSTRAINT "DepreciationEntry_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationSchedule" ADD CONSTRAINT "DepreciationSchedule_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "DepreciationSchedule" ADD CONSTRAINT "DepreciationSchedule_postedRunId_fkey" FOREIGN KEY ("postedRunId") REFERENCES "DepreciationRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_fromBranchId_fkey" FOREIGN KEY ("fromBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_toBranchId_fkey" FOREIGN KEY ("toBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_fromCostCentreId_fkey" FOREIGN KEY ("fromCostCentreId") REFERENCES "CostCentre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_toCostCentreId_fkey" FOREIGN KEY ("toCostCentreId") REFERENCES "CostCentre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_fromEmployeeId_fkey" FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_toEmployeeId_fkey" FOREIGN KEY ("toEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_authorizedBy_fkey" FOREIGN KEY ("authorizedBy") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "_AssetDepreciationRuns" ADD CONSTRAINT "_AssetDepreciationRuns_A_fkey" FOREIGN KEY ("A") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

DO $$
BEGIN
    ALTER TABLE "_AssetDepreciationRuns" ADD CONSTRAINT "_AssetDepreciationRuns_B_fkey" FOREIGN KEY ("B") REFERENCES "DepreciationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;

