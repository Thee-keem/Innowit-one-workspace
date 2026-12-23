# ANTIGRAVITY — HTTP 400 DEFECT CLOSURE REPORT

**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`  
**Test Database:** `innowit_one_phase5_test` (production `innowit_one` untouched)  
**Test Backend:** `http://localhost:3001` (`tsx server/index.ts`)  
**Authenticated User:** `super@innowit.ke`  
**Date:** 2026-12-20

---

## 1. End-to-End API Verification Results (All 8 HTTP 400 + Module 6 Endpoints)

Executed live HTTP `GET` requests with a real JWT from `POST /api/auth/login` against `innowit_one_phase5_test` and exercised the corresponding routes in headless Chromium:

| Defect ID | Endpoint Tested | Client Fix Location | Server Validator | Live HTTP Status | Final Status |
|---|---|---|---|---|---|
| **HTTP-400-1** | `GET /api/customers?page=1&limit=100` | `src/modules/crm/store.ts:174` (`SERVER_PAGE_SIZE = 100`) | `server/routes/customers.ts:49` (`max(100)`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-2** | `GET /api/warehouses?limit=100` | `src/components/views/SalesReturnsView.tsx:229` | `server/routes/warehouses.ts:25` (`max(100)`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-3** | `GET /api/products?limit=100` | `src/components/views/SalesReturnsView.tsx:230` | `server/routes/products.ts:30` (`max(100)`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-4** | `GET /api/sales-orders?limit=100` | `src/components/views/SalesReturnsView.tsx:231` | `server/routes/salesOrders.ts:40` (`max(100)`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-5** | `GET /api/employees?limit=100` | `AttendanceView.tsx:160`, `LeaveView.tsx:223` | `server/routes/employees.ts:31` (`max(100)`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-6** | `GET /api/attendance?page=1&limit=20` | `AttendanceView.tsx:196` (`status \|\| undefined`) | `server/routes/attendance.ts:65` (`z.enum().optional()`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-7** | `GET /api/leave/leave-requests?page=1&limit=20` | `LeaveView.tsx:291` (`status \|\| undefined`) | `server/routes/leave.ts:54` (`z.enum().optional()`) | **200 OK** | **VERIFIED FIXED** |
| **HTTP-400-8** | `GET /api/leave/leave-balances?limit=200` | `LeaveView.tsx:488` (`limit: 200`) | `server/routes/leave.ts:99` (`max(200)`) | **200 OK** | **VERIFIED FIXED** |
| **M6-TAX-CODES** | `GET /api/accounting/tax-codes` | `TaxCodesView.tsx` (`ratePercent`, Prisma `TaxKind`) | `server/routes/accounting.ts:59` | **200 OK** | **VERIFIED FIXED** |
| **M6-VAT-SUMMARY** | `GET /api/accounting/reports/vat-summary?from=2026-01-01&to=2026-12-20` | `TaxCodesView.tsx` (`output`/`input`/`netPayable`) | `server/routes/accounting.ts:808` | **200 OK** | **VERIFIED FIXED** |

---

## 2. Browser Navigation & Additional Observations

- During the authenticated Playwright sweep across `/accounting/tax-codes`, `/etims/*`, `/system/*`, `/sales-returns`, `/hr/attendance`, and `/hr/leave`, **zero HTTP 400 responses** occurred.
- One initial `401 Unauthorized` on `GET /api/procurement/grns` was observed on pre-login boot before authentication completed.
- The test database `innowit_one_phase5_test` logged `P2022: The column AutomationRule.scheduleCron does not exist in the current database` in `server/services/automation/scheduler.ts:40` (non-blocking startup warning; documented as an environment schema-sync item).
