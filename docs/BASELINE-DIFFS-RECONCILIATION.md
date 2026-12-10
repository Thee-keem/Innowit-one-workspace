# BASELINE DIFFS RECONCILIATION REPORT

**Project:** Innowit One  
**Date:** 2026-12-03  
**Workstream:** Workstream A (Read-Only Baseline Patch Reconciliation)  
**Authoritative Status Register:** `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`  
**Disposition:** **DO NOT APPLY** (`baseline-diffs.patch` is fully accounted for; every hunk is `ALREADY COMMITTED` or `SUPERSEDED`)

---

## 1. Repository and Git Baseline

Verified before any inspection:

- **Repository Root:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`
- **Current Branch:** `work/innowit-one-build`
- **HEAD SHA:** `403998205f37e8ce0ea27e07004b73d03c9bf114`
- **Remotes:**
  - `innowit`: `https://github.com/inno-wit/Innowit-one-workspace.git` (fetch/push)
  - `origin`: `https://github.com/Thee-keem/Innowit-one-workspace.git` (fetch/push)
- **Tracking Status:** `work/innowit-one-build` -> `innowit/work/innowit-one-build` (synchronized, 0 ahead, 0 behind)
- **`git status --short --branch`:**
  ```text
  ## work/innowit-one-build...innowit/work/innowit-one-build
  ?? baseline-diffs.patch
  ```
- **Working-Tree Counts:** `staged=0`, `unstaged=0`, `untracked=1`

---

## 2. Patch Integrity Metadata

- **Path:** `C:/Users/thee-keem/Projects/Innowit-one-workspace/baseline-diffs.patch`
- **Exists:** `True`
- **Byte Size:** `40,771` bytes (`935` lines across `8` files)
- **SHA-256:** `44B562188A9F4E7D4A945ABA0E575AA33CA20017A17737649CFDFE4418635EC7`
- **Patch Modification:** None (left untouched and untracked)

---

## 3. Commits Inspected

1. `403998205f37e8ce0ea27e07004b73d03c9bf114` (`HEAD`) - `docs: record innowit push SHA in master project status` (modifies `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` only: `3 insertions(+), 2 deletions(-)`).
2. `e8570f0030087c67d5f0c14845d3cd58058c451b` - `phase8.1: Phase 5 E4 closeout, Phase 8/8.1 remediation, and master status` (`198` files changed, `34,259 insertions(+), 699 deletions(-)`).
3. `28f3bebd976dd6629ded83ad2fdebe4e2ed69051` (preceding commit / parent of `e8570f0`) - `phase5(waves5.2-5.5): Stage B remediation, procurement, sales, production, P5-AUD-001 & PG tests`.

**Origin of `baseline-diffs.patch`:** The patch represents an intermediate working-tree diff captured against `28f3beb` prior to the E3A.1/E3B/E4/Phase 8/8.1 finalization committed in `e8570f0`.

---

## 4. File-by-File and Hunk-by-Hunk Reconciliation

### Summary Table

| # | File | Patch Lines | Hunks | Classification | Notes |
|---|---|---:|---:|---|---|
| 1 | `server/routes/sales.ts` | 1-46 | 3 | `ALREADY COMMITTED` (2) / `SUPERSEDED` (1) | `withIdempotencyRecovery` wraps `shipSalesOrder` in `HEAD` |
| 2 | `server/services/accounting/context.ts` | 47-112 | 3 | `ALREADY COMMITTED` (3) | Identical in `HEAD` (`e8570f0`) |
| 3 | `server/services/inventory/inventoryService.ts` | 113-359 | 6 | `ALREADY COMMITTED` (5) / `SUPERSEDED` (1) | `transferStock` superseded by `StockTransferOperation` + `idem:` fix |
| 4 | `server/services/procurement/procurementService.ts` | 360-541 | 3 | `ALREADY COMMITTED` (3) | Identical in `HEAD` (`e8570f0`) |
| 5 | `server/services/production/productionService.ts` | 542-727 | 2 | `ALREADY COMMITTED` (2) | Identical in `HEAD` (`e8570f0`) |
| 6 | `server/services/sales/salesService.ts` | 728-842 | 4 | `ALREADY COMMITTED` (2) / `SUPERSEDED` (2) | `HEAD` fixes Set/Decimal bugs, adds `FOR UPDATE`, per-line keys |
| 7 | `server/tests/phase5-integration.test.ts` | 843-913 | 3 | `ALREADY COMMITTED` (2) / `SUPERSEDED` (1) | `HEAD` fixes `accountingPeriod` before `fiscalYear` FK cleanup order |
| 8 | `server/tests/test-db.ts` | 914-935 | 2 | `ALREADY COMMITTED` (2) | Identical in `HEAD` (`e8570f0`) |

