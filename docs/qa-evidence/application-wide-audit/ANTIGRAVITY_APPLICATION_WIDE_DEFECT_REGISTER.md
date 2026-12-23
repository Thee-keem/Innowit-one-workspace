# INNOWIT ONE — CONSOLIDATED APPLICATION-WIDE DEFECT REGISTER

**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD:** `cbf13b065e9d344d73b0fc89b87f31a1c31f122c`  
**Date:** 2026-12-20

---

## 1. Newly Discovered & Reconciled Defects

| ID | Sev | Module / Area | Affected File(s) | Root Cause | Final Status |
|---|---|---|---|---|---|
| **AGY-001** | P1 | Visual QA / Evidence | `scripts/capture-modules-678-screenshots.ts`, `scripts/capture-accounting-screenshots.ts`, 60 PNGs | Capture scripts visited protected routes without authenticating; all 60 PNGs captured the Sign-In page (3 identical SHA-256 hashes). | **OPEN / BLOCKED** (auth capture requires running backend + test DB) |
| **AGY-002** | P2 | Shared UI / Auth | `src/components/auth/SignInView.tsx:80` | Outer container used `h-full` instead of `min-h-screen`, cutting off the `#1B2436` brand panel halfway down `1440x900` desktop. | **FIXED** |
| **AGY-003** | P1 | Module 6 — Tax Codes | `src/components/accounting/TaxCodesView.tsx` | Form sent `rate` instead of `ratePercent` and invalid `TaxKind` values (`STANDARD_VAT` vs `VAT_STANDARD`); table read `rate` only. | **FIXED** |
| **AGY-004** | P1 | Module 6 — Tax Codes | `src/components/accounting/TaxCodesView.tsx` | `Promise.allSettled` ignored rejected `tcRes` / `vsRes`, silently swallowing API errors. | **FIXED** |
| **AGY-005** | P1 | Module 6 — VAT Summary | `src/components/accounting/TaxCodesView.tsx` | Expected `{ outputVat, inputVat, netVat }` instead of `taxService.vatSummary()` shape `{ output, input, netPayable }`. | **FIXED** |
| **AGY-006** | P2 | Module 6 — RBAC / UI | `src/components/accounting/TaxCodesView.tsx` | `EmptyState` rendered `Add Tax Code` action even when `!canCreate`; negative rates allowed in validation. | **FIXED** |
| **AGY-007** | P2 | Module 7 — eTIMS | `src/components/views/EtimsView.tsx:508-575` | Claimed `aria-label`s on 3 icon buttons were missing; inspector badge mapped `REJECTED`/`RETRY_SCHEDULED` to `warning`. | **FIXED** |
| **AGY-008** | P2 | Module 5 — Accounting | `src/index.css`, `src/components/accounting/AccountLedgerDrawer.tsx`, 11 accounting views | Missing `@theme` block in `src/index.css` left `alpineFrost-*`/`slateBlue-*` classes uncompiled; `AccountLedgerDrawer.tsx` used invalid `colors-*` classes. | **FIXED** |
| **AGY-009** | P2 | Evidence Integrity | `docs/qa-evidence/ui-modernization/OPENCODE_MODULES_7_8_*` | Filenames omit Module 6; `IMPLEMENTATION_REPORT` & `ORCHESTRATION_RECORD` falsely claim SuperVL completed `MODULES_6_7_8_VISUAL_QA_FINDINGS.md`. | **RECONCILED** (documented; historical files preserved) |

---

## 2. Mandatory Reconciliation of §5 Existing Known Defects

| §5 Item | Legacy ID | Current Verified State | Evidence / Notes | Final Status |
|---|---|---|---|---|
| 1a. `GET /api/customers?limit=500` | HTTP-400-1 | Already fixed in `src/modules/crm/store.ts:174` via `fetchAllServerPages` (`SERVER_PAGE_SIZE = 100`). | `task-toggle.test.ts` verified | **FIXED (Prior)** |
| 1b–1d. `SalesReturnsView` `limit=500/200` | HTTP-400-2..4 | Still passed `limit: 500` (`customers`, `warehouses`, `products`) and `200` (`salesOrders`) vs server `.max(100)`. | Updated to `limit: 100` in `SalesReturnsView.tsx:228-231` | **FIXED** |
| 1e / 5a. `GET /api/employees?limit=200` | HTTP-400-5 | `AttendanceView.tsx:160` and `LeaveView.tsx:223` still passed `limit: 200` vs server `.max(100)`. | Updated to `limit: 100` | **FIXED** |
| 1f / 5b. `GET /api/attendance?status=` | HTTP-400-6 | Already fixed in `AttendanceView.tsx:196` (`status: recordsFilters.status || undefined`). | Verified in source | **FIXED (Prior)** |
| 1g / 5c. `GET /api/leave/leave-requests?status=` | HTTP-400-7 | `LeaveView.tsx:291` omitted `|| undefined`, still sending `status=`. | Updated to `(teamFilters.status || undefined)` | **FIXED** |
| 1h / 5d. `GET /api/leave/leave-balances?limit=500` | HTTP-400-8 | `LeaveView.tsx:488` passed `limit: 500` vs `server/routes/leave.ts:99` `.max(200)`. | Updated to `limit: 200` | **FIXED** |
| 2. Accounting first-launch & CoA | DEF-003, DEF-014, DEF-016 | Route order fixed (`accounts.ts`); auto-create profile (`context.ts`); `ChartOfAccountsApiView`/`JournalEntriesApiView` skeletons fixed via `@theme`. | Source + `tsc` verified | **FIXED** |
| 3. Desktop backend visibility & shutdown | DEF-012 | `CREATE_NO_WINDOW`, `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, `ExitRequested`, `WM_ENDSESSION`, `/internal/shutdown`, `pg_ctl stop` implemented in `src-tauri/src/`. | Physical-machine run pending | **PARTIAL (Env)** |
| 4. ERP inventory/purchasing/sales loading | DEF-014 | `InventoryView.tsx`, `ProcurementView.tsx`, `SalesFulfillmentView.tsx` have loading/error/retry/empty states; `erp-api-backing.test.ts` `7/7` PASS. | `vitest.erp` verified | **FIXED** |
| 6 & 7. Executive PDF & CSV exports | DEF-015 | `src/modules/reporting/` generates multi-object PDF 1.7 and RFC 4180 UTF-8 BOM CSV; `export.test.ts` `3/3` PASS. | `vitest.unit` verified | **FIXED** |
| 8. Automation health, alerts, cron deletion | DEF-016 | `classifyAutomationHealth` (`health.test.ts` `7/7` PASS) wired; system-rule deletion guard present; durable cron backend absent. | `vitest.unit` verified | **PARTIAL** |
| 9. Huddles capability | DEF-011 | UI clearly marks Huddles unavailable; 6 real-time media/signaling/TURN prerequisites missing. | External infra missing | **BLOCKED** |
| 10. Task-toggle popup persistence | DEF-010 | `PUT /tasks/:id` + in-flight guard + rollback implemented (`28/28` unit tests PASS; 4 live HTTP assertions skipped without `CRM_TASK_IT=1`). | `vitest.unit` verified | **FIXED (Unit) / PARTIAL (Live)** |
| 11 & 12. Installer & second-machine UAT | IOU-PKG-001..003, IOU-UAT-001, IOU-UPD-001 | Bundled-runtime, CSP, secret sanitization, `initdb` fixes in code; unsigned `pubkey: ""` in `tauri.conf.json` + no virtualization-capable Windows host. | Clean-machine UAT pending | **BLOCKED (Env/Signing)** |
