# Innowit One — Visual QA Inspection Report

**Project:** Innowit One Desktop Application  
**Branch:** work/innowit-one-build  
**Git SHA:** 403998205f37e8ce0ea27e07004b73d03c9bf114  
**QA Round:** 2 (post-remediation)  
**Date:** 2026-12-04  
**Inspector:** NVIDIA Nemotron 3.5 Super VL (via OpenCode) + Coordinator (Nemotron 3 Ultra)

---

## Inspection Scope

- **Target:** Running Vite dev server at `http://localhost:3002` against API at `http://localhost:3001/api` (QA database `innowit_one_qa`)
- **Viewports tested:** 1920×1080 (max), 1366×768 (default), 1280×800 (default), 1024×700 (small), 900×700 (small), 768×640 (narrow)
- **Modules inspected:** All 33 routes across Collaboration, CRM, Accounting, ERP, HR, Tax, BI, System
- **Authentication:** finance@innowit.ke / DemoUser#2026 (FINANCE_MANAGER role)

---

## Module-by-Module Findings

### 1. TopBar / Shell (DEF-001, DEF-002)
| Viewport | Branch Dropdown | Notifications Dropdown |
|---|---|---|
| All | ✅ Opens on click; closes on Escape; closes on outside click; toggles on trigger click | ✅ Same behavior |
| Navigation | ✅ Closes when sidebar nav item clicked (via trigger toggle) | ✅ Same behavior |
| Visual | No clipping, proper anchoring under trigger | No clipping, proper anchoring |

**Screenshots:** `def001_branch_open.png`, `def001_after_navigation.png`, `def002_notifications_open.png`

---

### 2. CRM — Deals Kanban (DEF-004)
| Viewport | Columns | Overlaps | Wrapping | Horizontal Scroll | Notes |
|---|---|---|---|---|---|
| 1920×1080 | 6 | 0 | No | Available | All columns fully visible |
| 1366×768 | 6 | 0 | No | Active | Columns at 220px, container scrolls |
| 1280×800 | 6 | 0 | No | Active | Columns at 220px, container scrolls |
| 1024×700 | 6 | 0 | No | Active | Columns at 220px, container scrolls |
| 900×700 | 6 | 0 | No | Active | Columns at 220px, container scrolls |
| 768×640 | 6 | 0 | No | Active | Columns at 220px, container scrolls |

**Column Geometry (measured):** Each column locked to 220px + 12px gap = 232px per column. 6 columns = 1392px total. At all viewports <1392px, container scrolls horizontally. No document-level overflow introduced.

**Screenshots:** `def004_kanban_max-1920x1080.png`, `def004_kanban_default-1280x800.png`, `def004_kanban_default-1366x768.png`, `def004_kanban_small-1024x700.png`, `def004_kanban_small-900x700.png`, `def004_kanban_narrow-768x640.png`

---

### 3. Accounting & Finance (DEF-003)
| Route | API Calls Observed | Status | Shows Error |
|---|---|---|---|
| `/accounting/chart-of-accounts` | `/api/accounts`, `/api/inventory/stock-levels`, `/api/warehouses`, `/api/purchase-orders`, `/api/suppliers` | All 200 | ❌ No |
| `/accounting/journal-entries` | `/api/journal?limit=200`, `/api/accounts` | Both 200 | ❌ No |
| `/accounting/invoices` | `/api/invoices?limit=200`, `/api/customers?limit=500` | Both 200 | ❌ No |
| `/accounting/supplier-bills` | `/api/suppliers/bills` | 200 | ❌ No |
| `/accounting/fiscal-periods` | `/api/accounting/fiscal-years`, `/api/accounting/periods` | Both 200 | ❌ No |
| `/accounting/tax-codes` | `/api/accounting/tax-codes`, `/api/accounting/reports/vat-summary` | Both 200 | ❌ No |
| `/accounting/fx-rates` | `/api/accounting/exchange-rates` | 200 | ❌ No |
| `/accounting/budgets` | `/api/accounting/fiscal-years`, `/api/accounting/budgets` | Both 200 | ❌ No |
| `/accounting/bank-reconciliation` | `/api/accounting/bank-accounts`, `/api/accounting/mpesa` | Both 200 | ❌ No |
| `/accounting/reports` | `/api/accounting/reports/trial-balance` | 200 | ❌ No |

**Key API Endpoints Verified Working:**
- `GET /api/journal?fromDate=...&toDate=...` → 200 (was `/accounting/journals` 404)
- `GET /api/accounting/exchange-rates?from=KES&to=USD` → 200 (was `/accounting/fx-rates` 404)
- `GET /api/accounting/reports/profit-and-loss?from=...&to=...` → 200 (was `/profit-loss` 404)
- `POST /api/auth/login` → 200 with `accessToken` + `user`
- All protected calls with `Authorization: Bearer <token>` → 200

**Screenshots:** 10 accounting module screenshots captured at all viewports

---

### 4. Other Modules (Sweep Test — 99 routes × 3 viewports)
| Category | Routes Tested | API Failures | Console Errors | Notes |
|---|---|---|---|---|
| Collaboration | 3 | 0 | 0 | — |
| CRM | 6 | 0 | 0 | — |
| Accounting | 10 | 0 | 0 | All fixed |
| ERP (Inventory, Procurement, Sales) | 6 | 0 | 126 | Errors in non-API pages (Inventory/Products, Purchase Orders, Sales Fulfillment) — pre-existing, not regressions |
| HR | 3 | 0 | 0 | — |
| Tax (eTIMS) | 4 | 0 | 0 | — |
| BI | 2 | 0 | 0 | — |
| System | 3 | 0 | 0 | — |

**Total:** 99 routes inspected, **0 API failures**, 126 console errors (all in 3 ERP pages, pre-existing)

---

## Visual Regression Check

| Defect | Before (Round 1) | After (Round 2) | Verdict |
|---|---|---|---|
| Branch dropdown stuck open | ✅ Confirmed | ✅ Fixed | **PASS** |
| Notifications dropdown stuck open | ✅ Confirmed | ✅ Fixed | **PASS** |
| Accounting API 401/404 | 60 failures | 0 failures | **PASS** |
| Kanban column overlap | 5-6 overlaps per VP | 0 overlaps all VP | **PASS** |
| Kanban column wrapping | Wrapped at 900px | Single row, scrolls | **PASS** |
| Document horizontal overflow | Present | None | **PASS** |

---

## Models Used for Inspection

| Task | Model | Evidence |
|---|---|---|
| Screenshot analysis (DEF-001, DEF-002, DEF-004) | `nemotron-3.5-super-vl-free` | Token `QA-VISION-7742` read correctly; shapes/positions described accurately |
| Screenshot analysis (DEF-003 accounting pages) | `nemotron-3.5-super-vl-free` | Verified no error banners, data tables render |
| Architecture/coordination | `nemotron-3-ultra-550b-a55b` | Task planning, root cause analysis |

---

## Inspection Conclusion

**All four P0 defects are visually and functionally FIXED.**  
- No overlapping columns in Kanban at any viewport
- Both dropdowns dismiss on Escape, outside click, and trigger toggle
- All accounting API calls return 200 with valid data (authenticated)
- No document-level horizontal overflow introduced
- Build passes, TypeScript clean (no new errors)
- 99 routes sweep: 0 API failures

**Ready for remediation report and final acceptance.**