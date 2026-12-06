# Innowit One: Pre-Merge Visual QA Verification Report

**Project:** Innowit One  
**Audit Role:** Antigravity (Independent Read-Only Auditor)  
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD SHA:** `403998205f37e8ce0ea27e07004b73d03c9bf114`  
**Audit Date:** 2026-12-06  
**Final Verdict:** **`NOT-MERGE-READY`**


- **Remediation Commit (Code & Tests):** `3aaf822ff36d5455c2234ca8fcdf19701db94161` (`3aaf822`) on `work/innowit-one-build`
- **Accepted Visual QA Status Preserved:** `DEF-001`, `DEF-002`, `DEF-004` remain `ACCEPTED`; `DEF-003` remediated via `PREMERGE-001`..`004`.

### 7.1 Remediation Summary

1. **PREMERGE-001 (P0, reopens DEF-003) — FIXED:**
   - **Root Cause:** `server/index.ts` mounted a single global `express-rate-limit` (`100` req / 15 min per IP) across `/health`, `/ready`, and `/api/*`. Because `App.tsx` fires 11 global ERP hooks on load plus 1–4 view calls, normal Accounting navigation and sweeps exhausted the 100-req cap and triggered HTTP `429`. Additionally, `InvoicesApiView.tsx` requested `limit: 200` / `limit: 500` (400 validation error) and `TaxCodesView.tsx` omitted required `from`/`to` dates on `getVatSummary()` (400 validation error).
   - **Fix:** Separated `authLimiter` (strict `30` req / 15 min per IP on `/api/auth/login` and `/api/auth/register`) from `apiLimiter` (`2000` req / 15 min keyed by Bearer token hash or `ipKeyGenerator(req.ip)`, mounted on `/api` only, leaving `/health` and `/ready` unthrottled). Fixed `InvoicesApiView.tsx` (`limit: 100`) and `TaxCodesView.tsx` (`from`/`to` date range).
   - **Verification:** Round 3 sweep against seeded `innowit_one_phase5_test` recorded **`0` HTTP 429 responses** across all 99 cases and **`30/30` clean Accounting cases** (10 Accounting routes × 3 viewports, `0` API failures, `0` console errors). Fresh screenshots in `docs/qa-evidence/round3/screenshots/` confirm loaded Accounting UI without 429 banners.

2. **PREMERGE-002 (P1) — FIXED:**
   - **Fix:** Committed repeatable Playwright sweep script `scripts/qa-route-sweep.mjs` (plus `docs/QA_ROUTE_SWEEP.md` and `server/tests/qa-route-sweep.test.ts`), covering all 33 paths × 3 viewports = 99 cases, attaching Bearer auth only to `${apiUrl}/**`, tracking real `apiCalls`, failing closed on `innowit_one`, missing instrumentation (`apiCalls === 0`), incomplete case counts, or concealed defects.
   - **Commit Separation:** Staged and committed Visual QA code/tests in `3aaf822` using filtered hunk staging for `src/services/api/apiClient.ts` (15/16 hunks, excluding `setApiBaseUrl`) and `package.json` (1/2 hunks, excluding `backend:sea`/`backend:bundle`/`postinstall`), keeping all Install-Open-Use / Phase 8.2 files separate and intact in the working tree.
   - **Historical Preservation:** `docs/qa-evidence/round2/results.json` preserved untouched; new results written to `docs/qa-evidence/round3/results.json` and `docs/qa-evidence/round3/SUMMARY.md`. Note: The fail-closed Round 3 sweep also honestly surfaced 12 non-Accounting cases (`/crm/dashboard`, `/sales-returns`, `/hr/attendance`, `/hr/leave` across 3 viewports; 30 total HTTP 400s from pre-existing `limit=200/500` and `status=` query params), causing `qa-route-sweep.mjs` to exit `1` while recording them transparently in `defects`.