---

### Detailed Hunk-by-Hunk Breakdown

#### 4.1 `server/routes/sales.ts`

- **Hunk 1 (Patch L5-19): Remove `PrismaClient`, import shared `prisma`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/routes/sales.ts` L1-12 imports `{ prisma } from '../prisma'` (L9) and omits `PrismaClient`.
- **Hunk 2 (Patch L22-27): Add `idempotencyKey: z.string().optional()` to `shipSalesOrderSchema`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/routes/sales.ts` L43-55 includes `idempotencyKey: z.string().optional()` at L54.
- **Hunk 3 (Patch L32-45): Destructure `idempotencyKey` and pass to `salesService.shipSalesOrder` inside `prisma.$transaction`**
  - **Classification:** `SUPERSEDED`
  - **Evidence:** `HEAD` `server/routes/sales.ts` L376-400 destructures `idempotencyKey` (L376) and builds `shipInput` (L378-393), but replaces the bare `prisma.$transaction` call with `withIdempotencyRecovery(prisma, idempotencyKey ? IDEMPOTENCY_CONSTRAINTS.SHIPMENT : null, (tx) => salesService.shipSalesOrder(tx, shipInput), (recoveryTx) => salesService.shipSalesOrder(recoveryTx, shipInput))` (L395-400) to handle concurrent `P2002` unique constraint races safely.

#### 4.2 `server/services/accounting/context.ts`

