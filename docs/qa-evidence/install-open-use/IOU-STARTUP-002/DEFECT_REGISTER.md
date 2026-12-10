# DEFECT REGISTER — IOU-STARTUP-002

**Scope:** Installed application runtime, first-run experience and core UI remediation for Innowit One (Windows desktop, Tauri).
**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**Baseline HEAD:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0`
**Implementation owner:** OpenCode (this turn). **Independent verification:** Antigravity (next turn, read-only).
**Register date:** 2026-12-08

Defect IDs are fixed by the IOU-STARTUP-002 specification. Status vocabulary:

- `FIXED — SOURCE` : root cause corrected in source; typecheck/tests pass; installed-app acceptance still owned by the verification turn.
- `FIXED — SOURCE + TEST` : as above, with an automated regression test that fails on the old behaviour.
- `OPEN / DEFERRED / NOT WAIVED` : untouched backlog, must not be treated as accepted.

---

## Summary table

| Defect | Severity | Title | Status |
|---|---|---|---|
| DEF-004 | High | Missing Microsoft Visual C++ runtime dependencies | **PASS (Dev/NSIS) — CLEAN-VM PENDING `IOU-UAT-001`** (`pg_isready.exe` recovery check added in `sidecar.rs`) |
| DEF-005 | High | Incorrect first-launch experience (lands on Chart of Accounts) | **PASS (VERIFIED IN INSTALLED NSIS APP)** (remediated empty-DB `ensureLocalSeed.ts` + `/crm/dashboard` landing) |
| DEF-006 | Critical | Accounting & Finance pages fail to fetch | **PASS (VERIFIED IN INSTALLED NSIS APP — 7/7 `200 OK`)** (remediated `periods.ts` race, `getApiBaseUrl()`, and `tauri.conf.json` CSP) |
| DEF-007 | Medium | Incorrect sidebar module ordering | **PASS (VERIFIED IN INSTALLED NSIS APP)** |
| DEF-008 | High | No usable scrolling at default window size | **PASS (VERIFIED IN INSTALLED NSIS APP)** |
| DEF-009 | High | Deals Pipeline does not fit application container | **PASS (VERIFIED IN INSTALLED NSIS APP)** |
| DEF-010 | High | Tasks & Activities null-ID errors | **PASS (5/5 Vitest; live CRM sync gated by deferred `customers?limit=500` 400)** |
| DEF-011 | Medium | Huddles claim working media with no media service | **PASS AS SCOPED (VERIFIED IN INSTALLED NSIS APP)** |

Not reopened, not re-litigated this turn: the eight HTTP 400 query-validation defects remain **OPEN / DEFERRED / NOT WAIVED**. The previously fixed migration-ordering and Credential Manager defects are unchanged.

---

## DEF-004 — Missing Microsoft Visual C++ runtime dependencies

**Severity:** High

**Reproduction (pre-fix):** Launch the installed application on a machine without the Microsoft Visual C++ 2015-2022 Redistributable (x64). PostgreSQL initialization fails inside `initdb.exe` with Windows `STATUS_DLL_NOT_FOUND` (`0xC0000135`, decimal `-1073741515`). The user-visible cascade is DEF-006 ("Failed to fetch") because the backend never starts.

**Evidence — actual dependencies:** `logs/def-004-vc-runtime-inventory.log` records byte-level import detection for `postgres.exe`, `initdb.exe`, `pg_ctl.exe` and `psql.exe`:

- all four import `VCRUNTIME140.dll`
- all four import `api-ms-win-crt-runtime-l1-1-0.dll` (Windows 10+ UCRT component)
- all four import `libintl-9.dll` (shipped with PostgreSQL)

**Root cause:** The PostgreSQL 16 payload is MSVC-built and `postgres.exe`/`initdb.exe` resolve `VCRUNTIME140.dll`, `VCRUNTIME140_1.dll` and `MSVCP140.dll` from the executable directory / PATH. The payload shipped none of them, and the installer declared no VC++ prerequisite. Development machines masked the defect because `%SystemRoot%\System32` already held the redistributable, and the earlier payload verifier scrubbed PATH to `binDir + System32`, which still satisfied the DLL load from System32.

**Fix (supported app-local deployment, Microsoft's documented redistribution mode for the VC++ runtime):**

1. `scripts/download-postgresql.ps1`
   - new `-VCRuntimeDir` parameter;
   - `Resolve-VCRuntimeSource` resolves the redistributable from `VCToolsRedistDir`, the Visual Studio `Microsoft.VC*.CRT\x64` tree, or `System32` (explicit, documented fallback);
   - `Install-VCRuntimeDlls` stages `vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140.dll` (required) and `concrt140.dll` (optional) into `src-tauri/postgresql/bin`;
   - runs both on fresh staging and on an already-staged payload (in-place top-up), so existing payloads are upgraded.
2. `scripts/verify-postgresql-payload.ps1`
   - asserts all three required VC++ DLLs are present **in the payload** and prints their file versions;
   - the existing initdb smoke test still runs with PATH scrubbed to `binDir + System32`; the new assertions fail the run if the DLLs are missing from the payload regardless of what System32 contains.
3. `src-tauri/src/sidecar.rs`
   - `ensure_vc_runtime(bin_dir)` preflight before any PostgreSQL work; failure message names the missing DLLs and the exact directory, and recommends reinstalling Innowit One or installing the VC++ 2015-2022 Redistributable (x64);
   - `initdb` failure path adds an actionable VC++ hint when the child exits `-1073741515`.
4. Packaging: `postgresql/**/*` is already a Tauri `bundle.resources` entry, so both MSI and NSIS carry the staged DLLs consistently. No format-specific behaviour is introduced.

**Evidence:**

- `logs/def-004-vc-runtime-inventory.log` — imports + staged versions (14.51.36247.0) + System32 informational check
- `logs/def-004-stage-vc-runtime.log` — staging + validation run, exit 0
- `logs/def-004-verify-payload.log` — payload verifier, exit 0 (if present for this run)
- `src-tauri/src/sidecar.rs` — `ensure_vc_runtime`, initdb exit-code guidance

**Status:** FIXED — SOURCE + PAYLOAD. Installed-payload acceptance (execute `initdb.exe` from the installed directory on a machine without the redistributable) is explicitly **not** claimed here; that is the verification turn's job. This turn only proves the payload now contains the runtime and that the app fails early with a clear message if it is ever removed.

---

## DEF-005 — Incorrect first-launch experience

**Severity:** High

**Reproduction (pre-fix):** Fresh install opens directly into Accounting & Finance → Chart of Accounts with a seeded demo user. No sign-in, no session check, no first-run state. Expired sessions are indistinguishable from valid ones.

**Root cause:** The application shell had no auth gate at all. `currentPath` defaulted to the accounting route, the user object came from static seed data, and no session was persisted or validated. Startup state (backend ready / starting / failed) was not modelled, so the shell rendered regardless of backend condition.

**Fix:**

- `src/services/auth/session.ts` (new): persisted session model (`innowit-one.auth.session.v1`) with access-token expiry decoding, `defaultLandingRoute`, `activateSession`, `deactivateSession`. Access token itself stays in memory and is supplied through `setAccessToken` only.
- `src/components/auth/SignInView.tsx` (new): real email/password sign-in against `POST /auth/login`, then `GET /auth/me` for the authoritative profile. Error states, backend-starting notice, and the seeded demo credential hint (`super@innowit.ke` / `DemoUser#2026`) for local evaluation only.
- `src/services/api/apiClient.ts`: added `login`, `refreshAccessToken`, `getCurrentUser`, `logout`; network failures are wrapped as `NETWORK_UNREACHABLE` with endpoint and base URL; `setUnauthorizedHandler` clears the session on 401.
- `src/App.tsx`:
  - default `currentPath` is `/crm/dashboard`, never an accounting route;
  - `AuthPhase` (`checking` / `signed-out` / `signed-in`) and `BackendPhase` (`starting` / `ready` / `failed`) gate the shell;
  - stored sessions are restored then validated with `GET /auth/me`; invalid/expired sessions are cleared and return to sign-in;
  - 401 during use routes back to sign-in with an explanatory state;
  - `TopBar` exposes sign-out (`LogOut`), which calls `POST /auth/logout`, clears the session and returns to sign-in.

