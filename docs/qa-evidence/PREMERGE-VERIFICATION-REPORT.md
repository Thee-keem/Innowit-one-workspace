# Innowit One — Phase 8 Visual QA Pre-Merge Verification Report

**Status authority:** supporting evidence to `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` (which remains the sole status authority).
**Verification date:** 2026-12-06
**Coordinating agent:** OpenCode (implementation coordinator)
**Independent reviewer:** `reviewer` subagent (read-only, did not implement the changes) — final verdict **PASS** (third round; earlier round returned `CONDITIONAL PASS`)
**Final decision:** **MERGE AUTHORIZED and PROMOTED** — `4039982..eb56b56` fast-forwarded to `innowit/work/innowit-one-build` (see §9).

---

## 1. Gate table

| Gate | Result | Evidence | Outstanding issues |
|---|---|---|---|
| A — Evidence and reproducibility | **PASS** | `docs/qa-evidence/round3/` intact (13 tracked files, 11 screenshots); separate reproduction matched every recorded metric | None. 99/99 cases *exercised*, not 99/99 passing |
| B — Regression/integration tests | **PASS** (after dependency remediation) | Clean `npm ci` from the committed manifest, then all 7 checks exit 0, including root vitest 34/34 files, 447/447 tests | None |
| C — Independent review | **PASS** | Reviewer reassessed the dependency commit and explicitly upgraded from `CONDITIONAL PASS` | None |
| D - Merge authorization | **AUTHORIZED — all 6 preconditions satisfied; PROMOTED** | Range `4039982..eb56b56` = 3 commits, 182 files, no Phase 8.2 artifacts | Push completed to `innowit/work/innowit-one-build`; `main` untouched |
| Install-Open-Use UAT | **PENDING — separately proven only** | UAT-01..UAT-10 not re-run here | Clean-Windows install, first-launch/restart, customer acceptance remain outstanding |

No merge commit, deploy, or production-database operation was performed; promotion was a fast-forward push only (§9).

---

## 2. Baseline and final state

| Item | At start | At end |
|---|---|---|
| Repository | `C:/Users/thee-keem/Projects/Innowit-one-workspace` | unchanged |
| Branch | `work/innowit-one-build` | unchanged |
| HEAD | `752f8cab837c23a384526da1e64f966ccd740a04` | `eb56b56d3b94a55b7de502fd0ad5659af57644e0` |
| HEAD parent | `3aaf822ff36d5455c2234ca8fcdf19701db94161` | `752f8ca` |
| Staged | 0 | 0 |
| Modified tracked | 8 | 9 (`+ INNOWIT_ONE_MASTER_PROJECT_STATUS.md`, the required deliverable edit) |
| Untracked | 1448 | 1449 (`+ docs/qa-evidence/PREMERGE-VERIFICATION-REPORT.md`) |
| Production database | never contacted | never contacted |

Verification was executed against pristine detached worktrees, not the dirty live tree, because the live tree mixes in uncommitted Install-Open-Use / Phase 8.2 work. This is why the first reproduction cites `apiClient.ts:25` instead of the baseline's `:49`: the committed tree excludes the uncommitted base-URL refactor, proving committed code was measured. `.env` points at production `innowit_one`, so it was never used; every DB command received an explicit `innowit_one_phase5_test` URL under the fail-closed `[P5-AUD-001]` guard.

---

## 3. Commits and file scope examined

The authorized range is `4039982..eb56b56` — **3 commits, 182 unique files**:

| Commit | Purpose | Files |
|---|---|---|
| `3aaf822ff36d5455c2234ca8fcdf19701db94161` | Code + tests: rate-limiter split, accounts route order, `apiClient` fixes, `useDismissable`, TopBar/CRM/Kanban/Invoices/TaxCodes, sweep script, 2 new test files | 15 (+1002 / −121) |
| `752f8cab837c23a384526da1e64f966ccd740a04` | Docs + evidence: QA reports, rounds 1–3 evidence (151 PNGs), master status | 167 (+12679 / −6) |
| `eb56b56d3b94a55b7de502fd0ad5659af57644e0` | Dependency-only: declare `supertest` + `@types/supertest` so the root suite is reproducible | 2 (+305 / −0) |

