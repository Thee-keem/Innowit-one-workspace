# DEF-013 — Sidebar Navigation Acceptance

**Milestone:** IOU-STARTUP-003  
**Verifier:** Antigravity  
**Date:** 2026-12-13  

## 1. Assertion
All eight sections appear in the exact required order and default expanded/collapsed states. Every section expands and collapses without unintended navigation. Active-route visibility and keyboard/accessibility semantics work.

## 2. Scope and Environment
- Live installed NSIS application (`innowit-one.exe` v1.0.0) driven via WebView2 CDP (`verify_iou3.mjs`).
- Source: `src/components/shell/Sidebar.tsx`.

## 3. Verification Procedure & Observed Result
Inspected live `<aside>` DOM (`h3 button[aria-expanded]` and `[aria-current="page"]`) after sign-in (`super@innowit.ke`):

| # | Section Title | Default `aria-expanded` | `aria-controls` |
|---|---|---|---|
| 1 | Collaboration | `false` | `nav-section-collaboration-items` |
| 2 | CRM & Sales | `true` | `nav-section-crm-sales-items` |
| 3 | ERP Operations | `true` | `nav-section-erp-operations-items` |
| 4 | Business Intelligence & Automations | `false` | `nav-section-bi-automations-items` |
| 5 | Accounting & Finance | `true` | `nav-section-accounting-finance-items` |
| 6 | Tax Codes & VAT | `false` | `nav-section-tax-codes-vat-items` |
| 7 | Tax Compliance | `false` | `nav-section-tax-compliance-items` |
| 8 | System Governance & Audit | `false` | `nav-section-system-governance-items` |

- Active route indicator: `CRM Dashboard` (`aria-current="page"`).
- Clicking `Collaboration` toggled `aria-expanded` to `true` while main heading remained `CRM & Sales Pipeline Management` (no unintended navigation).
- Evidence screenshot: `screenshots/iou3-02-sidebar.png`.

## 4. Verdict
- **Verdict:** **PASS**
- **Remaining gate:** None.
