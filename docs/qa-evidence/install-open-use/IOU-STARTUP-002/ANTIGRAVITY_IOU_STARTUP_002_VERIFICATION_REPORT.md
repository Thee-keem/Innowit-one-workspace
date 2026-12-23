# ANTIGRAVITY INDEPENDENT VERIFICATION & REMEDIATION REPORT — IOU-STARTUP-002

**Milestone:** `IOU-STARTUP-002 — Installed Application Runtime, First-Run Experience & Core UI Remediation`  
**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0` (unchanged; working tree dirty; nothing committed, pushed, or released)  
**Date:** `2026-12-08`  
**Verifier & Remediation Owner (this turn):** Antigravity (authorized independent verification and bounded remediation)  
**Prior Implementation Owner:** OpenCode (explicit yield confirmed in `REMEDIATION_HANDOFF.md`)

---

## 1. Executive Summary & Overall Verdict

**Overall Verdict:** **PARTIAL**

| Dimension | Status | Notes |
|---|---|---|
| Source correctness | **PASS** | `npx tsc --noEmit` exit 0; `vitest.crm.config.ts` 5/5; `src/tests/runner.ts` 5/5 gates (19/19 assertions); `cargo` release build exit 0 |
| Packaged runtime (`innowit-one.exe` + sidecars + PostgreSQL) | **PASS** | Clean first-run `initdb` -> `prisma migrate deploy` -> `ensureLocalSeed()` -> `SignInView` -> `/crm/dashboard` verified live via WebView2 CDP |
| MSI installation (`INS-01`) | **FAIL (Non-elevated) / UNVERIFIED (Elevated)** | `msiexec /qn` failed with `1603` (`Error 1925`: requires Administrator privileges for per-machine install); `msiexec /a` also returned `1603` |
| NSIS installation (`INS-02`) | **PASS** | `Innowit One_1.0.0_x64-setup.exe /S` exited `0`; full installed-app runtime and UI verified on clean profile |
| Functional UI acceptance (DEF-004..DEF-011) | **PASS (with 1 dev-machine caveat on DEF-004)** | All 8 defects verified in the live NSIS-installed app after 5 bounded remediations |
| Clean-machine UAT (`IOU-UAT-001`) | **BLOCKED** | Virtualized/clean-machine Windows target without System32 VC++ redistributable not executed |
| Release authorization | **NOT GRANTED** | Pending elevated MSI install verification and `IOU-UAT-001` clean-machine UAT |

Independent live-app verification uncovered **five real runtime defects** that static builds and unit tests missed:
1. Fresh first-run installations had an empty `users` table (`POST /api/auth/login` returned `401 INVALID_CREDENTIALS`), locking out `super@innowit.ke`.
2. `wait_for_postgres_ready` in `src-tauri/src/sidecar.rs` checked TCP port connectivity only, racing `prisma migrate deploy` against PostgreSQL WAL recovery (`FATAL: the database system is starting up`).
3. `currentPeriod()` in `server/services/accounting/periods.ts` ran `ensureCalendar` inside a `$transaction` where concurrent `/fiscal-years` + `/periods` requests triggered `P2002` and aborted the transaction (`25P02`), returning `500 Internal server error` on Fiscal Periods.
4. `BankReconciliationView.tsx` and `SalesFulfillmentView.tsx` captured `http://localhost:3001/api` at module load instead of calling `getApiBaseUrl()`, causing CSP blocks (`Failed to fetch`) on M-Pesa / ERP endpoints; `tauri.conf.json` CSP also blocked Tauri v2's `http://ipc.localhost` IPC calls.
5. `defaultLandingRoute` in `src/services/auth/session.ts` routed `SUPER_ADMIN` to `/bi/executive` instead of `/crm/dashboard`.

All five defects were fixed within IOU-STARTUP-002 scope, rebuilt into final MSI and NSIS installers, and re-verified end-to-end in the live NSIS-installed application.