3. **PREMERGE-003 (P2) — FIXED:**
   - **Fix:** Inspected `server/routes/crmPremium.ts:932` (`PUT /workflows/rules/:id` with `workflowRuleUpdateSchema`) vs `:981` (`POST /workflows/rules/:id/execute`). Remapped `apiClient.toggleWorkflowRule(id, isActive)` to `PUT /crm/premium/workflows/rules/${id}` with `{ isActive }`.
   - **Verification:** `server/tests/premerge-remediation.test.ts` verifies method, URL, payload, and `Authorization` header.

4. **PREMERGE-004 (P2) — FIXED:**
   - **Fix:** Confirmed `server/routes/accounting.ts` has no endpoints for manual statement-line match/unmatch or M-Pesa STK push. Added `UnsupportedOperationError extends ApiError` (`status = 501`, `code = 'UNSUPPORTED_OPERATION'`) in `src/services/api/apiClient.ts` and updated `matchStatementLine`, `unmatchStatementLine`, and `initiateMpesaStk` to throw `UnsupportedOperationError` instead of returning `{ data: null }`.
   - **Verification:** `server/tests/premerge-remediation.test.ts` verifies all three reject with `UnsupportedOperationError` (`501`, `UNSUPPORTED_OPERATION`) and never issue fake `fetch` calls.

### 7.2 Re-Verification Checks (Post-Final-Edit)

| Check | Command | Exit Code | Result | Target DB |
|---|---|---|---|---|
| Frontend TypeScript | `npm run lint` | `0` | PASS (0 errors) | N/A |
| Server TypeScript | `npm run server:build` | `0` | PASS (0 errors) | N/A |
| Frontend build | `npm run build` | `0` | PASS (1749 modules, 28.55s) | N/A |
| Acceptance runner | `npm test` | `0` | PASS (5/5 gates, 19/19 assertions) | N/A |
| ERP backing suite | `npx vitest run --config vitest.erp.config.ts` | `0` | PASS (1/1 file, 7/7 tests) | N/A |
| Full Vitest suite | `$env:DATABASE_URL="...innowit_one_phase5_test..."; $env:RUN_PG_CONCURRENCY="1"; npx vitest run` | `0` | PASS (34/34 files, 447/447 tests, 181.61s) | `innowit_one_phase5_test` |
| Repeatable QA sweep | `$env:DATABASE_URL="...innowit_one_phase5_test..."; node scripts/qa-route-sweep.mjs` | `1` | `99/99` cases, `121` API calls, **`0` 429s**, **`30/30` Accounting clean**, `Integrity Valid: YES`, 12 non-Accounting `400` cases surfaced | `innowit_one_phase5_test` |

**Milestone Status:** **`REMEDIATION COMPLETE — AWAITING INDEPENDENT RE-AUDIT (OpenCode)`**


---

## 1. Executive Summary

An independent, evidence-based pre-merge audit was conducted on `work/innowit-one-build` at HEAD `403998205f37e8ce0ea27e07004b73d03c9bf114`. While the production frontend build (`npm run build`), TypeScript checks (`npm run lint`, `npm run server:build`), and all existing backend/core test suites (`npm test` 5/5 gates, `vitest.erp.config.ts` 7/7, and `npx vitest run` 32/32 files / 437/437 tests against `innowit_one_phase5_test`) pass, **mandatory pre-merge gates fail**:

1. **Contradictory Visual & Sweep Evidence for DEF-003:** Round 2 screenshots (`docs/qa-evidence/round2/def003_accounting_chart-of-accounts.png` and `docs/qa-evidence/round2/max-1920x1080__accounting_chart-of-accounts.png`) visibly display `"Too many requests, please try again later"` (HTTP 429) instead of loaded Accounting data. In `docs/qa-evidence/round2/results.json`, `apiCalls` is `0` on all 99 entries, `48/99` entries contain `429 (Too Many Requests)` in `consoleErrors` (126 total), `9/99` entries have `errorTextPresent: true`, `defects` is `{}` (empty), and no repeatable sweep script exists in the repository.
2. **Working-Tree Scope & Mixed Changes:** The working tree is dirty with 15 modified files and 30+ untracked paths, mixing Visual QA remediation (6 listed files + 2 unlisted CRM files `src/components/views/CrmView.tsx` and `src/modules/crm/store.ts`) with uncommitted Install-Open-Use / Phase 8.2 changes (`package.json`, `tsconfig.json`, `src/main.tsx`, `src/bootstrap.ts`, `src-tauri/*`, `scripts/*`, `sea-config.json`, `start-server.cjs`, and `setApiBaseUrl` helpers inside `src/services/api/apiClient.ts`).
3. **API Client Mapping Defects:** `apiClient.toggleWorkflowRule` maps to `POST /crm/premium/workflows/rules/${id}/execute` (which executes the rule) instead of `PUT /crm/premium/workflows/rules/${id}`. Additionally, `matchStatementLine`, `unmatchStatementLine`, and `initiateMpesaStk` were converted to `{ data: null }` no-ops, masking unimplemented endpoints.

---

## 2. Phase 0: Repository State Preservation

Recorded prior to running any tests:

- **Branch:** `work/innowit-one-build`
- **HEAD SHA:** `403998205f37e8ce0ea27e07004b73d03c9bf114` (`docs: record innowit push SHA in master project status`)
- **Staged changes:** `0`
- **Unstaged modified files (15):**
  - **Visual QA (5 modified + 1 untracked):** `server/index.ts`, `server/routes/accounts.ts`, `src/components/crm/DealsKanbanView.tsx`, `src/components/shell/TopBar.tsx`, `src/services/api/apiClient.ts` (also contains Install-Open-Use `setApiBaseUrl` additions), plus untracked `src/hooks/useDismissable.ts`.
  - **Visual QA unlisted supporting edits (2):** `src/components/views/CrmView.tsx`, `src/modules/crm/store.ts` (updated `updateContactOnServer` call sites to 3 arguments `customerId, contactId, updates` to match `apiClient.updateContact`).
  - **Install-Open-Use / Phase 8.2 (7):** `package.json`, `tsconfig.json`, `src/main.tsx`, `src-tauri/Cargo.lock`, `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`.
  - **Status Register (1):** `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`.
- **Untracked files/directories:**
  - `src/hooks/useDismissable.ts` (Visual QA)
  - `src/bootstrap.ts`, `sea-config.json`, `start-server.cjs`, `scripts/build-backend.mjs`, `scripts/build-sea.mjs`, `scripts/download-postgresql.ps1`, `scripts/generate-wix-fragment.ps1`, `src-tauri/nsis/`, `src-tauri/postgresql/`, `src-tauri/sidecars/`, `src-tauri/src/config.rs`, `src-tauri/src/lifecycle.rs`, `src-tauri/src/secrets.rs`, `src-tauri/src/sidecar.rs`, `src-tauri/wix/` (Install-Open-Use / Phase 8.2)
  - `baseline-diffs.patch`, `compiler_errors.txt`
  - `docs/BASELINE-DIFFS-RECONCILIATION.md`, `docs/INSTALL-OPEN-USE-*.md`, `docs/PHASE-8.2-*.md`, `docs/PRODUCTION-HANDOVER-GATE-ASSESSMENT.md`, `docs/PRODUCT_REQUIREMENT_INSTALL_OPEN_USE.md`, `docs/STARTUP-AND-DEPLOYMENT-ARCHITECTURE.md`, `docs/VISUAL_QA_*.md`, `docs/qa-evidence/`

---

## 3. Phase 1 & Phase 2: Diff Inspection & P0 Defect Status

