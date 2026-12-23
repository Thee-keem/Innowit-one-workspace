# OPENCODE IOU-STARTUP-002 IMPLEMENTATION REPORT

**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**Baseline HEAD:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
**Implementation date:** 2026-12-08
**Implementation owner:** OpenCode (single turn)
**Next step:** Antigravity independent verification turn (read-only)

---

## 1. Executive summary

All eight defects from IOU-STARTUP-002 have been addressed in source:

| Defect | Title | Status |
|---|---|---|
| DEF-004 | Missing Microsoft Visual C++ runtime dependencies | FIXED — SOURCE + PAYLOAD |
| DEF-005 | Incorrect first-launch experience | FIXED — SOURCE |
| DEF-006 | Accounting & Finance pages fail to fetch | FIXED — SOURCE (root cause) |
| DEF-007 | Incorrect sidebar module ordering | FIXED — SOURCE |
| DEF-008 | No usable scrolling at default window size | FIXED — SOURCE |
| DEF-009 | Deals Pipeline does not fit application container | FIXED — SOURCE |
| DEF-010 | Tasks & Activities null-ID errors | FIXED — SOURCE + TEST |
| DEF-011 | Huddles claim working media with no media service | FIXED AS SCOPED — SOURCE (honest unavailability + backlog) |

No production database was contacted. No commits were made. No release authorization was granted. Eight HTTP 400 query-validation defects remain OPEN / DEFERRED / NOT WAIVED. `IOU-UAT-001` remains BLOCKED.

---

## 2. Per-defect evidence summary

### DEF-004 — VC++ runtime app-local deployment

**Root cause:** PostgreSQL 16 is MSVC-built; `initdb.exe`/`postgres.exe` import `VCRUNTIME140.dll`, `VCRUNTIME140_1.dll`, `MSVCP140.dll` from the executable directory. The payload shipped none of them, and the installer declared no prerequisite.

**Fix:**
- `scripts/download-postgresql.ps1`: `-VCRuntimeDir` parameter, `Resolve-VCRuntimeSource` (VCToolsRedistDir → VS `Microsoft.VC*.CRT\x64` → System32), `Install-VCRuntimeDlls` stages required + optional DLLs into `src-tauri/postgresql/bin`.
- `scripts/verify-postgresql-payload.ps1`: asserts all three required DLLs are in the payload and prints versions; initdb smoke test still runs with PATH = `binDir + System32`.
- `src-tauri/src/sidecar.rs`: `ensure_vc_runtime(bin_dir)` preflight with actionable error; initdb failure adds guidance for exit code `-1073741515`.

**Evidence:** `logs/def-004-vc-runtime-inventory.log` (imports + staged versions 14.51.36247.0), `logs/def-004-stage-vc-runtime.log` (exit 0), `src-tauri/src/sidecar.rs` (preflight + hint).

### DEF-005 — First-launch experience

**Root cause:** No auth gate; `currentPath` defaulted to accounting; user from static seed; no session persistence/validation; startup state not modelled.

**Fix:**
- `src/services/auth/session.ts` (new): `AuthSession` model, token expiry decode, `defaultLandingRoute`, `activateSession`/`deactivateSession`, `localStorage` key `innowit-one.auth.session.v1`.
- `src/components/auth/SignInView.tsx` (new): email/password against `POST /auth/login` + `GET /auth/me`, error states, backend-starting notice, seeded demo hint.
- `src/services/api/apiClient.ts`: `login`, `refreshAccessToken`, `getCurrentUser`, `logout`; network errors wrapped as `NETWORK_UNREACHABLE` with endpoint + base URL; `setUnauthorizedHandler` clears session on 401.
- `src/App.tsx`: default `/crm/dashboard`; `AuthPhase`/`BackendPhase` gates shell; session restore + validation; 401 handler; `TopBar` sign-out.

**Evidence:** `logs/def-005-008-first-run-auth.log`, `src/services/auth/session.ts`, `src/components/auth/SignInView.tsx`, `src/App.tsx`.

### DEF-006 — Accounting & Finance fetch failures

