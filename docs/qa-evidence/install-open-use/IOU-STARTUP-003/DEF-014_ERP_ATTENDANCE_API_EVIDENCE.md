# DEF-014 — ERP / Attendance API Real-Data Evidence

**Milestone:** IOU-STARTUP-003
**Owner:** OpenCode (coordinating lead) — DEF-014 workstream
**Date:** 2026-12-13
**Branch:** `work/innowit-one-build`
**Baseline HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25`

---

## 1. Assertion Under Test

Before this cycle, three ERP list endpoints returned HTTP 500 against PostgreSQL because
`prisma/schema.prisma` declared columns and tables that **no migration had ever created**:

| Endpoint | Pre-existing failure |
|---|---|
| `GET /api/inventory/movements` | 500 `DATABASE_ERROR` |
| `GET /api/purchase-orders` | 500 — `PurchaseOrder.status` column missing |
| `GET /api/sales/orders` | 500 — `SalesOrder.expectedDate` column missing |

**Assertion:** after an additive, idempotent schema catch-up is applied to a database built
only from the committed migrations, all three endpoints return **HTTP 200** with a real
tenant-scoped query, attendance and the other ERP lists do not regress, and the documented
HTTP 400 validation defects remain **400** (not silently repaired or waived).

---

## 2. Root Cause (verified, not inferred)

The committed migration set created **99 tables / 63 enums**. `schema.prisma` declares more.
Diffing the migrated database against the datamodel (`prisma migrate diff --from-url … --to-schema-datamodel prisma/schema.prisma --script`)
showed these objects were **never created by any baseline migration**:

- **16 enum types** (supplier-quote, RFQ, requisition, production, asset, depreciation, BOM families)
- **24 tables** — `SupplierQuote`, `SupplierQuoteItem`, `RFQ`, `RFQItem`, `PurchaseRequisition`,
  `RequisitionItem`, `PurchaseOrderItem`, `SalesOrderAllocation`, `GRNItem`, `BOM*`,
  `WorkCenter`, `Production*`, `Asset`, `Depreciation*`, `AssetTransfer`,
  `MaintenanceRecord`, `_AssetDepreciationRuns`

Prisma emitted `SELECT` statements referencing these objects, so the database raised
`column/table does not exist`, which the route error handler surfaced as 500.

---

## 3. Remediation Delivered

**File:** `prisma/migrations/20261215_erp_attendance_catchup/migration.sql` — **54,074 bytes**

The raw generated 68 KB diff was **not** applied wholesale. It was filtered to an
**additive-only subset** by a depth-aware parser (`gen_def014_migration.ps1`), then verified
statement-by-statement:

| Statement class | Count |
|---|---|
| `CREATE TYPE` | 16 |
| `CREATE TABLE IF NOT EXISTS` | 24 |
| `ADD COLUMN IF NOT EXISTS` | 17 |
| `CREATE INDEX IF NOT EXISTS` | 64 |
| `CREATE UNIQUE INDEX IF NOT EXISTS` | 16 |
| `ADD CONSTRAINT / FOREIGN KEY` (guarded `duplicate_object OR duplicate_table`) | 93 |
| `ADD VALUE IF NOT EXISTS` (enum values) | 9 |

**Destructive-statement gate (re-run in this cycle):**

```
bytes=54074
CREATE TYPE               = 16
CREATE TABLE IF NOT EXISTS= 24
ADD COLUMN IF NOT EXISTS  = 17
CREATE INDEX IF NOT EXISTS= 64
CREATE UNIQUE INDEX IF NOT= 16
ADD FOREIGN KEY / CONSTRAINT= 93
ADD VALUE IF NOT EXISTS   = 9
--- destructive scan (outside comments) ---
DESTRUCTIVE_HITS=0
```

Deliberately excluded: every `DROP TABLE/COLUMN/CONSTRAINT/INDEX`, every `ALTER COLUMN …
SET DATA TYPE`, every `RENAME`, enum rebuilds, and primary-key repairs. The migration is
therefore safe to apply to a populated database and is idempotent on re-run.

### Applied cleanly from scratch

Disposable cluster `127.0.0.1:55432`, database `innowit_one_iou003_def014`:

```
prisma migrate deploy  →  exit 0
def014_tables=123
def014_enums=79
```

99 + 24 = 123 tables, 63 + 16 = 79 enums — exactly the objects the baseline migrations omitted.

---

## 4. Route Evidence (verbatim harness output)

Harness: `scripts/iou003-def014-http-evidence.ts` (12 probes) against
`http://127.0.0.1:3102`, server `npx tsx server/index.ts` with
`DATABASE_URL=…/innowit_one_iou003_def014`, `NODE_ENV=development`.