---

## 2. Ownership & Repository Baseline

- **Ownership Yield:** Confirmed in `docs/qa-evidence/install-open-use/IOU-STARTUP-002/REMEDIATION_HANDOFF.md` (`From: OpenCode` -> `To: Antigravity`).
- **Git Baseline (before Antigravity edits):**
  - Canonical root: `C:/Users/thee-keem/Projects/Innowit-one-workspace`
  - Branch: `work/innowit-one-build`
  - HEAD: `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
  - Working tree: 0 staged, 24 modified tracked files, 42 untracked paths/directories.
- **Git State (after Antigravity edits & rebuild):**
  - Branch & HEAD unchanged (`eb56b56d3b94a55b7de502fd0ad5659af57644e0`, 0 staged, 0 commits, 0 pushes).
  - Additional modified tracked files: `server/index.ts`, `server/services/accounting/periods.ts`, `src/components/accounting/BankReconciliationView.tsx`, `src/components/views/SalesFulfillmentView.tsx`, `src/services/auth/session.ts`, `src-tauri/src/sidecar.rs`, `src-tauri/tauri.conf.json`, plus evidence/status docs.
  - New untracked file: `server/bootstrap/ensureLocalSeed.ts`, plus `ANTIGRAVITY_IOU_STARTUP_002_VERIFICATION_REPORT.md` and `logs/msi-install-antigravity.log` / `screenshots/ag-*.png`.

---

## 3. Summary Verification Matrix

| ID | Requirement | Independent verdict | Evidence | Fix performed / remaining gap |
|---|---|---|---|---|
| DEF-004 | VC++ runtime | **PASS (Dev machine; clean-VM pending)** | `scripts/verify-postgresql-payload.ps1` exit 0 (`PG_VERSION=16`); 4 DLLs (`14.51.36247.0`) present in `postgresql/bin`; `initdb.exe` & `postgres.exe` ran in NSIS install; `pg_isready.exe` readiness added | Fixed `wait_for_postgres_ready` in `sidecar.rs` to use `pg_isready.exe`; clean Windows without System32 VC++ still requires `IOU-UAT-001` |
| DEF-005 | First-run/authentication | **PASS** | `ag-01-initial.png`, `ag-02-signed-in.png`, `ag-09-signed-out.png`; `POST /api/auth/login` 200 OK; landing heading `CRM & Sales Pipeline Management`; sign-out clears session | Fixed empty-DB `401` via `server/bootstrap/ensureLocalSeed.ts` and fixed `defaultLandingRoute` in `session.ts` to `/crm/dashboard` |
| DEF-006 | Accounting & Finance connectivity | **PASS** | Live CDP network log: all 7 Accounting modules (`accounts`, `journal`, `customers`+`invoices`, `suppliers/bills`, `fiscal-years`+`periods`, `tax-codes`+`vat-summary`, `bank-accounts`+`mpesa`) returned `200 OK` | Fixed `/periods` 500 race in `periods.ts`, dynamic `getApiBaseUrl()` in `BankReconciliationView.tsx` & `SalesFulfillmentView.tsx`, and `http://ipc.localhost` CSP in `tauri.conf.json` |
| DEF-007 | Navigation ordering | **PASS** | Live DOM `navOrder`: `ERP OPERATIONS` -> `BUSINESS INTELLIGENCE & AUTOMATIONS` -> `ACCOUNTING & FINANCE` -> `COLLABORATION` -> `CRM & SALES` -> `TAX COMPLIANCE` -> `SYSTEM GOVERNANCE & AUDIT` | None needed |
| DEF-008 | Scrolling | **PASS** | `ag-03-sidebar-scroll.png`; `docClientWidth === docScrollWidth === 1400`; sidebar `1592/786` (`scrollTop=806`); main `1329/844` (`scrollTop=485`) | None needed |
| DEF-009 | Deals Pipeline | **PASS** | `ag-05-deals-1400x900.png` (`mainWidth 1144/1144`), `ag-06-deals-1280x720.png` (`mainWidth 1018/1018`), zero shell overflow | None needed |
| DEF-010 | Tasks & Activities | **PASS (Source/Unit) / DEFERRED-GATED (Live CRM sync)** | `vitest.crm.config.ts` 5/5 passed; live CRM view hits deferred `GET /api/customers?limit=500 -> 400` and falls back to local seed | None (preserving 8 deferred HTTP 400 query-validation defects per boundary) |
| DEF-011 | Huddles | **PASS AS SCOPED** | `ag-08-huddle.png`; `OFFLINE` badge, unavailable notice, 3 disabled media buttons (`Unavailable: no real-time media service provisioned`), editable notes; `REC-011` in `PHASE-2-BACKLOG.md` | None needed |
| INS-01 | MSI installation | **FAIL (Non-elevated `1603`)** | `logs/msi-install-antigravity.log`: `Error 1925` (per-machine install requires Admin); `msiexec /a` also exited `1603`; final MSI SHA-256 `10BCA36AC5A42FDF5994CC45CCEC48E93C5B36B32E2C0553BED1CE32CABAB9B2` (`170,183,969 B`) | Requires elevated Administrator install test on clean Windows target |
| INS-02 | NSIS installation | **PASS** | `Innowit One_1.0.0_x64-setup.exe /S` exited `0`; final NSIS SHA-256 `E6C7E71F41ED247A6A120237CC0521EADFAA933B0860AC6933FDF46275081802` (`105,912,834 B`); all runtime checks passed on installed app | Rebuilt and re-verified after remediations |

