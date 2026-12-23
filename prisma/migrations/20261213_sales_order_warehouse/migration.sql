-- IOU-STARTUP-003 DEF-014: Align SalesOrder table with schema.prisma (`warehouseId` column).
-- Safe and idempotent for both fresh and existing databases.
ALTER TABLE "SalesOrder" ADD COLUMN IF NOT EXISTS "warehouseId" TEXT;