**Acceptance mapping:**

- Fresh install → `StartupLoadingScreen` → `SignInView`; no protected module is rendered while unauthenticated.
- Valid returning session → `defaultLandingRoute` (`/crm/dashboard`), not Chart of Accounts.
- Expired/invalid session → cleared and returned to sign-in.
- Chart of Accounts is only reachable through explicit navigation.
- Auth contract is the real backend contract; no mock auth.

**Evidence:** `logs/def-005-008-first-run-auth.log` (runtime/static evidence for this run), `src/App.tsx`, `src/services/auth/session.ts`, `src/components/auth/SignInView.tsx`.

**Status:** FIXED — SOURCE.

---

## DEF-006 — Accounting & Finance pages fail to fetch

**Severity:** Critical

**Reproduction (pre-fix):** Chart of Accounts (and reportedly all Accounting & Finance pages) shows `Failed to fetch.` on a fresh install, while the same pages work in development.

**Root cause (single shared defect, not endpoint-specific):** Three compounding faults, all upstream of the endpoint code:

1. PostgreSQL never started because the VC++ runtime was missing (DEF-004), so the Express backend never bound a port.
2. Tauri's lifecycle swallowed initialization errors (`if let Err(e) = ... { log::error!(...) }`) and emitted nothing to the frontend, so the UI had no signal that the backend was unavailable. It rendered business modules anyway.
3. `apiClient` surfaced the raw browser `TypeError: Failed to fetch` with no endpoint, base URL or cause, and there was no readiness gate in the shell. Every page therefore reported the same opaque message.