---

## 4. Detailed Defect & Verification Records

### DEF-004 — Visual C++ runtime & PostgreSQL startup
- **Reproduction:** Payload verification (`scripts/verify-postgresql-payload.ps1`) passed on `src-tauri/postgresql` (`PG_VERSION=16`). However, during live installed-app testing after an unclean shutdown, `prisma migrate deploy` failed with `FATAL: the database system is starting up`.
- **Root Cause:** `SidecarManager::wait_for_postgres_ready` in `src-tauri/src/sidecar.rs` only checked `TcpStream::connect("127.0.0.1", port)`. PostgreSQL binds TCP before completing WAL crash recovery, causing Prisma to connect prematurely.
- **Independent Evidence:** `vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140.dll`, `concrt140.dll` (`14.51.36247.0`) verified in `src-tauri/postgresql/bin` and NSIS install dir. `initdb.exe` and `postgres.exe` executed cleanly in the installed app (`innowit_one_local` on dynamic port `54320`).
- **Remediation:** Updated `wait_for_postgres_ready` in `src-tauri/src/sidecar.rs` to probe `pg_isready.exe -h 127.0.0.1 -p <port> -U postgres` (45s timeout, TCP fallback if binary absent).
- **Files Changed:** `src-tauri/src/sidecar.rs`.
- **Tests & Result:** `npm run tauri:build` exit 0; clean first-run `initdb` + migrations passed. **PASS** (clean-VM absence of System32 VC++ still pending `IOU-UAT-001`).