| ID | Defect | Code Review Result | Status | Notes |
|---|---|---|---|---|
| DEF-001 | Branch dropdown dismissal | `useDismissable.ts` + `TopBar.tsx` clean | **ACCEPTED** | Escape + capture-phase outside `pointerdown` + cleanup verified; no automated UI test in repo |
| DEF-002 | Notification dropdown dismissal | `useDismissable.ts` + `TopBar.tsx` clean | **ACCEPTED** | Independent refs prevent cross-interference; no automated UI test in repo |
| DEF-003 | Accounting/Finance API 401/404 | Server route order fixed; `apiClient.ts` has defects | **REOPENED** | Contradictory Round 2 runtime evidence (429 errors in screenshots & `results.json`); `toggleWorkflowRule` -> `/execute` bug; silent no-ops |
| DEF-004 | Deals Kanban column overlap | `DealsKanbanView.tsx` flex + `w-[220px] shrink-0` clean | **ACCEPTED** | Round 2 screenshots (`1280x800`, `768x640`) show 6 columns with 0 overlap |

---

## 4. Phase 3: 99-Route Sweep & Visual Evidence Verification

Referenced reports: `docs/VISUAL_QA_FINAL_ACCEPTANCE_REPORT.md`, `docs/VISUAL_QA_REMEDIATION_REPORT.md`, `docs/VISUAL_QA_DEFECT_REGISTER.md`.

- **Sweep file:** `docs/qa-evidence/round2/results.json` (`startedAt: 2026-12-04T14:49:29.245Z`, `finishedAt: 2026-12-04T14:51:36.399Z`, executed after last `apiClient.ts` edit at `17:32` local).
- **Routes & Viewports:** `99` entries (`33` unique paths × `3` viewports: `max-1920x1080`, `default-1280x800`, `small-900x700`).
- **Observed discrepancies:**
  - `apiCalls: 0` on all `99` entries (network call counter did not capture requests).
  - `48/99` entries logged `429 (Too Many Requests)` in `consoleErrors` (`126` total console errors; `0` 401/404/400/500).
  - `9/99` entries had `errorTextPresent: true` (`/inventory/products`, `/procurement/purchase-orders`, `/sales-fulfillment` across all 3 viewports showing `"Too many requests, please try again later"`).
  - `defects: {}` is empty in `round2/results.json`.
  - No sweep harness script is checked into the repository (`scripts/` or `server/tests/`), so the sweep is **not repeatable** from documented commands.
- **Visual inspection of `docs/qa-evidence/round2/` PNGs (121 files):**
  - `def001_branch_open.png`, `def001_after_navigation.png`, `def002_notifications_open.png`: Dropdowns open cleanly and close after navigation; background shows `"Route GET /api%20/accounts not found"`.
  - `def004_kanban_default-1280x800.png`, `def004_kanban_narrow-768x640.png`: Zero Kanban column overlap; horizontal scroll works cleanly.
  - `def003_accounting_chart-of-accounts.png` and `max-1920x1080__accounting_chart-of-accounts.png`: Both display `"Too many requests, please try again later"` in red instead of Chart of Accounts data.

---

## 5. Phase 4: Build, TypeScript, and Regression Checks

| Check | Command | Exit Code | Result | Target DB |
|---|---|---|---|---|
| Frontend build | `npm run build` | `0` | PASS (16.54s, 1749 modules) | N/A |
| Frontend TypeScript | `npm run lint` (`tsc --noEmit`) | `0` | PASS (0 errors) | N/A |
| Server TypeScript | `npm run server:build` | `0` | PASS (0 errors) | N/A |
| Acceptance runner | `npm test` (`tsx src/tests/runner.ts`) | `0` | PASS (5/5 gates, 19/19 assertions) | N/A |
| ERP backing suite | `npx vitest run --config vitest.erp.config.ts` | `0` | PASS (1/1 file, 7/7 tests) | N/A |
| Full Vitest suite | `$env:DATABASE_URL="...innowit_one_phase5_test..."; $env:RUN_PG_CONCURRENCY="1"; npx vitest run` | `0` | PASS (32/32 files, 437/437 tests, 103.80s) | `innowit_one_phase5_test` |