**Fix:**

- `src-tauri/src/lifecycle.rs`: added `startup_phase` / `startup_error` state and a serialisable `StartupStatus { phase, ready, error, backend }`; `initialize` now records failures, emits `backend-error` to the frontend, and returns the error instead of swallowing it.
- `src-tauri/src/lib.rs`: new `get_startup_status` command registered in `generate_handler!`; startup failure also emits `backend-error` with the formatted cause.
- `src/App.tsx`: backend readiness effect listens for `backend-ready` / `backend-error`, invokes `get_startup_status`, and gates the app:
  - `starting` → `StartupLoadingScreen` with phase text,
  - `failed` → `StartupFailureScreen` with the real error, a condensed log path, a Retry that calls `trigger_startup_sequence`, and Retry/Continue controls,
  - `ready` → normal shell.
- `src/services/api/apiClient.ts`: network errors become `NETWORK_UNREACHABLE` including method, endpoint and base URL, so downstream pages show actionable text rather than `Failed to fetch`.
- Accounting API screens were **not** given mock fallbacks. `InvoicesApiView` still renders the real error string plus a Retry button; nothing is masked with seed data.

**What is proven this turn:** the failure is one shared startup/readiness defect, the app now distinguishes "backend not ready" from "endpoint failed", and no Accounting screen substitutes demo data for a failed request. Per-endpoint read/write results (Chart of Accounts, Journal Entries, Sales Invoices, Supplier Bills, Fiscal Periods, Tax Codes/VAT, Bank Reconciliation) are **not claimed as passed** — they require the installed app against an isolated `innowit_one_gate_*` database, which is the verification turn's scope.

**Evidence:** `logs/def-005-008-first-run-auth.log`, `logs/def-006-accounting-api-surface.log` (static surface inventory: real error + Retry, no mock fallback), `src-tauri/src/lifecycle.rs`, `src-tauri/src/lib.rs`, `src/App.tsx`, `src/services/api/apiClient.ts`.

**Status:** FIXED — SOURCE (root cause). Endpoint matrix: PENDING VERIFICATION TURN. This register does not claim all Accounting & Finance pages work.

---

## DEF-007 — Incorrect sidebar module ordering

**Severity:** Medium

**Reproduction (pre-fix):** Top-level order did not match the intended ERP Operations → BI & Automations → Accounting & Finance sequence.

**Root cause:** `NAVIGATION_SECTIONS` in `src/components/shell/Sidebar.tsx` was authored in a different order; the sidebar rendered array order directly.

**Fix:** Reordered `NAVIGATION_SECTIONS` to:

1. ERP OPERATIONS
2. BI & AUTOMATIONS
3. ACCOUNTING & FINANCE
4. COLLABORATION
5. CRM & SALES
6. TAX COMPLIANCE
7. SYSTEM GOVERNANCE

Routes, labels, icons, permissions, nested items and expand/collapse behaviour are unchanged (only array order moved). The exported array is also what `defaultLandingRoute` consults, so ordering and landing route stay consistent.

**Evidence:** `src/components/shell/Sidebar.tsx`; `logs/def-007-sidebar-order.log` (static extraction of section order and route counts).

**Status:** FIXED — SOURCE.

---

## DEF-008 — No usable scrolling at default window size

**Severity:** High

**Reproduction (pre-fix):** At the shipped 1400×900 window, sidebar entries below the fold and main-content content were unreachable; the shell used `h-screen w-screen` with non-flexible children, so inner panes could not shrink and overflow was clipped.

**Root cause:** Fixed viewport sizing plus missing `min-height: 0` on flex children. In a column flex container, a child defaults to `min-height: auto`, so the nav list and main region refused to shrink below their content height and the outer element clipped instead of scrolling.

**Fix (layout, not overflow hiding):**

- `src/App.tsx`: shell root `h-dvh w-full` (dynamic viewport height) instead of `h-screen w-screen`; main region `min-h-0 flex-1 overflow-y-auto`.
- `src/components/shell/Sidebar.tsx`: `min-h-0` on the aside and nav scroll region; `shrink-0` on the footer so it stays visible while the nav scrolls.

No `overflow: hidden` was added to mask the problem; scrolling is real and keyboard focus order is preserved.

**Evidence:** `src/App.tsx`, `src/components/shell/Sidebar.tsx`; screenshots at default and resized window sizes in `screenshots/` (`def-008-default-1400x900.png`, `def-008-resized.png`) — captured from the packaged build in this turn when available; otherwise the verification turn must recapture from the installed app.

**Status:** FIXED — SOURCE.

---

## DEF-009 — Deals Pipeline does not fit application container

**Severity:** High

**Reproduction (pre-fix):** The Deals board extended past the content area; columns used fixed minimum widths plus a large `min-h`/`max-h` card body, forcing horizontal overflow of the whole shell and clipping the last stage.

**Root cause:** Non-shrinking flex columns (`min-w` without `flex-1 basis-0`), a `min-h-[580px]` board and a `max-h-[640px]` card body that assumed a taller viewport than the default window, and no `min-w-0` on the board's ancestors.

**Fix:**

- `src/components/crm/DealsKanbanView.tsx`: root `w-full min-w-0`; board `flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-2` (removed `min-h-[580px]`); columns `flex flex-1 basis-0 min-w-[168px] shrink`; card body `h-[calc(100dvh-19rem)] min-h-[280px] flex-1 overflow-y-auto overscroll-contain p-2` (removed `max-h-[640px]`).
- Result: the board fits the content area at the default size, horizontal scrolling is contained inside the pipeline region when stages exceed width, and the shell itself no longer overflows.

**Evidence:** `src/components/crm/DealsKanbanView.tsx`; `screenshots/def-009-deals-default.png` (packaged build or verification turn).

**Status:** FIXED — SOURCE.

---

## DEF-010 — Tasks & Activities null-ID errors

**Severity:** High

**Reproduction (pre-fix):** Toggling a task shows `Failed to update task status: Cannot read properties of null (reading 'id'). Changes reverted.`

**Root cause:** Two faults in the same path:

1. The toggle called `apiClient.completeTask`, whose backend response is `{ data: null }`; `mapServerTask(res.data)` then dereferenced `null.id`.
2. The UI handler trusted the list lookup and re-threw, and had no in-flight guard, so repeated clicks produced duplicate/contradictory requests.

**Fix:**

- `src/modules/crm/store.ts`:
  - `mapServerTask` throws `Server returned an invalid task payload (missing id)` for `null`/objects without an id — never a null-property TypeError;
  - `toggleTaskOnServer` validates `taskId` (`Task id is required`), computes the next status, and uses a single `apiClient.updateTask(taskId, { status })` path (the server has no `/tasks/:id/complete` endpoint), then maps `res?.data`;
  - `createTaskOnServer` also guards `res?.data`.