- **Hunk 1 (Patch L51-64): Extend `MappingKey` union with 7 inventory/production keys**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/accounting/context.ts` L38-44 defines `inventoryAssetAccountId`, `inventoryAdjustmentGainAccountId`, `inventoryAdjustmentLossAccountId`, `wipAccountId`, `finishedGoodsAccountId`, `productionVarianceGainAccountId`, and `productionVarianceLossAccountId`.
- **Hunk 2 (Patch L67-97): Add 7 `FALLBACK_WHERE` entries**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/accounting/context.ts` L70-95 contains the exact same 7 fallback definitions.
- **Hunk 3 (Patch L103-110): Record-based `mappingColumns[key]` lookup in `requireMappedAccount`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/accounting/context.ts` L155-160 contains the exact same `mappingColumns` lookup and comment.

#### 4.3 `server/services/inventory/inventoryService.ts`

- **Hunk 1 (Patch L121-131): Define `IDEMPOTENCY_REFERENCE_PREFIX = 'idem:'` and `idempotencyReference()`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L53-57 defines the identical constant and helper.
- **Hunk 2 (Patch L142-222): Export `postInventoryAdjustmentGL` and enforce fail-closed COA mappings**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L170-205 exports `postInventoryAdjustmentGL`, resolves `inventoryAssetAccountId`, `inventoryAdjustmentGainAccountId`, and `inventoryAdjustmentLossAccountId` via `requireMappedAccount`, and removes the `try/catch` that previously swallowed `ACCOUNT_MAPPING_REQUIRED`.
- **Hunk 3 (Patch L229-260): Org-scoped idempotency lookup and payload conflict check in `createStockMovement`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L259-291 performs the identical `warehouse: { branch: { organizationId: input.organizationId } }` lookup with `idempotencyReference(input.idempotencyKey)` and throws `409 IDEMPOTENCY_CONFLICT` on payload mismatch.
- **Hunk 4 (Patch L265-268): Store `idempotencyReference(input.idempotencyKey)` in `stockMovement.create`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L453-455 writes `idempotencyReference(input.idempotencyKey)` to `referenceDocument`, and L463-464 additionally persist `organizationId` and `idempotencyKey` columns.
- **Hunk 5 (Patch L316-328): Atomic `$executeRaw` conditional update in `reserveStock`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L598-610 executes the identical raw SQL `UPDATE "WarehouseStock" SET "quantityReserved" = "quantityReserved" + ${quantity} WHERE ... ("quantityOnHand" - "quantityReserved") >= ${quantity}` and throws `400 INSUFFICIENT_STOCK` when `updated === 0`. (`HEAD` L538-596 additionally add `canonicalizeReservationPayloadHash` and logical-key replay.)
- **Hunk 6 (Patch L334-356): `transferStock` idempotency lookup using unprefixed `referenceDocument: input.idempotencyKey`**
  - **Classification:** `SUPERSEDED`
  - **Evidence:** `HEAD` `server/services/inventory/inventoryService.ts` L746-825 supersedes the patch approach with `StockTransferOperation` + `StockTransferLine` lookup (`organizationId_idempotencyKey`) and `canonicalizeTransferPayloadHash` validation. In the fallback `else` branch (L794-824), `HEAD` also fixes the patch's missing prefix by querying `referenceDocument: idempotencyReference(input.idempotencyKey)`.

#### 4.4 `server/services/procurement/procurementService.ts`

- **Hunk 1 (Patch L369-435): `createGRN` delegates GL posting to `postGRNReceiptGL` fail-closed**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/procurement/procurementService.ts` L706-722 delegates to `postGRNReceiptGL` without swallowing `ACCOUNT_MAPPING_REQUIRED`.
- **Hunk 2 (Patch L442-504): Export `postGRNReceiptGL` requiring `apControlAccountId` and `inventoryAssetAccountId`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/procurement/procurementService.ts` L741-803 matches the patch implementation.
- **Hunk 3 (Patch L513-539): `runThreeWayMatch` org-scoped lookup and status conflict check**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/procurement/procurementService.ts` L928-954 matches the patch implementation.

#### 4.5 `server/services/production/productionService.ts`

- **Hunk 1 (Patch L546-559): Remove unused `PrismaClient` import and instance**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/production/productionService.ts` L1-14 omits `PrismaClient`.
- **Hunk 2 (Patch L572-726): `completeProductionOrder` calls `postProductionCompletionGL` before order update; fail-closed accounts and corrected variance sign**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/production/productionService.ts` L523-629 resolves `wipAccountId`, `finishedGoodsAccountId`, `productionVarianceGainAccountId`, and `productionVarianceLossAccountId` before posting, credits favourable variance (`variance > 0`) and debits adverse variance (`variance < 0`), and updates the order status after GL posting.

#### 4.6 `server/services/sales/salesService.ts`