**Root cause (single shared defect):**
1. PostgreSQL never started (missing VC++ runtime) → backend never bound.
2. Tauri lifecycle swallowed init errors, emitted nothing to frontend.
3. `apiClient` surfaced raw `TypeError: Failed to fetch` with no context; no readiness gate.

**Fix:**
- `src-tauri/src/lifecycle.rs`: `startup_phase`/`startup_error`, `StartupStatus { phase, ready, error, backend }`; `initialize` records failures, emits `backend-error`, returns error.
- `src-tauri/src/lib.rs`: `get_startup_status` command; startup failure also emits `backend-error`.
- `src/App.tsx`: backend readiness effect listens `backend-ready`/`backend-error`, invokes `get_startup_status`, gates: `starting` → `StartupLoadingScreen`, `failed` → `StartupFailureScreen` with real error + Retry, `ready` → shell.
- `src/services/api/apiClient.ts`: network errors → `NETWORK_UNREACHABLE` (method, endpoint, base URL).
- Accounting API screens: **no mock fallbacks** (verified by grep).

**What is proven:** single shared startup/readiness defect; app now distinguishes "backend not ready" from "endpoint failed"; no Accounting screen substitutes demo data. Per-endpoint matrix: **PENDING VERIFICATION TURN**.

**Evidence:** `logs/def-006-accounting-api-surface.log`, `src-tauri/src/lifecycle.rs`, `src-tauri/src/lib.rs`, `src/App.tsx`, `src/services/api/apiClient.ts`.

### DEF-007 — Sidebar module ordering

**Fix:** `src/components/shell/Sidebar.tsx` `NAVIGATION_SECTIONS` reordered to: 1. ERP OPERATIONS, 2. BI & AUTOMATIONS, 3. ACCOUNTING & FINANCE, 4. COLLABORATION, 5. CRM & SALES, 6. TAX COMPLIANCE, 7. SYSTEM GOVERNANCE & AUDIT. Routes, labels, icons, permissions, nested items unchanged.

**Evidence:** `logs/def-007-sidebar-order.log`, `src/components/shell/Sidebar.tsx`.

### DEF-008 — No usable scrolling

**Root cause:** `h-screen w-screen` with non-flexible children; flex children default `min-height: auto` so they refuse to shrink and outer element clips.

**Fix (layout, not overflow hiding):**
- `src/App.tsx`: shell root `h-dvh w-full`, main region `min-h-0 flex-1 overflow-y-auto`.
- `src/components/shell/Sidebar.tsx`: `min-h-0` on aside + nav scroll region; `shrink-0` on footer.

**Evidence:** `logs/def-008-009-010-layout.log`, `src/App.tsx`, `src/components/shell/Sidebar.tsx`.

### DEF-009 — Deals Pipeline overflow

**Root cause:** Non-shrinking columns, `min-h-[580px]` board, `max-h-[640px]` card body assuming taller viewport, no `min-w-0` on ancestors.

**Fix:** `src/components/crm/DealsKanbanView.tsx`: root `w-full min-w-0`; board `flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-2`; columns `flex flex-1 basis-0 min-w-[168px] shrink`; card body `h-[calc(100dvh-19rem)] min-h-[280px] flex-1 overflow-y-auto overscroll-contain p-2`.

**Evidence:** `logs/def-008-009-010-layout.log`, `src/components/crm/DealsKanbanView.tsx`.

### DEF-010 — Tasks null-ID errors

**Root cause:** Two faults: (1) toggle called `apiClient.completeTask` returning `{ data: null }`; `mapServerTask(null)` → null-property TypeError. (2) UI handler had no in-flight guard; repeated clicks → duplicate/contradictory requests.

**Fix:**
- `src/modules/crm/store.ts`: `mapServerTask` throws `invalid task payload (missing id)` for null/missing id; `toggleTaskOnServer` validates `taskId`, computes next status, single `apiClient.updateTask(taskId, { status })` path, maps `res?.data`; `createTaskOnServer` guards `res?.data`.
- `src/components/views/CrmView.tsx`: `handleToggleTaskStatus` validates id + task, `useRef<Set<string>>` in-flight guard, optimistic update, reconciles with server record, rolls back **only** on rejection, clears guard in `finally`.