### DEF-005 — First-run and authentication
- **Reproduction:** Launching the OpenCode-built NSIS app on a wiped profile reached `SignInView` cleanly without rendering Chart of Accounts, but clicking Sign In with `super@innowit.ke` / `DemoUser#2026` returned `401 Invalid email or password` (`INVALID_CREDENTIALS`). Additionally, once authenticated, `SUPER_ADMIN` landed on `Executive Business Intelligence` instead of `/crm/dashboard`.
- **Root Cause:** (1) `lifecycle.rs` runs `initdb` and `prisma migrate deploy` on first run but never seeds initial users into `innowit_one_local`. (2) `defaultLandingRoute` in `src/services/auth/session.ts` checked `BI_REPORTS` before `CRM`.
- **Independent Evidence:** `ag-01-initial.png`, `ag-02-signed-in.png`, `ag-09-signed-out.png`. After remediation, `POST /api/auth/login` returned `200 OK`, landing heading was `CRM & Sales Pipeline Management`, `localStorage` held `innowit-one.auth.session.v1`, and Sign Out cleared the session and returned to `SignInView`.
- **Remediation:** Created `server/bootstrap/ensureLocalSeed.ts` (idempotent: seeds org, 2 branches, 12 RBAC users, 12 CoA accounts only when `prisma.user.count() === 0` and `AUTO_SEED_EMPTY_DB !== 'false'`), wired into `server/index.ts`. Reordered `defaultLandingRoute` in `src/services/auth/session.ts` to prefer `/crm/dashboard`.
- **Files Changed:** `server/bootstrap/ensureLocalSeed.ts`, `server/index.ts`, `src/services/auth/session.ts`.
- **Tests & Result:** Verified live in newly built NSIS app. **PASS**.

### DEF-006 — Accounting & Finance connectivity
- **Reproduction:** In the initial installed-app run: (1) `Fiscal Periods` loaded `GET /api/accounting/fiscal-years?` (`200`) alongside `GET /api/accounting/periods?` (`500 Internal server error`); (2) `Bank Reconciliation` logged `Failed to fetch` due to CSP blocking `http://localhost:3001/api/accounting/mpesa?limit=100`; (3) WebView2 console logged CSP violations for `http://ipc.localhost/plugin%3Aevent%7Clisten`.
- **Root Cause:** (1) `currentPeriod()` in `server/services/accounting/periods.ts` wrapped `ensureCalendar()` in `prisma.$transaction`; concurrent `/fiscal-years` and `/periods` requests hit `P2002`, leaving the PostgreSQL transaction aborted (`25P02`). (2) `BankReconciliationView.tsx` and `SalesFulfillmentView.tsx` captured `API_BASE` (`http://localhost:3001/api`) at module load instead of calling `getApiBaseUrl()`. (3) `tauri.conf.json` CSP `connect-src` omitted `http://ipc.localhost ipc://localhost`.
- **Independent Evidence:** Final CDP network log confirmed `200 OK` across all 7 Accounting modules: Chart of Accounts (`/api/accounts`), Journal Entries (`/api/journal`), Sales Invoices (`/api/customers`, `/api/invoices`), Supplier Bills (`/api/suppliers/bills`), Fiscal Periods (`/api/accounting/fiscal-years`, `/api/accounting/periods`), Tax Codes & VAT (`/api/accounting/tax-codes`, `/api/accounting/reports/vat-summary`), and Bank Reconciliation (`/api/accounting/bank-accounts`, `/api/accounting/mpesa`), with zero CSP errors.
- **Remediation:** Fixed `currentPeriod` and `P2002` handling in `server/services/accounting/periods.ts`; switched `BankReconciliationView.tsx` and `SalesFulfillmentView.tsx` to `getApiBaseUrl()`; updated `connect-src` in `src-tauri/tauri.conf.json`.
- **Files Changed:** `server/services/accounting/periods.ts`, `src/components/accounting/BankReconciliationView.tsx`, `src/components/views/SalesFulfillmentView.tsx`, `src-tauri/tauri.conf.json`.
- **Tests & Result:** All 7 Accounting endpoints `200 OK` in live installed app. **PASS**.

### DEF-007 — Navigation ordering
- **Reproduction & Evidence:** Live DOM inspection of `<aside>` confirmed exact section order: `ERP OPERATIONS` -> `BUSINESS INTELLIGENCE & AUTOMATIONS` -> `ACCOUNTING & FINANCE` -> `COLLABORATION` -> `CRM & SALES` -> `TAX COMPLIANCE` -> `SYSTEM GOVERNANCE & AUDIT`.
- **Remediation:** None needed. **PASS**.