- **Hunk 1 (Patch L737, L745): Add `idempotencyKey?: string` to `shipSalesOrder` input**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/sales/salesService.ts` L187, L199.
- **Hunk 2 (Patch L748-798): `shipSalesOrder` idempotency check**
  - **Classification:** `SUPERSEDED`
  - **Evidence:** The patch compares `Set !== Set` by object reference (`if (existingLineProducts !== inputProductIds)`) and `Decimal !== Decimal` by reference (`if (existingLine.quantity !== line.quantity)`), and queries only `referenceDocument: idempotencyKey` without locking. `HEAD` `server/services/sales/salesService.ts` L202-267 supersedes this by: (1) locking the `SalesOrder` row with `SELECT id FROM "SalesOrder" ... FOR UPDATE` (L205-211), (2) querying `OR: [{ idempotencyKey }, { referenceDocument: idempotencyKey }]` (L218), (3) performing value-based Set equality (`existingLineProducts.size !== inputProductIds.size || ![...existingLineProducts].every(p => inputProductIds.has(p))`, L236-237), and (4) performing Decimal value equality (`!dec(existingLine.quantity).equals(line.quantity)`, L254).
- **Hunk 3 (Patch L807-816): `effectiveReferenceDocument` in `tx.shipment.create`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/services/sales/salesService.ts` L331-337 sets `referenceDocument: effectiveReferenceDocument`, and L344 additionally persists `idempotencyKey` and `payloadHash: shipmentPayloadHash`.
- **Hunk 4 (Patch L824, L833, L839): `movementIdempotencyKey` passed to `createStockMovement`**
  - **Classification:** `SUPERSEDED`
  - **Evidence:** The patch sets `const movementIdempotencyKey = idempotencyKey || \`ship:\${shipment.id}\`;` without product scoping, which would collide across multiple lines of the same shipment. `HEAD` `server/services/sales/salesService.ts` L379-381 scopes the key per line: `idempotencyKey ? \`\${idempotencyKey}:\${line.productId}\` : \`ship:\${shipment.id}:\${line.productId}\``.

#### 4.7 `server/tests/phase5-integration.test.ts`

- **Hunk 1 (Patch L851-854): Remove hardcoded `innowit_one_phase5_test` URL fallback**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/tests/phase5-integration.test.ts` L26 uses `assertTestDatabaseUrl(process.env.DATABASE_URL)`.
- **Hunk 2 (Patch L863-898): Seed 12 COA accounts and `organizationAccountingProfile`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/tests/phase5-integration.test.ts` L158-193 contains the identical seed block.
- **Hunk 3 (Patch L906-910): `afterAll` cleanup for journals, fiscal years, periods, accounts**
  - **Classification:** `SUPERSEDED`
  - **Evidence:** The patch deletes `fiscalYear` before `accountingPeriod`, which violates the `AccountingPeriod.fiscalYearId -> FiscalYear` (`onDelete: Restrict`) foreign key. `HEAD` `server/tests/phase5-integration.test.ts` L241-248 deletes `accountingPeriod` before `fiscalYear` and also cleans up `documentSequence`.

#### 4.8 `server/tests/test-db.ts`