No Phase 8.2 / Install-Open-Use artifact appears in the range (`src-tauri/`, `sea-config.json`, `scripts/build-*.mjs`, `download-postgresql.ps1`, `docs/INSTALL-OPEN-USE-*`, `docs/PHASE-8.2-*`, `start-server.cjs`, `baseline-diffs.patch` — none present).

Overlap with uncommitted work is exactly two files, `package.json` and `src/services/api/apiClient.ts`. The devDependency hunk was staged surgically, so the commit contains only the two manifest lines and none of the user's `backend:sea` / `backend:bundle` / `postinstall` scripts, which remain unstaged.

---

## 4. Evidence integrity and reproduction

Original evidence, untouched before and after verification:

| File | Bytes | SHA-256 (live working tree) |
|---|---|---|
| `docs/qa-evidence/round3/results.json` | 69,149 | `A0649C6DD160812792976F5125A19C3BB4730225A669A8C8D2BA71F6D699B9E6` |
| `docs/qa-evidence/round3/SUMMARY.md` | 13,070 | `4CDEE65B15236A5D6D5F36AC946EE4750B74F9AA9A846389FB61FCC66AF06853` |

`docs/qa-evidence` holds 159 files / 151 PNGs (round1 24/19, round2 122/121, round3 13/11). Round 3 ships `screenshots/` for Accounting routes by design; `QA_CAPTURE_ALL=1` is needed for all 99 cases. `git status --porcelain -- docs/qa-evidence` was empty throughout, so committed evidence is unmodified.

Reproduction was captured separately and never overwrote the baseline:

```
node scripts/qa-route-sweep.mjs
cwd: i1-verify-752f8ca        exit code: 1 (by design)
output: i1-verify-752f8ca/docs/qa-evidence/repro-round3-20261206/
window: 2026-12-06T11:49:24.880Z → 2026-12-06T11:50:44.057Z
```

| Metric | Recorded (`round3`, 06:01Z) | Reproduction (11:49Z) |
|---|---|---|
| Cases | 99 | 99 |
| API calls | 121 | 121 |
| HTTP 429 | 0 | 0 |
| API failures | 30 | 30 |
| Console errors | 51 | 51 |
| Cases with failures | 12 | 12 |
| Accounting clean | 30/30 | 30/30 |
| Integrity valid | YES | YES |
| Overall verdict | FAIL | FAIL |

Reproduction is exact, including per-request failure counts and the same 12 case IDs. The recorded FAIL verdict is preserved and not reinterpreted: **99/99 cases were exercised, not 99/99 passed**.

A reviewer-reported SHA discrepancy (`F18E5FF…` / `F190641…`) was investigated: it is a CRLF-vs-LF artefact of the isolated worktree checkout. The live tree matches the recorded hashes and git reports the path clean, so content is identical with no tampering.

---

## 5. HTTP 400 failure-by-failure analysis

All 30 failures are emitted by shipped application code. The sweep injects no query parameters; it navigates via the sidebar and records the browser's real requests. Every pattern also exists at baseline `4039982`, so none is a regression introduced by these commits.

