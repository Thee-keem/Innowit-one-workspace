-- Phase 5 procurement core tables (forward-only repair).
--
-- Context
-- -------
-- `20261128_phase5_idempotency` ALTERs "Shipment" and "ThreeWayMatch", and
-- `20261202174517_add_sales_returns` references "Shipment". No earlier
-- migration ever created those tables, so a fresh `prisma migrate deploy`
-- aborted with P3018 / 42P01 (relation "Shipment" does not exist) and the
-- desktop app could never finish first-run initialization.
--
-- This migration is additive and idempotent:
--   * It is ordered BEFORE 20261128_phase5_idempotency (20261127 < 20261128),
--     so fresh databases get the tables before that migration runs.
--   * Databases that already applied 20261128 (with the tables created out of
--     band) are unaffected: every statement is guarded, so applying this
--     migration to them is a no-op.
--   * No previously applied migration is edited, renumbered, or deleted, and
--     no existing data is modified.
--
-- "GoodsReceiptNote" is included because ThreeWayMatch declares a foreign key
-- to it in prisma/schema.prisma; the other table dependencies
-- (Organization, Branch, PurchaseOrder, Supplier, Warehouse, SalesOrder,
-- Product, SupplierBill) already exist in the 0_init / phase4 migrations.
-- The broader set of schema.prisma models that still lack migrations (for
-- example GRNItem, PurchaseOrderItem, PurchaseRequisition) is tracked
-- separately and intentionally not created here.

-- ============================================================================
-- 1. Enums
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE "ShipmentStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "GRNStatus" AS ENUM ('PENDING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED', 'CLOSED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MatchStatus" AS ENUM ('PENDING', 'EXACT_MATCH', 'QTY_VARIANCE', 'PRICE_VARIANCE', 'BOTH_VARIANCE', 'APPROVED_EXCEPTION', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MatchType" AS ENUM ('INVENTORY', 'SERVICE', 'ASSET');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 2. Tables (shapes mirror prisma/schema.prisma)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "GoodsReceiptNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "grnNumber" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "receivedDate" TIMESTAMP(3) NOT NULL,
    "status" "GRNStatus" NOT NULL DEFAULT 'PENDING_INSPECTION',
    "receivedById" TEXT NOT NULL,
    "inspectedById" TEXT,
    "inspectedAt" TIMESTAMP(3),
    "warehouseId" TEXT NOT NULL,
    "notes" TEXT,
    "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "postedJournalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoodsReceiptNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Shipment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "warehouseId" TEXT,
    "shipmentNumber" TEXT NOT NULL,
    "referenceDocument" TEXT,
    "notes" TEXT,
    "trackingNumber" TEXT,
    "carrier" TEXT,
    "shippedBy" TEXT NOT NULL,
    "shippedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idempotencyKey" TEXT,
    "payloadHash" TEXT,

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ShipmentLine" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "batchId" TEXT,
    "serialNumbers" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "ShipmentLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ThreeWayMatch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierBillId" TEXT NOT NULL,
    "purchaseOrderId" TEXT,
    "grnId" TEXT,
    "status" "MatchStatus" NOT NULL DEFAULT 'PENDING',
    "matchType" "MatchType" NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "priceVariance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "qtyVariance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "toleranceCheck" BOOLEAN NOT NULL DEFAULT false,
    "exceptionReason" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ThreeWayMatch_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 3. Indexes
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS "GoodsReceiptNote_organizationId_grnNumber_key" ON "GoodsReceiptNote"("organizationId", "grnNumber");
CREATE INDEX IF NOT EXISTS "GoodsReceiptNote_organizationId_status_idx" ON "GoodsReceiptNote"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "GoodsReceiptNote_purchaseOrderId_idx" ON "GoodsReceiptNote"("purchaseOrderId");

CREATE INDEX IF NOT EXISTS "Shipment_organizationId_idx" ON "Shipment"("organizationId");
CREATE INDEX IF NOT EXISTS "Shipment_salesOrderId_idx" ON "Shipment"("salesOrderId");
CREATE INDEX IF NOT EXISTS "Shipment_status_idx" ON "Shipment"("status");
CREATE UNIQUE INDEX IF NOT EXISTS "Shipment_organizationId_idempotencyKey_key" ON "Shipment"("organizationId", "idempotencyKey");

CREATE INDEX IF NOT EXISTS "ShipmentLine_shipmentId_idx" ON "ShipmentLine"("shipmentId");
CREATE INDEX IF NOT EXISTS "ShipmentLine_salesOrderId_idx" ON "ShipmentLine"("salesOrderId");
CREATE INDEX IF NOT EXISTS "ShipmentLine_productId_idx" ON "ShipmentLine"("productId");

CREATE INDEX IF NOT EXISTS "ThreeWayMatch_organizationId_status_idx" ON "ThreeWayMatch"("organizationId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "ThreeWayMatch_org_supplierBill_grn_po_key" ON "ThreeWayMatch"("organizationId", "supplierBillId", "grnId", "purchaseOrderId");

-- ============================================================================
-- 4. Foreign keys (guarded by constraint name)
-- ============================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceiptNote_organizationId_fkey') THEN
    ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceiptNote_branchId_fkey') THEN
    ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceiptNote_purchaseOrderId_fkey') THEN
    ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceiptNote_supplierId_fkey') THEN
    ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceiptNote_warehouseId_fkey') THEN
    ALTER TABLE "GoodsReceiptNote" ADD CONSTRAINT "GoodsReceiptNote_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Shipment_salesOrderId_fkey') THEN
    ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "SalesOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Shipment_warehouseId_fkey') THEN
    ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ShipmentLine_shipmentId_fkey') THEN
    ALTER TABLE "ShipmentLine" ADD CONSTRAINT "ShipmentLine_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ShipmentLine_productId_fkey') THEN
    ALTER TABLE "ShipmentLine" ADD CONSTRAINT "ShipmentLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ThreeWayMatch_organizationId_fkey') THEN
    ALTER TABLE "ThreeWayMatch" ADD CONSTRAINT "ThreeWayMatch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ThreeWayMatch_supplierBillId_fkey') THEN
    ALTER TABLE "ThreeWayMatch" ADD CONSTRAINT "ThreeWayMatch_supplierBillId_fkey" FOREIGN KEY ("supplierBillId") REFERENCES "SupplierBill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ThreeWayMatch_purchaseOrderId_fkey') THEN
    ALTER TABLE "ThreeWayMatch" ADD CONSTRAINT "ThreeWayMatch_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ThreeWayMatch_grnId_fkey') THEN
    ALTER TABLE "ThreeWayMatch" ADD CONSTRAINT "ThreeWayMatch_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "GoodsReceiptNote"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