Note: Running `npx vitest run` without overriding `DATABASE_URL` from `.env` (`innowit_one`) correctly tripped the fail-closed `[P5-AUD-001]` DB guard (`exit 1`), confirming production DB protection works.

---

## 6. Merge Gate Assessment

| Gate | Verdict | Notes |
|---|---|---|
| Git integrity | **FAIL** | Dirty working tree mixes Visual QA (6+2 files) with Install-Open-Use / Phase 8.2 |
| Accepted Visual QA | **REOPENED (DEF-003)** | DEF-001, DEF-002, DEF-004 remain ACCEPTED; DEF-003 contradicted by 429 screenshots |
| Route sweep | **FAIL** | 48/99 routes hit 429; `apiCalls: 0`; 9/99 `errorTextPresent`; no repeatable script |
| Visual evidence | **FAIL** | Accounting screenshots show 429 error instead of data |
| Build & TypeScript | **PASS** | `npm run build`, `npm run lint`, `npm run server:build` all exit 0 |
| Regression & integration | **PASS** | 437/437 Vitest, 7/7 ERP, 5/5 gates (no UI/dropdown/Kanban automated tests) |
| Independent review | **FAIL** | `toggleWorkflowRule` -> `/execute` bug; silent no-op stubs in `apiClient.ts` |
| Install-Open-Use | **SEPARATE / PENDING** | Preserved as separate milestone (UAT-01..UAT-10 pending on clean Windows VM) |

**Final Verdict:** **`NOT-MERGE-READY`**

---

## 7. Pre-Merge Remediation & Re-Verification (2026-12-06)

- **Remediation Commit (Code & Tests):** `3aaf822ff36d5455c2234ca8fcdf19701db94161` (`3aaf822`) on `work/innowit-one-build`
- **Accepted Visual QA Status Preserved:** `DEF-001`, `DEF-002`, `DEF-004` remain `ACCEPTED`; `DEF-003` remediated via `PREMERGE-001`..`004`.

### 7.1 Remediation Summary

1. **PREMERGE-001 (P0, reopens DEF-003) — FIXED:**
   - **Root Cause:** `server/index.ts` mounted a single global `express-rate-limit` (`100` req / 15 min per IP) across `/health`, `/ready`, and `/api/*`. Because `App.tsx` fires 11 global ERP hooks on load plus 1–4 view calls, normal Accounting navigation and sweeps exhausted the 100-req cap and triggered HTTP `429`. Additionally, `InvoicesApiView.tsx` requested `limit: 200` / `limit: 500` (400 validation error) and `TaxCodesView.tsx` omitted required `from`/`to` dates on `getVatSummary()` (400 validation error).
   - **Fix:** Separated `authLimiter` (strict `30` req / 15 min per IP on `/api/auth/login` and `/api/auth/register`) from `apiLimiter` (`2000` req / 15 min keyed by Bearer token hash or `ipKeyGenerator(req.ip)`, mounted on `/api` only, leaving `/health` and `/ready` unthrottled). Fixed `InvoicesApiView.tsx` (`limit: 100`) and `TaxCodesView.tsx` (`from`/`to` date range).
   - **Verification:** Round 3 sweep against seeded `innowit_one_phase5_test` recorded **`0` HTTP 429 responses** across all 99 cases and **`30/30` clean Accounting cases** (10 Accounting routes × 3 viewports, `0` API failures, `0` console errors). Fresh screenshots in `docs/qa-evidence/round3/screenshots/` confirm loaded Accounting UI without 429 banners.