| # | Request | Client call site | Server validator | Occurrences | Classification |
|---|---|---|---|---|---|
| 1 | `GET /api/customers?limit=500` | `src/modules/crm/store.ts:106` | `server/routes/customers.ts:31` `max(100)` | 6 (2 routes × 3 viewports) | APPLICATION_DEFECT |
| 2 | `GET /api/warehouses?limit=500` | `SalesReturnsView.tsx:93` | `warehouses.ts:24` `max(100)` | 3 | APPLICATION_DEFECT |
| 3 | `GET /api/products?limit=500` | `SalesReturnsView.tsx:93` | `products.ts:26` `max(100)` | 3 | APPLICATION_DEFECT |
| 4 | `GET /api/sales-orders?limit=200` | `SalesReturnsView.tsx:93` | `salesOrders.ts:37` `max(100)` | 3 | APPLICATION_DEFECT |
| 5 | `GET /api/employees?limit=200` | `AttendanceView.tsx:106`, `LeaveView.tsx:141` | `employees.ts:29` `max(100)` | 6 (2 routes × 3 viewports) | APPLICATION_DEFECT |
| 6 | `GET /api/attendance?status=&page=1&limit=20` | `AttendanceView.tsx:128` passes `''` | `attendance.ts:66` `z.enum([...]).optional()` | 3 | APPLICATION_DEFECT |
| 7 | `GET /api/leave/leave-requests?status=&page=1&limit=20` | `LeaveView.tsx:206` passes `''` | `leave.ts:122` `z.enum([...]).optional()` | 3 | APPLICATION_DEFECT |
| 8 | `GET /api/leave/leave-balances?limit=500` | `LeaveView.tsx:393` | `leave.ts:47` `max(200)` | 3 | APPLICATION_DEFECT |
| | **Total** | | | **30** | 30 application defects / 0 expected-validation / 0 harness-mismatch |

Per-case distribution (identical in both runs):

| Case | Route | Viewport | API failures | Console errors |
|---|---|---|---|---|
| 3 | `/crm/dashboard` | max-1920x1080 | 1 | 3 |
| 20 | `/sales-returns` | max-1920x1080 | 4 | 5 |
| 22 | `/hr/attendance` | max-1920x1080 | 2 | 3 |
| 23 | `/hr/leave` | max-1920x1080 | 3 | 6 |
| 36 | `/crm/dashboard` | default-1280x800 | 1 | 3 |
| 53 | `/sales-returns` | default-1280x800 | 4 | 5 |
| 55 | `/hr/attendance` | default-1280x800 | 2 | 3 |
| 56 | `/hr/leave` | default-1280x800 | 3 | 6 |
| 69 | `/crm/dashboard` | small-900x700 | 1 | 3 |
| 86 | `/sales-returns` | small-900x700 | 4 | 5 |
| 88 | `/hr/attendance` | small-900x700 | 2 | 3 |
| 89 | `/hr/leave` | small-900x700 | 3 | 6 |

Console errors reconcile exactly: 30 raw `400 (Bad Request)` loads plus 21 application logs (`Failed to load employees` ×6, `Failed to load customers from server` ×3, `CRM Server sync error` ×3, `Failed to fetch reference data` ×3, `Failed to load team requests` ×3, `Failed to load leave balances for adjustment` ×3) = **51**. No console error is unexplained.

Accounting: **30 cases, 0 API failures, 0 console errors, 0 `errorTextPresent`** — genuinely clean, consistent with the DEF-003 remediation.

**Impact.** Primary data loads are broken on 4 of 33 routes: the CRM customer list, the Sales Returns warehouse/product/sales-order dropdowns, the employee filters in Attendance and Leave, the Attendance records table, the Leave team-requests table, and the Leave adjustment balance dropdown.

**Disposition.** Pre-existing at baseline `4039982`, reproduced identically, not introduced by these commits, and deferred as tracked backlog rather than waived. The independent reviewer examined the evidence in both rounds and accepted deferral for the Visual QA scope.

Root cause pattern: `apiClient.getAccounts()` already pages internally because that route caps `limit` at 100, but no equivalent guard exists for these eight endpoints.

---

## 6. Gate B — exact commands, exit codes, totals

### 6.1 First pass at `752f8ca` (worktree `i1-verify-752f8ca`)