- **Hunk 1 (Patch L922): Import `assertTestDatabaseUrl` from `./integration.setup`**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/tests/test-db.ts` L5.
- **Hunk 2 (Patch L931-932): Fail-closed `assertTestDatabaseUrl(process.env.DATABASE_URL)` guard**
  - **Classification:** `ALREADY COMMITTED`
  - **Evidence:** `HEAD` `server/tests/test-db.ts` L17-18.

---

## 5. Verification of Technical Concerns (A through F) Against `HEAD`

### A. Sales Shipment Idempotency (`server/routes/sales.ts`, `server/services/sales/salesService.ts`)

- **Set equality for product IDs:** Verified fixed in `HEAD` (`salesService.ts` L236-237 uses `size` + `.every(p => inputProductIds.has(p))`, eliminating the patch's `Set !== Set` reference-inequality bug).
- **Decimal quantity equality:** Verified fixed in `HEAD` (`salesService.ts` L254 uses `!dec(existingLine.quantity).equals(line.quantity)`, eliminating the patch's `!==` reference bug).
- **Organization scoping:** Verified (`salesService.ts` L208 locks `SalesOrder` by `organizationId`, L217 filters `Shipment` by `organizationId`).
- **Replay behavior with different sales order or payload:** Verified (`salesService.ts` L224-230 throws `409 IDEMPOTENCY_CONFLICT` on `salesOrderId` mismatch; L238-261 throws `409 IDEMPOTENCY_CONFLICT` on product set or quantity mismatch).
- **Concurrent requests with same idempotency key:** Verified (`salesService.ts` L205-211 acquires `SELECT ... FOR UPDATE` on the `SalesOrder` row, and `sales.ts` L395-400 wraps execution in `withIdempotencyRecovery` targeting `IDEMPOTENCY_CONSTRAINTS.SHIPMENT` (`Shipment_organizationId_idempotencyKey_key`) so any `P2002` rolls back and replays cleanly in a fresh transaction).

### B. Inventory Movement Idempotency (`server/services/inventory/inventoryService.ts`)

- **Consistent `idem:` prefix:** Verified in `HEAD`. `createStockMovement` (L267, L454) and `transferStock` fallback (L797) both use `idempotencyReference(input.idempotencyKey)` (`idem:`), whereas the patch had omitted the prefix in `transferStock`.
- **`createStockMovement()` vs `transferStock()` compatibility:** In `HEAD`, `transferStock()` primarily uses the dedicated `StockTransferOperation` + `StockTransferLine` tables (`organizationId_idempotencyKey` unique index + `canonicalizeTransferPayloadHash`, L756-793), and falls back to `idempotencyReference(input.idempotencyKey)` when `stockTransferOperation` is absent (L794-824).
- **Organization/tenant isolation:** Verified (`warehouse: { branch: { organizationId: input.organizationId } }` in `createStockMovement` L270 and `transferStock` fallback L800; `organizationId` also persisted on `StockMovement` L463).
- **Payload conflict detection:** Verified (`409 IDEMPOTENCY_CONFLICT` in `createStockMovement` L274-285 and `transferStock` L773-779 / L804-815).
- **Concurrent requests:** `StockMovement` has `StockMovement_org_idem_key` and `StockTransferOperation` has `StockTransferOperation_org_idem_key` in `IDEMPOTENCY_CONSTRAINTS` (`server/utils/idempotency-recovery.ts` L10-11).

### C. Stock Reservation Atomicity (`server/services/inventory/inventoryService.ts`)

- **Preventing negative available stock under concurrency:** Verified (`reserveStock` L601-607 executes an atomic `UPDATE "WarehouseStock" SET "quantityReserved" = "quantityReserved" + ${quantity} WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId} AND ("quantityOnHand" - "quantityReserved") >= ${quantity}`).
- **Shared transaction & rollback:** Verified (`reserveStock` accepts `tx: Prisma.TransactionClient`; if `updated === 0`, it throws `AppError(400, 'INSUFFICIENT_STOCK', ...)` at L608-610 before `tx.reservation.create` at L613, rolling back the caller transaction on failure).
- **Distinguishing missing stock-level vs insufficient-stock:** Observed in `HEAD` (L608-610): `if (updated === 0)` throws `AppError(400, 'INSUFFICIENT_STOCK', 'Insufficient available stock')` for both zero rows matched due to missing `WarehouseStock` and zero rows matched due to insufficient available quantity. Neither the patch nor `HEAD` emits `404 STOCK_LEVEL_NOT_FOUND` on this path. (Documented as an observed behavior, not a new remediation item.)

### D. Accounting Mapping and Posting Behavior (`context.ts`, `inventoryService.ts`, `procurementService.ts`, `productionService.ts`)

- **Mappings:** `inventoryAssetAccountId`, `inventoryAdjustmentGainAccountId`, `inventoryAdjustmentLossAccountId`, `wipAccountId`, `finishedGoodsAccountId`, `productionVarianceGainAccountId`, and `productionVarianceLossAccountId` are defined in `MappingKey` and `FALLBACK_WHERE` (`context.ts` L38-44, L70-95).
- **GRN receipt posting:** `createGRN` calls `postGRNReceiptGL` (`procurementService.ts` L712, L750-803), debiting `inventoryAssetAccountId` and crediting `apControlAccountId` for `totalAmount`.
- **Fail-closed behavior:** Verified across `postInventoryAdjustmentGL`, `postGRNReceiptGL`, and `postProductionCompletionGL`: missing accounts throw `ACCOUNT_MAPPING_REQUIRED` and abort the enclosing `tx`.
- **Fallback account selection observation:** `prisma/schema.prisma` does not yet define the 7 new mapping columns on `OrganizationAccountingProfile` (confirmed via `git grep`), so `requireMappedAccount` (`context.ts` L159-203) falls through to `FALLBACK_WHERE[key]` ordered by `accountNumber: 'asc'`. While `inventoryAssetAccountId`, `wipAccountId`, and `finishedGoodsAccountId` constrain `name` (`Inventory`/`Stock`, `WIP`/`Work In Progress`, `Finished`/`Finished Goods`), `inventoryAdjustmentGainAccountId` / `productionVarianceGainAccountId` match `{ type: 'REVENUE' }` and `inventoryAdjustmentLossAccountId` / `productionVarianceLossAccountId` match `{ type: 'EXPENSE' }`. If an organization has general revenue or operating expense accounts with lower account numbers than dedicated adjustment/variance accounts, the fallback will select the lowest-numbered active `REVENUE` or `EXPENSE` account until explicit profile columns are added and mapped.
- **Journal balance & atomicity:** All three posting helpers run inside the caller's `tx` via `postJournalInTransaction`.

### E. Production Completion (`server/services/production/productionService.ts`)

- **WIP and FG postings:** Credits `wipAccountId` for `totalMaterialCost` and debits `finishedGoodsAccountId` for `totalOutputValue` (`productionService.ts` L593-608).
- **Variance sign convention:** `variance = totalOutputValue - totalMaterialCost` (L521). When `variance > 0` (favourable), credits `productionVarianceGainAccountId`; when `variance < 0` (adverse), debits `productionVarianceLossAccountId` by `variance.abs()` (L589-591, L611-618).
- **Pre-posting validation & transaction consistency:** All accounts are resolved via `requireMappedAccount` (L587-591) before `postJournalInTransaction` (L620), and `postProductionCompletionGL` executes before `tx.productionOrder.update` (L528-545) within the same `tx`.

### F. Test Database Safety (`server/tests/phase5-integration.test.ts`, `server/tests/test-db.ts`, `server/tests/integration.setup.ts`)

- **Hardcoded fallback removal:** Verified in both `phase5-integration.test.ts` (L26) and `test-db.ts` (L17-18).
- **Fail-closed guard:** Verified in `integration.setup.ts` (`assertTestDatabaseUrl` L19-43): rejects missing `DATABASE_URL`, explicitly blocks `innowit_one`, and requires exact database name `innowit_one_phase5_test`.
- **Fixture creation and cleanup ordering:** Verified in `phase5-integration.test.ts` (L161-193, L241-251); `HEAD` deletes `accountingPeriod` before `fiscalYear` to satisfy `onDelete: Restrict`.
- **Representation in pushed commits:** All test safety changes are present in `e8570f0` (and `HEAD` `4039982`).

---

## 6. Absent / Lost Changes Assessment

- **Absent changes:** **None.**
- **Conflicting changes:** **None** (all differences between `baseline-diffs.patch` and `HEAD` are intentional improvements/bug-fixes in `e8570f0`).

---

## 7. Patch Disposition Recommendation

- **Recommendation:** **Safe to archive externally or discard after user review.**
- **Warning:** **Do NOT apply `baseline-diffs.patch`.** Applying it to `HEAD` would fail or regress committed fixes (reintroducing `Set !== Set` and `Decimal !== Decimal` reference comparisons in `salesService.ts`, unprefixed `transferStock` reference lookup in `inventoryService.ts`, un-scoped multi-line `movementIdempotencyKey` in `salesService.ts`, and out-of-order `fiscalYear` deletion in `phase5-integration.test.ts`).
- `baseline-diffs.patch` remains untouched in the working tree pending user disposition.