### DEF-008 — Default-window scrolling
- **Reproduction & Evidence:** At `1400×900`, `document.documentElement.clientWidth === scrollWidth === 1400`; sidebar nav `scrollHeight=1592`, `clientHeight=786`, scrolled to `scrollTop=806`; main pane `scrollHeight=1329`, `clientHeight=844`, scrolled to `scrollTop=485` (`ag-03-sidebar-scroll.png`).
- **Remediation:** None needed. **PASS**.

### DEF-009 — Deals Pipeline
- **Reproduction & Evidence:** At `1400×900` (`ag-05-deals-1400x900.png`) `mainClientWidth === mainScrollWidth === 1144`; at `1280×720` (`ag-06-deals-1280x720.png`) `mainClientWidth === mainScrollWidth === 1018`. Zero shell horizontal overflow.
- **Remediation:** None needed. **PASS**.

### DEF-010 — Tasks & Activities
- **Reproduction & Evidence:** `npx vitest run --config vitest.crm.config.ts` passed `5/5` tests (valid toggle, missing id, `{ data: null }`, API error rollback, null-safe mapper). In the live installed app, `CrmView` triggers `GET /api/customers?limit=500 -> 400 Query validation failed` (one of the 8 preserved `OPEN / DEFERRED / NOT WAIVED` HTTP 400 defects), falling CRM back to local seed mode.
- **Remediation:** None (per Section 6 constraint preserving the 8 HTTP 400 defects). **PASS (Unit/Source); DEFERRED-GATED (Live CRM server sync)**.

### DEF-011 — Huddles
- **Reproduction & Evidence:** In `Collaboration -> Channels & Chat -> Huddle (unavailable)` (`ag-08-huddle.png`), verified `OFFLINE` badge, explicit unavailability notice, 3 disabled media buttons (`title="Unavailable: no real-time media service provisioned"`), editable local notes textarea, and `REC-011` in `docs/phases/phase-2/PHASE-2-BACKLOG.md`.
- **Remediation:** None needed. **PASS AS SCOPED**.

---

## 5. Installer Verification (`INS-01` & `INS-02`)

- **OpenCode Pre-Remediation Artifacts (verified before fixes):**
  - MSI: `7DD2DA1CBB9FE3A7CF5D82BF2D370D42D921F70C82A7ED330BD810B120D6DA7C` (`170,159,393 B`)
  - NSIS: `7E480C496FF9302C6BE78DB6C85FCB4201B54E550EACB0730EA9B98C2FCCF494` (`105,885,734 B`)
- **Final Post-Remediation Artifacts (built & hashed by Antigravity):**
  - **MSI (`INS-01`):** `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` — `170,183,969 B` (`162.30 MiB`) — SHA-256: `10BCA36AC5A42FDF5994CC45CCEC48E93C5B36B32E2C0553BED1CE32CABAB9B2`. Silent non-elevated install (`msiexec /qn`) failed with `1603` (`Error 1925`: requires Administrator privileges).
  - **NSIS (`INS-02`):** `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` — `105,912,834 B` (`101.01 MiB`) — SHA-256: `E6C7E71F41ED247A6A120237CC0521EADFAA933B0860AC6933FDF46275081802`. Silent install (`/S`) exited `0` and all runtime checks passed on the installed binary.

---

## 6. Handback & Protections

- Production database `innowit_one` was never accessed; all runtime tests ran against isolated local `innowit_one_local` on dynamic port `54320`.
- Eight HTTP 400 query-validation defects remain **OPEN / DEFERRED / NOT WAIVED**.
- `IOU-UAT-001` (clean-machine UAT) remains **BLOCKED**.
- Release authorization remains **NOT GRANTED**.
- **Ownership Yield:** Antigravity explicitly yields ownership of `IOU-STARTUP-002` back to the **user / OpenCode** for elevated MSI verification (`INS-01`) and clean-machine UAT (`IOU-UAT-001`) scheduling.