```
[harness] server ready (http://127.0.0.1:3102)
PASS | unauthenticated purchase-orders rejected | status=401
PASS | Inventory movements == 200 | status=200 items=0 | was 500 (DATABASE_ERROR)
PASS | Purchase orders == 200 | status=200 items=0 | was 500 (PurchaseOrder.status missing)
PASS | Sales orders == 200 | status=200 items=0 | was 500 (SalesOrder.expectedDate missing)
PASS | Attendance == 200 | status=200 items=0 | regression guard
PASS | Products == 200 | status=200 items=0 | regression guard
PASS | Warehouses == 200 | status=200 items=0 | regression guard
PASS | Stock levels == 200 | status=200 items=0 | regression guard
PASS | Suppliers == 200 | status=200 items=0 | regression guard
PASS | GRNs == 200 | status=200 items=0 | regression guard
PASS | Employees limit=200 == 400 | status=400  | OPEN / DEFERRED / NOT WAIVED - must stay 400
PASS | Attendance empty status == 400 | status=400  | OPEN / DEFERRED / NOT WAIVED - must stay 400
[result] ALL CHECKS PASSED
DEF014_HARNESS_EXIT=0
```

Server-side confirmation that the failing column was actually selected:

```
prisma:query SELECT … "public"."PurchaseOrder"."status"::text … FROM "public"."PurchaseOrder" …
GET / 200 21ms
prisma:query SELECT … "public"."SalesOrder"."expectedDate" … FROM "public"."SalesOrder" …
GET /orders 200 8ms
```

`items=0` is expected: the fixture tenant is empty. The pass condition is the **absence of a
500 on a query that projects the previously-missing columns**, not row counts. Populated-data
coverage was attempted via `db:seed`, but that seeder prints a constant manifest and writes no
rows (documented in `ORCHESTRATION_RECORD.md`); it is not used as evidence here.

---

## 5. Validation Defects Preserved (not waived)

The two probes that must remain 400 still return 400, unchanged by this migration:

| Defect | Probe | Observed |
|---|---|---|
| `employees?limit>100` rejected instead of clamped | `limit=200` | **400** |
| Empty `status` filter rejected instead of ignored | `?status=` | **400** |

`customers?limit=500` is in the same deferred family; it is **not** claimed as fixed and
remains OPEN / DEFERRED / NOT WAIVED in `DEFECT_REGISTER.md`.

---

## 6. Production-Database Safety

Production `innowit_one` (`127.0.0.1:5432`) was never targeted. Every command in this
workstream carried an explicit `DATABASE_URL` pointing at `127.0.0.1:55432`, and the fixtures
hard-refuse any host/port/database other than the disposable one.

Re-verified at end of cycle:

```
User.maxUpdatedAt=2026-11-19 08:19:58.316
Org.maxUpdatedAt=2026-11-19 08:19:38.789
Branch.maxCreatedAt=2026-11-19 08:19:38.792
migrations=13 newest=2026-11-19 09:52:35.06964+03
rows_touched_today_User=0
```

No `202612*` migration row exists in production. Production schema and data are unchanged.

---

## 7. Residual Gap (disclosed)

The catch-up is intentionally additive. It does **not** close:

| Residual | Count | Reason excluded |
|---|---|---|
| FK constraints whose validity depends on a discarded `ALTER COLUMN … TYPE` | 22 | Would require destructive type changes |
| Secondary indexes tied to rebuilt enum columns | 4 | Depend on the same type rebuilds |
| One extra enum created by the generated diff (`DealStage_new` rebuild artefact) | 1 | Enum rebuild is destructive; skipped |

These do not affect the three repaired endpoints. They are recorded so the residual is not
mistaken for full schema convergence.

---

## 8. Verdict

**VERDICT: PASS for the three 500 defects and the attendance/ERP regression guard.
PARTIAL at subsystem level** — because 22 FK constraints and 4 indexes remain
intentionally unattached pending a non-additive (destructive) migration that this milestone
is not authorized to run.

| Gate | Result |
|---|---|
| Baseline migration set alone creates every declared table | **FAIL pre-fix** → **PASS post-fix** (123 tables / 79 enums) |
| Migration is additive-only | PASS (`DESTRUCTIVE_HITS=0`) |
| Migration is idempotent | PASS (`IF NOT EXISTS` guards on every created object) |
| `GET /api/inventory/movements` | **200** (was 500) |
| `GET /api/purchase-orders` | **200** (was 500) |
| `GET /api/sales/orders` | **200** (was 500) |
| Attendance + 6 regression lists | PASS (all 200) |
| Deferred 400 defects unchanged | PASS (still 400) |
| Production database untouched | PASS |
| Full schema convergence (FK/index parity) | **FAIL — residual disclosed in §7** |

---

## 9. Reproduction Commands

```powershell
# 1. Fresh database from committed migrations
$env:DATABASE_URL='postgresql://postgres:innowit_local_dev_only@127.0.0.1:55432/innowit_one_iou003_def014?schema=public'
npx prisma migrate deploy            # exit 0
# → 123 tables, 79 enums

# 2. Fixture tenant + bearer token
npx tsx scripts/iou003-def014-fixture.ts

# 3. Route matrix
$env:EVIDENCE_BASE_URL='http://127.0.0.1:3102'
npx tsx scripts/iou003-def014-http-evidence.ts   # exit 0, 12/12 PASS
```