| # | Command | Exit | Totals | Result |
|---|---|---|---|---|
| 1 | `npx tsc --noEmit` | 0 | 0 errors | PASS |
| 2 | `npx tsc -p tsconfig.server.json --noEmit` | 0 | 0 errors | PASS |
| 3 | `npm run server:build` | 0 | emitted `dist/server/index.js` | PASS |
| 4 | `npm run build` | 0 | 1745 modules, 1.80 s | PASS |
| 5 | `npm test` | 0 | 5/5 gates, 19/19 assertions | PASS |
| 6 | `npx vitest run --config vitest.erp.config.ts` | 0 | 1 file, 7/7 | PASS |
| 7 | `npx vitest run` — **as committed** | **1** | **17/34 files failed at import** | **FAIL** |

Failure signature in all 17 files:

```
Error: Cannot find package 'supertest' imported from .../server/tests/<name>.integration.test.ts
```

`supertest` and `@types/supertest` occurred zero times in `package.json`, `package-lock.json`, and `git log -S supertest -- package.json`, at `752f8ca` and equally at baseline `4039982`. The documented 447/447 was therefore not reproducible from the committed manifest.

### 6.2 Dependency remediation — `eb56b56`

| Item | Value |
|---|---|
| Declared | `"supertest": "^7.3.2"`, `"@types/supertest": "^7.2.1"` |
| Resolved from lock | supertest 7.3.2, @types/supertest 7.2.1 |
| Lockfile | `lockfileVersion: 3`, +303 / −0, 25 entries = supertest closure only, no other package added, removed, or bumped |
| Staging method | committed blob = `HEAD:package.json` + the two devDeps, staged via `git update-index --cacheinfo`; `package-lock.json` staged normally |
| Excluded | the user's uncommitted `backend:sea` / `backend:bundle` / `postinstall` scripts and every other working-tree change |

### 6.3 Clean-install verification (worktree `i1-clean-eb56b56`, no pre-existing `node_modules`)

| Step | Command | Exit | Duration | Totals |
|---|---|---|---|---|
| 00 | `npm ci --no-audit --no-fund` | 0 | 276.3 s | 480 packages; tree remained 0 porcelain entries |
| 08 | `npx tsc --noEmit` | 0 | 4.8 s | 0 errors |
| 09 | `npx tsc -p tsconfig.server.json --noEmit` | 0 | 3.2 s | 0 errors |
| 10 | `npm run server:build` | 0 | 5.2 s | commonjs marker emitted |
| 11 | `npm run build` | 0 | 4.2 s | built in 973 ms (only the pre-existing chunk-size warning) |
| 12 | `npm test` | 0 | 5.9 s | 5/5 gates, 19/19 assertions |
| 13 | `npx vitest run --config vitest.erp.config.ts` | 0 | 1.9 s | 1 file, 7/7 |
| 14 | `npx vitest run` | 0 | 50.9 s | **34/34 files, 447/447 tests** |

DB-backed step 14 used `innowit_one_phase5_test` explicitly; production `innowit_one` was never contacted. No skipped tests, no `.only`, no deleted assertions. The two QA-added test files contribute 4 + 6 = 10 tests, exactly the 437 → 447 delta over the 2026-12-03 audit.

Logs: `i1-gateB/07-npm-ci.log`, `i1-gateB/clean/08..14-*.log`.

---

## 7. Install-Open-Use / Phase 8.2 preservation

* Nothing was staged, committed, reset, stashed, cleaned, or overwritten beyond the three authorized commits. `0` staged before and after.
* The normalized diff over the eight pre-existing modified files is byte-identical before and after the dependency commit (SHA-256 `2D1921D7BBC8F5C48B2CE1F0…` on both sides; only git's `index` header blob IDs differ, because `package.json`'s committed base gained two lines).
* The commit range contains no Phase 8.2 artifact.
* UAT-01..UAT-10 were not executed or re-evaluated. Visual QA verification is **not** installation or customer acceptance.

---

## 8. Independent reviewer

**Identity/role:** `reviewer` subagent — read-only multimodal auditor, P0 READ, did not implement any part of these commits.

**Round 1 verdict: `CONDITIONAL PASS`.** Blocking condition: declare the missing test dependency so the root suite is reproducible from the committed manifest.