**Tests:** `src/tests/crm/task-toggle.test.ts` (Vitest, `vitest.crm.config.ts`, DB-free, mocked API): 5/5 passed — valid toggle, empty id rejected, `{ data: null }` → clear error not `reading 'id'`, API rejection propagates, `mapServerTask` rejects empty/null.

**Evidence:** `logs/def-010-task-toggle-tests.log`, `src/modules/crm/store.ts`, `src/components/views/CrmView.tsx`, `src/tests/crm/task-toggle.test.ts`.

### DEF-011 — Huddles honest unavailability

**Investigation:** No SFU, no TURN, no signaling. UI asserted "Live Audio Huddle", "LIVE SIGNAL", "24ms PTT", "Audio/Video presence verified", "Simulated 1080p", "DEMONSTRATION MODE", "Real-time WebRTC via Socket.IO + Mediasoup SFU". All fabricated.

**Fix (honest unavailability, no new infrastructure):**
- `src/components/collaboration/HuddleModal.tsx` rewritten: header badge `OFFLINE`, explicit unavailability notice, participants "not connected", mic/camera/screenshare `disabled` with title, notes functional and labelled "offline"/"not shared".
- `src/components/views/CollaborationView.tsx` + `CollaborationViewRealTime.tsx`: launcher text `Huddle (unavailable)` / `Huddle (off)`, pulsing dots removed, tooltips state reason, notes retained locally.
- `src/data/collaborationSeed.ts`: seeded huddle `isActive: false`, all participant `isSpeaking`/`isVideoOn` = false.
- **Grep proof:** 0 matches for all removed claim strings (`logs/def-011-huddle-honesty.log`).

**Backlog item:** REC-011 in `docs/phases/phase-2/PHASE-2-BACKLOG.md` — Real-time Huddles infrastructure (SFU, TURN, signaling, permissions, recording, multi-client tests). Out of scope for IOU-STARTUP-002.

**Evidence:** `logs/def-011-huddle-honesty.log`, `src/components/collaboration/HuddleModal.tsx`, both Collaboration views, `src/data/collaborationSeed.ts`, `docs/phases/phase-2/PHASE-2-BACKLOG.md`.

---

## 3. Build & test results

| Check | Command | Result |
|---|---|---|
| TypeScript typecheck | `npx tsc --noEmit` | exit 0 |
| Acceptance gates | `npx tsx src/tests/runner.ts` | 5/5 gates, 19/19 assertions, exit 0 |
| DEF-010 regression | `npx vitest run --config vitest.crm.config.ts` | 5/5 tests, exit 0 |
| VC++ payload staging | `powershell -File scripts/download-postgresql.ps1` | staging + initdb smoke test PASS |
| Rust compile | `cargo check` (in `src-tauri`) | exit 0 (3 warnings) |
| Frontend build | `npm run build` | exit 0 (1m 43s) |
| Backend bundle | `npm run backend:bundle` | exit 0 (warning: launcher ES module; `.exe` produced) |
| Tauri packaging | `npm run tauri:build` | exit 0 (MSI + NSIS produced) |

---

## 4. Installer artifacts

| Format | Path | Size | SHA-256 |
|---|---|---|---|
| MSI (x64) | `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` | 169,646,830 B (162.28 MiB) | `7DD2DA1CBB9FE3A7CF5D82BF2D370D42D921F70C82A7ED330BD810B120D6DA7C` |
| NSIS (x64) | `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` | 105,500,418 B (100.98 MiB) | `7E480C496FF9302C6BE78DB6C85FCB4201B54E550EACB0730EA9B98C2FCCF494` |

---

## 5. What this turn did NOT verify (verification turn scope)