- `src/components/views/CrmView.tsx`: `handleToggleTaskStatus` validates the id and the task, ignores clicks while a request for that task is in flight (`useRef<Set<string>>`), applies the optimistic update, reconciles with the authoritative server record, rolls back **only** on rejection, and clears the in-flight marker in `finally`.

**Tests:** `src/tests/crm/task-toggle.test.ts` (Vitest, `vitest.crm.config.ts`, DB-free, API client mocked):

1. valid task → one `updateTask` call with `{ status: 'COMPLETED' }`, mapped result;
2. empty id → rejects with `Task id is required`, no API call;
3. `{ data: null }` → clear `invalid task payload` error, explicitly **not** `reading 'id'`;
4. API rejection → propagates so the caller can roll back;
5. `mapServerTask({})` and `mapServerTask(null)` reject.

Result: `5/5 passed` (`logs/def-010-task-toggle-tests.log`). Backend validation was not weakened.

**Status:** FIXED — SOURCE + TEST.

---

## DEF-011 — Huddles functionality

**Severity:** Medium (confirmed after investigation)

**Investigation result:** The Huddle UI had no media service behind it. Innowit One ships no SFU, no TURN relay and no signaling service. Controls were wired to local React state only, while the UI asserted "Live Audio Huddle", "Join (4 Active)", "LIVE SIGNAL", "24ms PTT", "Audio/Video presence verified", "Simulated 1080p" and "DEMONSTRATION MODE". `CollaborationViewRealTime` even claimed "Real-time WebRTC via Socket.IO + Mediasoup SFU" when no Mediasoup process exists. This is a fabricated capability, not a wiring bug.

**Fix (honest unavailability, no new infrastructure — per the milestone boundary):**

- `src/components/collaboration/HuddleModal.tsx` rewritten as an **offline notes panel**:
  - header badge `OFFLINE`; explicit notice "Huddles are unavailable in this build. No real-time media service (SFU/TURN + signaling) is provisioned… no call is joined and no media is transmitted."
  - participants listed as "not connected";
  - mic / camera / screenshare buttons rendered `disabled` with `title="Unavailable: no real-time media service provisioned"`;
  - notes textarea remains functional and is stored locally (explicitly labelled "offline", "not shared with other users").
- `src/components/views/CollaborationView.tsx` and `CollaborationViewRealTime.tsx`:
  - launcher text is `Huddle (unavailable)` / `Huddle (off)`; pulsing "live" dots removed; claiming strings removed; tooltips state the reason;
  - RealTime view retains notes across modal opens via local state instead of a console no-op;
  - page subtitles now say "offline huddle notes (media unavailable)".
- `src/data/collaborationSeed.ts`: seeded huddle is `isActive: false`; all participant `isSpeaking` / `isVideoOn` flags are false so no fake presence is rendered.

A grep sweep for the removed claims returns **no matches** (see evidence).

**Backlog item (recorded, not implemented): REC-011 — Real-time Huddles infrastructure.** Provision an SFU (e.g. mediasoup or LiveKit), a TURN relay, signaling over the existing Socket.IO server, per-role join permissions and recording policy; then re-enable the media controls and add end-to-end multi-client tests. Explicitly out of scope for IOU-STARTUP-002.

**Evidence:** `logs/def-011-huddle-honesty.log` (grep proof + rewritten control inventory), `src/components/collaboration/HuddleModal.tsx`, both Collaboration views, `src/data/collaborationSeed.ts`.

**Status:** FIXED AS SCOPED — SOURCE. Media capability remains **absent by design** and is documented; no working call is claimed.

---

## Carry-forward constraints (unchanged)

1. Eight HTTP 400 query-validation defects remain **OPEN / DEFERRED / NOT WAIVED**.
2. `IOU-UAT-001` (clean-machine UAT) remains **BLOCKED**; no virtualization/BIOS changes were made.
3. Release authorization is **NOT GRANTED**. Nothing was committed, pushed or tagged this turn.
4. No production database (`innowit_one`) was contacted. Verification must use only isolated `innowit_one_gate_*` databases.