**Round 2 verdict: `PASS`.** The reviewer independently confirmed the dependency commit is additive-only, the lockfile adds only supertest's closure, the committed `package.json` excludes the user's scripts hunk, user work is preserved, and the clean-install run reproduces 34/34 files and 447/447 tests. It also confirmed the 30-defect disposition and Install-Open-Use separation were unchanged, and reported no new blocking or non-blocking findings.

Transparency note: the reviewer issued `PASS` on independent inspection of `eb56b56` and the lockfile, plus the archived clean-install evidence in §6.3 (produced by this coordinator in a fresh worktree). Its own redundant `npm ci` re-run subsequently completed successfully (480 packages in about 3 minutes), independently confirming the clean-install result. The reviewer's non-blocking observation about the API cap rising 100 → 2000 per 15 min (with a strict 30 on auth endpoints) remains recorded for future DoS hardening.

---

## 9. Merge decision

**All six Gate D preconditions are satisfied.**

| Precondition | Status |
|---|---|
| 1. Evidence preserved and reproducibility demonstrated | SATISFIED |
| 2. All sweep failures classified with acceptable dispositions | SATISFIED (30/30 classified, deferral accepted) |
| 3. Regression/integration/type-check/build gates pass | SATISFIED (clean install, 7/7 checks) |
| 4. Independent review returns `PASS` | SATISFIED (explicit upgrade) |
| 5. Merge contains only the intended commits | SATISFIED for `4039982..eb56b56` (3 commits, 182 files) |
| 6. Working tree and user changes preserved | SATISFIED |

**Promotion executed on 2026-12-06** after explicit user authorization, targeting the only base that satisfies precondition 5:

```
$ git push innowit HEAD:refs/heads/work/innowit-one-build
   4039982..eb56b56  HEAD -> work/innowit-one-build
PUSH_EXIT=0
remote tip now: eb56b56d3b94a55b7de502fd0ad5659af57644e0
```

This is a fast-forward with no merge commit, so no file in the working tree was rewritten and the uncommitted Phase 8.2 work is untouched. `main` (`2178425`) was deliberately not touched: fast-forwarding it would absorb 42 commits, 39 of them outside the verified range, and remains a separate decision.

Exact promotion record:

```
range : 4039982..eb56b56   (fast-forward, no merge commit)
commits:
  eb56b56 chore(test): declare supertest devDependencies for root vitest suite
  752f8ca docs(qa): record pre-merge remediation, Round 3 sweep evidence, and master status
  3aaf822 fix(qa): resolve pre-merge visual QA defects and add repeatable 33x3 sweep
files : 182 unique (15 + 167 + 2, with package.json/package-lock.json shared)
target: innowit/work/innowit-one-build  (fast-forwarded 2026-12-06)
```

---

## 10. Remaining blockers and next actions

**No verification blockers remain.** Outstanding items:

1. **Promotion.** DONE on 2026-12-06: `4039982..eb56b56` pushed to `innowit/work/innowit-one-build` (fast-forward, exit 0). `main` remains untouched; a 42-commit merge to `main`, if ever wanted, is a separate decision.
2. **Backlog — 8 application defects behind the 30 HTTP 400s.** Add `getAccounts`-style pagination guards to `getCustomers`, `getWarehouses`, `getProducts`, `getSalesOrders`, `getEmployees`, `getAttendanceRecords`, `getLeaveRequests`, `getLeaveBalances`, and omit `status` when empty in `AttendanceView` / `LeaveView`. Re-run the sweep and expect 0 API failures.
3. **Separate release gate — Install-Open-Use.** Clean-Windows install, first-launch and restart, non-production backend connectivity, and customer acceptance (UAT-01..UAT-10). Visual QA is not installation acceptance.

---

**Evidence locations:** reproduction and logs under `C:/Users/thee-keem/AppData/Local/Temp/opencode/i1-verify-752f8ca`, `i1-clean-eb56b56`, `i1-gateB/`, `i1-baseline/`, `i1-supertest/`. Original evidence remains `docs/qa-evidence/round1..3/`.
