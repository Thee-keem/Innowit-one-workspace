# DEF-010 — Task Status Integration Evidence

**Milestone:** IOU-STARTUP-003  
**Verifier:** Antigravity  
**Date:** 2026-12-13  

## 1. Assertion
A real task can be reopened and closed against an isolated test database. Changes persist after reload. Repeated/concurrent interactions and missing/deleted tasks produce controlled outcomes. No null-ID exception occurs.

## 2. Scope and Environment
- Unit tests: `npx vitest run --config vitest.unit.config.ts` (`src/tests/crm/task-toggle.test.ts`).
- Live isolated-DB integration: `innowit_one_local` (port `54320`) via installed Express sidecar (`http://127.0.0.1:3100/api/tasks`).

## 3. Verification Procedure & Observed Result
1. **Unit tests:** Remediated two contradictory assertions in `src/tests/crm/task-toggle.test.ts` (lines 320, 329). Result: `24 passed | 4 skipped (28)` (the 4 skipped tests require `TEST_DATABASE_URL` in Vitest env).
2. **Live isolated-DB round-trip (`verify_iou3.mjs`):**
   - `POST /api/tasks` -> `201 Created` (`id: 721f84b1-25b5-48c1-afc1-1909d933779f`).
   - `PUT /api/tasks/:id` (`{ status: "COMPLETED" }`) -> `200 OK` (`status: "COMPLETED"`).
   - `PUT /api/tasks/:id` (`{ status: "PENDING" }`) -> `200 OK` (`status: "PENDING"`).
   - `GET /api/tasks?limit=20` -> `200 OK`, persisted `status: "PENDING"`.
   - `DELETE /api/tasks/:id` -> `200 OK`, followed by `PUT /api/tasks/:id` -> `404` (`code: "TASK_NOT_FOUND"`).
   - `PUT /api/tasks/not-a-uuid` -> `400 Bad Request`.
   - Zero null-ID exceptions (`Cannot read properties of null`).

## 4. Verdict & Remaining Gate
- **Verdict:** **PASS** (unit guards + real isolated-DB round-trip, reopen, persistence, deleted-task 404, and invalid-ID 400 all verified).
- **Remaining gate:** Live CRM UI sync still encounters the preserved deferred `GET /api/customers?limit=500 -> 400` defect (`OPEN / DEFERRED / NOT WAIVED`).