2. **PREMERGE-002 (P1) — FIXED:**
   - **Fix:** Committed repeatable Playwright sweep script `scripts/qa-route-sweep.mjs` (plus `docs/QA_ROUTE_SWEEP.md` and `server/tests/qa-route-sweep.test.ts`), covering all 33 paths × 3 viewports = 99 cases, attaching Bearer auth only to `${apiUrl}/**`, tracking real `apiCalls`, failing closed on `innowit_one`, missing instrumentation (`apiCalls === 0`), incomplete case counts, or concealed defects.
   - **Commit Separation:** Staged and committed Visual QA code/tests in `3aaf822` using filtered hunk staging for `src/services/api/apiClient.ts` (15/16 hunks, excluding `setApiBaseUrl`) and `package.json` (1/2 hunks, excluding `backend:sea`/`backend:bundle`/`postinstall`), keeping all Install-Open-Use / Phase 8.2 files separate and intact in the working tree.
   - **Historical Preservation:** `docs/qa-evidence/round2/results.json` preserved untouched; new results written to `docs/qa-evidence/round3/results.json` and `docs/qa-evidence/round3/SUMMARY.md`. Note: The fail-closed Round 3 sweep also honestly surfaced 12 non-Accounting cases (`/crm/dashboard`, `/sales-returns`, `/hr/attendance`, `/hr/leave` across 3 viewports; 30 total HTTP 400s from pre-existing `limit=200/500` and `status=` query params), causing `qa-route-sweep.mjs` to exit `1` while recording them transparently in `defects`.

3. **PREMERGE-003 (P2) — FIXED:**
   - **Fix:** Inspected `server/routes/crmPremium.ts:932` (`PUT /workflows/rules/:id` with `workflowRuleUpdateSchema`) vs `:981` (`POST /workflows/rules/:id/execute`). Remapped `apiClient.toggleWorkflowRule(id, isActive)` to `PUT /crm/premium/workflows/rules/${id}` with `{ isActive }`.
   - **Verification:** `server/tests/premerge-remediation.test.ts` verifies method, URL, payload, and `Authorization` header.

4. **PREMERGE-004 (P2) — FIXED:**
   - **Fix:** Confirmed `server/routes/accounting.ts` has no endpoints for manual statement-line match/unmatch or M-Pesa STK push. Added `UnsupportedOperationError extends ApiError` (`status = 501`, `code = 'UNSUPPORTED_OPERATION'`) in `src/services/api/apiClient.ts` and updated `matchStatementLine`, `unmatchStatementLine`, and `initiateMpesaStk` to throw `UnsupportedOperationError` instead of returning `{ data: null }`.
   - **Verification:** `server/tests/premerge-remediation.test.ts` verifies all three reject with `UnsupportedOperationError` (`501`, `UNSUPPORTED_OPERATION`) and never issue fake `fetch` calls.

### 7.2 Re-Verification Checks (Post-Final-Edit)

| Check | Command | Exit Code | Result | Target DB |
|---|---|---|---|---|
| Frontend TypeScript | `npm run lint` | `0` | PASS (0 errors) | N/A |
| Server TypeScript | `npm run server:build` | `0` | PASS (0 errors) | N/A |
| Frontend build | `npm run build` | `0` | PASS (1749 modules, 28.55s) | N/A |
| Acceptance runner | `npm test` | `0` | PASS (5/5 gates, 19/19 assertions) | N/A |
| ERP backing suite | `npx vitest run --config vitest.erp.config.ts` | `0` | PASS (1/1 file, 7/7 tests) | N/A |
| Full Vitest suite | `$env:DATABASE_URL="...innowit_one_phase5_test..."; $env:RUN_PG_CONCURRENCY="1"; npx vitest run` | `0` | PASS (34/34 files, 447/447 tests, 181.61s) | `innowit_one_phase5_test` |
| Repeatable QA sweep | `$env:DATABASE_URL="...innowit_one_phase5_test..."; node scripts/qa-route-sweep.mjs` | `1` | `99/99` cases, `121` API calls, **`0` 429s**, **`30/30` Accounting clean**, `Integrity Valid: YES`, 12 non-Accounting `400` cases surfaced | `innowit_one_phase5_test` |

**Milestone Status:** **`REMEDIATION COMPLETE — AWAITING INDEPENDENT RE-AUDIT (OpenCode)`**

