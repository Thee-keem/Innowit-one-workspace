# ANTIGRAVITY — AUTHENTICATED VISUAL QA REPORT

**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`  
**Authenticated Screenshots Directory:** `docs/qa-evidence/ui-modernization/screenshots-modules-6-7-8-authenticated/`  
**Historical Invalid Screenshots Preserved At:** `docs/qa-evidence/ui-modernization/screenshots-modules-6-7-8/` (24 unauthenticated Sign-In PNGs)  
**Visual QA Reviewer:** Antigravity (direct image inspection; Nemotron 3.5 SuperVL was NOT executed and is NOT claimed)  
**Date:** 2026-12-20

---

## 1. Screenshot Provenance & Hash Verification

- **Sign-In Fix Verification:** `signin-desktop.png` (`1440x900`) confirms the `#1B2436` brand panel spans 100% of the desktop viewport height (`min-h-screen`).
- **Authenticated Modules 6–8 Capture:** `24` PNGs (`8` routes × `3` viewports: Desktop `1440x900`, Tablet `768x1024`, Mobile `390x844`) captured after real UI login as `super@innowit.ke` against `vite preview` + `innowit_one_phase5_test`.
- **SHA-256 Uniqueness:** **24/24 unique SHA-256 hashes** (zero duplicate Sign-In captures).

---

## 2. Route-by-Route Visual Inspection Findings

| Route | Desktop (`1440x900`) | Tablet (`768x1024`) | Mobile (`390x844`) | Findings |
|---|---|---|---|---|
| `/accounting/tax-codes` (`TaxCodesView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders `Tax Codes & VAT Summary`, `KES 0.00` VAT cards, and `EmptyState` cleanly. Mobile squeezed by permanently open `256px` sidebar (`AGY-010`). |
| `/etims/configuration` (`EtimsView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders all 4 cards, OSCU/VSCU selector, masked credentials, and GL mappings cleanly. |
| `/etims/queue` (`EtimsView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders outbox table, status badges, telemetry buttons, and right-hand Fiscal Control Record inspector cleanly. |
| `/etims/credit-notes` (`EtimsView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders Credit Notes Register table and `Issue Credit Note` CTA cleanly. |
| `/etims/reconciliation` (`EtimsView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders 4 KPI cards and 3-Way Reconciliation Audit table cleanly. |
| `/system/audit-logs` (`AuditLogsView`) | **PASS** | **PASS (with shell squeeze)** | **FAIL (shell squeeze)** | Desktop renders 4 KPI cards, entity/action filters, and 8 audit rows with clear contrast. |
| `/system/rbac` (`RbacMatrixView`) | **PASS** | **PARTIAL (header clips)** | **FAIL (shell squeeze)** | Tablet `Switch Active Test Role` button clips right edge due to open `256px` sidebar (`AGY-010`). |
| `/system/hardening` (`Phase8HardeningView`) | **PASS** | **PARTIAL** | **FAIL (shell squeeze)** | Mobile (`390x844`) content squeezed to `~134px` width, clipping `Export JSON Report` and heading (`AGY-010`). |

---

## 3. Visual Defects Logged During Authenticated Inspection

| ID | Severity | Component | Description | Status |
|---|---|---|---|---|
| **AGY-010** | P2 | `src/components/shell/Sidebar.tsx` | `Sidebar` remains `w-64` (`256px`) at `768px` tablet and `390px` mobile unless manually collapsed, squeezing main content to `~134px` on mobile and clipping header buttons. | **OPEN** (discovered during Visual QA; left untouched to preserve `DEF-013` desktop shell contract) |
| **AGY-011** | P3 | `src/components/ui/KPICard.tsx` | On CRM Dashboard (`1440x900`), large `Ksh 35,900,000.00` values at `text-2xl` overflow into the right-hand icon box and clip. | **OPEN** (discovered during Visual QA) |
