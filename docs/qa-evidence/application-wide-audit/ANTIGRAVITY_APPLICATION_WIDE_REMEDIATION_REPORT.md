# INNOWIT ONE — CONSOLIDATED APPLICATION-WIDE REMEDIATION REPORT

**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD:** `cbf13b065e9d344d73b0fc89b87f31a1c31f122c`  
**Date:** 2026-12-20

---

## 1. Files Modified by Antigravity (8 Files)

| File | Defects Addressed | Exact Change Summary |
|---|---|---|
| `src/components/auth/SignInView.tsx` | AGY-002 | Changed root container `h-full` to `min-h-screen` so the `#1B2436` brand panel spans full desktop height. |
| `src/index.css` | AGY-008 | Added Tailwind v4 `@theme` color definitions for `alpineFrost-*`, `slateBlue-*`, and `bloodOrange-*` used across Module 5 accounting views. |
| `src/components/accounting/AccountLedgerDrawer.tsx` | AGY-008 | Replaced invalid `colors-alpineFrost-*`, `colors-slateBlue-surface`, `colors-text-primary`, `colors-text-tertiary` classes with resolved hex values; added `aria-label="Close ledger drawer"`. |
| `src/components/views/SalesReturnsView.tsx` | HTTP-400-2..4 | Reduced `getCustomers`, `getWarehouses`, `getProducts`, `getSalesOrders` reference query `limit` from `500`/`200` to `100` to match server `.max(100)`. |
| `src/components/views/AttendanceView.tsx` | HTTP-400-5 | Reduced `getEmployees` query `limit` from `200` to `100` to match `server/routes/employees.ts:31` `.max(100)`. |
| `src/components/views/LeaveView.tsx` | HTTP-400-5, 7, 8 | Reduced `getEmployees` `limit` to `100`, `getLeaveBalances` `limit` to `200`, and normalized `status` via `(teamFilters.status || undefined)` so empty filter strings are omitted. |
| `src/components/accounting/TaxCodesView.tsx` | AGY-003..006 | Aligned `TAX_CODE_KINDS` with Prisma `TaxKind`, sent `ratePercent` on create, displayed `row.ratePercent ?? row.rate`, surfaced `Promise.allSettled` rejections in `Alert`, mapped `vatSummary.output`/`input`/`netPayable`, gated `EmptyState` action on `canCreate`, and rejected negative rates. |
| `src/components/views/EtimsView.tsx` | AGY-007 | Added missing `aria-label`s (`Inspect raw payload`, `View QR verification`, `Retry submission`) and fixed inspector badge variant mapping for `REJECTED` / `RETRY_SCHEDULED`. |

---

## 2. Out-of-Scope / Unchanged Guarantees

- No backend business calculations, tax formulas, GL double-entry posting rules, RBAC permission matrices (`src/modules/auth/rbac.ts`), or audit stores (`src/modules/audit/store.ts`) were weakened or altered.
- Production database `innowit_one` was never contacted.
- No commits, pushes, tags, releases, or deployments were executed.