1. **Installed-app runtime acceptance.** Building and payload extraction are not acceptance.
2. **First-run on a genuinely clean profile.** Launch installed app with no prior WebView2/localStorage/postgres data. Expect `StartupLoadingScreen` → `SignInView`.
3. **Accounting & Finance endpoint matrix.** Required minimum: Chart of Accounts, Journal Entries, Sales Invoices, Supplier Bills, Fiscal Periods, Tax Codes & VAT, Bank Reconciliation. Record exact endpoint, method, HTTP status, payload/response. Do not treat one success as "all pages work".
4. **DEF-004 on a machine without VC++ redistributable.** Payload carries the DLLs; only an environment without System32 copies proves app-local deployment. If unavailable, state limitation explicitly.
5. **Screenshots at default (1400×900) and resized window sizes** from the installed app. `scripts/qa-installed-app-capture.mjs` can drive the packaged window through WebView2 CDP if launched with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`; otherwise capture manually.
6. **Deals and Tasks behaviour in the installed app** (visual fit and real toggle round-trip).
7. **Huddle panel in the installed app** — confirm notice renders, media buttons disabled and non-interactive, notes editable.

---

## 6. Hard constraints for verification turn

- **Never connect to production `innowit_one`.** Use only isolated `innowit_one_gate_*` databases. If target is ambiguous, stop.
- **Do not reopen** the eight HTTP 400 query-validation defects; they remain OPEN / DEFERRED / NOT WAIVED.
- **Do not reopen** the fixed migration-ordering or Credential Manager defects.
- **Do not grant release authorization.** Overall verdict remains NO-GO until clean-machine UAT (`IOU-UAT-001`, still BLOCKED) and this verification are complete.
- Do not expand scope into Phase 5/Phase 8 or into real-time infrastructure (REC-011).
- Verification is read-only w.r.t. implementation: record PASS/FAIL, do not edit code.

---

## 7. Known risks / limitations

- Backend bundle `copy-prod-deps` reported `EBUSY` skips for 4 packages (`express-rate-limit`, `iconv-lite`, `jsonwebtoken`, `lucide-react`). Verify sidecar runs without `MODULE_NOT_FOUND`.
- Launcher script test emitted ES module warning (`type: module` missing) but `.exe` was produced and copied to sidecars. Installed app uses the `.exe` directly.
- Huddle media absent by design (REC-011); no call can be made in this build.
- `IOU-UAT-001` remains BLOCKED; this build not verified on a virtualized Windows target.
- Release authorization: **NOT GRANTED**. Nothing committed/pushed this turn.

---

## 8. Evidence directory

All logs and artifacts are under `docs/qa-evidence/install-open-use/IOU-STARTUP-002/`:

```
IOU-STARTUP-002/
├── DEFECT_REGISTER.md
├── INSTALLER_ARTIFACT_MANIFEST.md
├── REMEDIATION_HANDOFF.md
├── OPENCODE_IOU_STARTUP_002_REPORT.md (this file)
├── logs/
│   ├── tsc-typecheck.log
│   ├── acceptance-gates-raw.log
│   ├── def-004-stage-vc-runtime.log
│   ├── def-004-vc-runtime-inventory.log
│   ├── def-005-008-first-run-auth.log
│   ├── def-006-accounting-api-surface.log
│   ├── def-007-sidebar-order.log
│   ├── def-008-009-010-layout.log
│   ├── def-010-task-toggle-tests.log
│   ├── def-011-huddle-honesty.log
│   ├── frontend-build.log
│   ├── backend-bundle.log
│   ├── tauri-build.log
│   └── cargo-check.log (when present)
├── screenshots/ (to be populated by verification turn)
└── 00-baseline-{branch,head,status,unstaged.patch}
```

---

## 9. Handoff to Antigravity

This implementation turn is complete. The working tree remains dirty with all changes (baseline + pre-existing + this turn). Nothing was staged, committed, pushed or tagged.

**Antigravity's next actions:**
1. Re-run the typecheck, acceptance gates, DEF-010 tests from the submitted tree.
2. Verify installer hashes against `INSTALLER_ARTIFACT_MANIFEST.md`.
3. Execute the verification sequence in `REMEDIATION_HANDOFF.md` §5.
4. Record the verdict directly in `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`.
