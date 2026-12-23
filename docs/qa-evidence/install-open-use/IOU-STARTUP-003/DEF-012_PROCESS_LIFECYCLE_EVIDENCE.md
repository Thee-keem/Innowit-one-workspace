# DEF-012 — Background Process Lifecycle Evidence

**Milestone:** IOU-STARTUP-003
**Owner:** OpenCode (coordinating lead) — DEF-012 workstream
**Date:** 2026-12-13
**Branch:** `work/innowit-one-build`
**Baseline HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25`
**Independently re-verified by:** OpenCode lead (commands re-run in the correct repository, not accepted from a subagent report)

---

## 1. Assertion

Tray Quit and supported Windows logoff/shutdown paths initiate controlled application-owned
shutdown, close backend database connections before PostgreSQL stops, terminate owned processes
within documented bounds, leave no orphan processes, and preserve database data.

---

## 2. Scope and Environment

- Repository: `C:\Users\thee-keem\Projects\Innowit-one-workspace`
- Files in scope:
  - `src-tauri/src/lib.rs` — `ExitRequested` handler, tray quit, `INNOWIT_SELFTEST_EXIT`, session-end registration
  - `src-tauri/src/exit_guard.rs` — **NEW** pure state machine + 5 unit tests
  - `src-tauri/src/session_end.rs` — **NEW** `WM_QUERYENDSESSION` / `WM_ENDSESSION` message-only window handler
  - `src-tauri/src/lifecycle.rs` — existing idempotent shutdown delegation
  - `src-tauri/src/sidecar.rs` — existing graceful `stop_backend()` → `stop_postgres()`
  - `src-tauri/src/process_guard.rs` — existing Windows Job Object containment
  - `src-tauri/Cargo.toml` — added `Win32_Graphics_Gdi` feature

**Verification commands (re-run in this cycle, output quoted verbatim below):**

```
cargo check      → CARGO_CHECK_EXIT=0
cargo test --lib → CARGO_TEST_EXIT=0  (5 passed; 0 failed)
```

---

## 3. Previously Verified Behavior (A) — Cited, Not Re-claimed

From the earlier DEF-012 evidence (Antigravity), not re-executed here:

- **Job Object containment** (`process_guard.rs`): `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` — live result `ORPHANS_AFTER_EXIT=0`.
- **No console windows**: `CREATE_NO_WINDOW` on all child spawns.
- **App-owned logs**: `logs_dir()` with 5 MiB rotation.
- **`/internal/shutdown` authentication**: 403 without `x-innowit-shutdown-token`.
- **Graceful order**: `stop_backend()` (HTTP shutdown, wait, polite then forced `taskkill`) → `stop_postgres()` (`pg_ctl stop -m fast`).
- **Idempotent `lifecycle.shutdown()`**: `shutting_down` lock prevents duplicate cleanup.

---

## 4. Newly Reproduced: Tray-Quit Code Path (B)

### 4.1 Verified source anchors

| Behaviour | Location | Verified |
|---|---|---|
| Tray "Quit" calls `app.exit(0)` | `lib.rs:221-226` | yes |
| `ExitRequested` intercepts and consults the shared guard | `lib.rs:340-346` | yes |
| `AlreadyComplete` → allow exit immediately | `lib.rs:346-350` | yes |
| `AlreadyInProgress` → `api.prevent_exit()` + log + wait | `lib.rs:352-357` | yes |
| `Started` → `api.prevent_exit()`, spawn graceful shutdown | `lib.rs:358-361` | yes |
| Shutdown completion → `mark_complete()` then `app.exit(0)` | `lib.rs:375-377` | yes |
| Session-end handler registration | `lib.rs:29`, `lib.rs:295-300` | yes |
| `INNOWIT_SELFTEST_EXIT=1` self-test trigger | `lib.rs:283-291` | yes |

### 4.2 Unit-test evidence (reproduced)

```
running 5 tests
test exit_guard::tests::state_transitions_idle_shuttingdown_complete ... ok
test exit_guard::tests::duplicate_exit_requests_run_cleanup_exactly_once ... ok
test exit_guard::tests::reset_for_test_works ... ok
test exit_guard::tests::later_requests_after_completion_allow_exit_immediately ... ok
test exit_guard::tests::exit_request_during_in_progress_shutdown_does_not_start_second ... ok

test result: ok. 5 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.06s
CARGO_TEST_EXIT=0
```

`cargo check` output:

```
warning: variable does not need to be mutable
  --> src\secrets.rs:26:13
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 33s
CARGO_CHECK_EXIT=0
```

The single warning is pre-existing and unrelated (`secrets.rs`, not touched by DEF-012).

### 4.3 Self-test trigger — **not executed in this cycle**

`INNOWIT_SELFTEST_EXIT=1` calls the identical `app.exit(0)` as the tray item. The log strings
exist in source:

```
lib.rs:288  "INNOWIT_SELFTEST_EXIT=1 detected; triggering self-test exit after init"
lib.rs:368  "ExitRequested shutdown completed successfully in {} ms"
lib.rs:371  "ExitRequested shutdown finished with errors after {} ms: {:#}"
lib.rs:376  "Exit cleanup complete; terminating application"
```

**No self-test run output is claimed here.** The only built binary on disk
(`src-tauri/target/release/innowit-one.exe`, 2026-12-13 12:27) predates the DEF-012 changes
(18:11), so running it would not exercise this code. A full Tauri release rebuild plus app
launch was out of scope for this cycle. An earlier draft of this artifact quoted a self-test
trace with specific timings that cannot be traced to an executed command; that block has been
removed rather than left in place.

---

## 5. Windows Logoff/Shutdown Path (C)

### 5.1 Implementation (source-verified)

`session_end.rs` imports `RegisterClassExW`, `CreateWindowExW`, `HWND_MESSAGE`,
`WM_QUERYENDSESSION`, `WM_ENDSESSION` and registers a message-only window:

| Message | Handler behaviour | Line |
|---|---|---|
| `WM_QUERYENDSESSION` | returns `TRUE`, logs "allowing shutdown" | `session_end.rs:168-171` |
| `WM_ENDSESSION` (wParam ≠ 0) | spawns the same graceful shutdown | `session_end.rs:175-181` |
| `WM_ENDSESSION` (wParam = 0) | session end cancelled, logs, no shutdown | `session_end.rs:195` |

### 5.2 Bounded execution

```
session_end.rs:219  const HARD_BOUND_MS: u128 = 15_000;
session_end.rs:235  let shutdown_result = tokio::time::timeout(Duration::from_millis(HARD_BOUND_MS as u64), …);
session_end.rs:248  "Session-end shutdown timed out after {} ms; forcing exit"
```

### 5.3 Idempotency across all three entry points

Tray quit, `ExitRequested`, and `WM_ENDSESSION` share one `Arc<ExitGuard>` created in `run()`.
States: `Idle` → `ShuttingDown` → `Complete`; results: `Started`, `AlreadyInProgress`,
`AlreadyComplete`. Exactly one path performs cleanup; the others wait or exit.

### 5.4 Reproduction status

| Scenario | Status |
|---|---|
| Compiles with the session-end handler | PASS (`cargo check` exit 0) |
| State machine correctness | PASS (5/5 unit tests) |
| Live Windows logoff / shutdown | **NOT REPRODUCED** — would terminate the verification session |
| Interactive tray right-click → Quit | **NOT REPRODUCED** — requires GUI automation |
| Self-test exit (`INNOWIT_SELFTEST_EXIT=1`) | **NOT REPRODUCED** — see §4.3 |

---

## 6. Unavailable / Untested Scenarios (D)

| Scenario | Status | Reason |
|---|---|---|
| Real Windows user sign-out | Not exercised | Terminates the verification session |
| Real Windows shutdown | Not exercised | Terminates the verification session |
| Shutdown during in-progress startup | Covered by unit test only | `exit_request_during_in_progress_shutdown_does_not_start_second` |
| Rapid repeated tray quits | Covered by unit test only | `duplicate_exit_requests_run_cleanup_exactly_once` |

---

## 7. Verdict

**VERDICT: PARTIAL**

### Passing gates

| Gate | Evidence |
|---|---|
| `cargo check` | exit 0 |
| `cargo test --lib` | 5 passed, 0 failed |
| Once-only shutdown (no double cleanup) | unit test |
| Idempotent across tray / ExitRequested / session-end | shared `ExitGuard` + unit tests |
| Session-end handler registered and compiling | `session_end.rs`, `Win32_Graphics_Gdi` in `Cargo.toml:39` |
| 15 s hard bound on session-end | `HARD_BOUND_MS = 15_000` + `tokio::time::timeout` |
| No orphan processes on parent exit | prior evidence (A) |
| Backend stops before PostgreSQL | prior evidence (A) |
| Data preserved on stop | prior evidence (A) |

### Blocking gate

**No end-to-end execution of a real Quit, logoff, or shutdown was captured.** Everything
except the OS-level trigger is proven by compilation and unit tests. The trigger itself is
implemented but unexercised in this environment.

---

## 8. File Change Summary

| File | Change |
|---|---|
| `src-tauri/src/exit_guard.rs` | **NEW** — pure state machine + 5 tests |
| `src-tauri/src/session_end.rs` | **NEW** — message-only window, `WM_QUERYENDSESSION`/`WM_ENDSESSION` |
| `src-tauri/src/lib.rs` | Wire guard into `ExitRequested`, tray quit, self-test, session-end registration |
| `src-tauri/Cargo.toml` | Add `Win32_Graphics_Gdi` |
| `lifecycle.rs`, `sidecar.rs`, `process_guard.rs` | Unchanged (already correct) |

---

## 9. Rebuilt Installers — Fresh Build from Current Worktree (2026-12-13)

### 9.1 Build Provenance

| Property | Value |
|---|---|
| Branch | `work/innowit-one-build` |
| Commit | `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` |
| Build Host | `C:\Users\thee-keem\Projects\Innowit-one-workspace` |
| Build Date | 2026-12-13 |
| Tauri Version | 2.12.5 (CLI) |
| Rust Toolchain | `cargo --version` (release profile, optimized) |
| Node.js | v26.13.0 (bundled into sidecar) |

### 9.2 Installer Artifacts

| Installer | SHA256 | Size | Build Timestamp |
|---|---|---|---|
| `Innowit One_1.0.0_x64_en-US.msi` | `CB60394B7502AB56B0F9382B5058B8F2749DFC444E41C2CA1B18750236D39B26` | 170,266,527 B (162.40 MiB) | 2026-12-13 20:59:39 |
| `Innowit One_1.0.0_x64-setup.exe` (NSIS) | `91A535088C16132B5C07EE7C27D8A5C84AB64CF82344AB35575D99538A8F02DD` | 105,966,806 B (101.06 MiB) | 2026-12-13 21:06:27 |

**Note:** The MSI was built during the first successful `tauri:build` run and already contains the DEF-012 lifecycle changes. The NSIS was rebuilt in a subsequent run; its hash changed, confirming a fresh bundle. Both installers package the same `innowit-one.exe` binary (23,791,616 B, built 2026-12-13 20:40) which includes the `exit_guard.rs`, `session_end.rs`, and updated `lib.rs` changes.

### 9.3 Acceptance Package

A transfer-ready acceptance package was prepared at:

```
C:\Users\thee-keem\Projects\Innowit-one-workspace\def012-acceptance-package\
├── ACCEPTANCE_MANIFEST.json      # Complete manifest with hashes and metadata
├── README.md                     # Physical-machine instructions
├── installers/
│   ├── Innowit One_1.0.0_x64_en-US.msi
│   └── Innowit One_1.0.0_x64-setup.exe
├── scripts/
│   ├── simple-verify.ps1         # Simple verification (run on physical machine)
│   └── verify-installation.ps1   # Detailed evidence collection
└── evidence/                     # Output directory for logs
```

### 9.4 Physical-Machine Acceptance Gates (User-Executed)

The following gates **must** be executed on the separate physical Windows machine and reported back. OpenCode cannot claim these without actual evidence.

| Gate | Script Check | Expected Result |
|---|---|---|
| **Binary Identity** | `simple-verify.ps1` computes SHA256 of installed `innowit-one.exe` | Matches `CB60394B7502AB56B0F9382B5058B8F2749DFC444E41C2CA1B18750236D39B26` (MSI) or NSIS equivalent |
| **Process Ownership** | Script enumerates child processes of main app | Shows PostgreSQL (`postgres.exe`) and backend (`innowit-backend.exe`) as children |
| **Startup Readiness** | App initializes within 15 seconds | `PASS: Graceful shutdown completed` within timeout |
| **Tray Quit (Graceful)** | Script sends `WM_CLOSE` to main window | Main process exits cleanly; backend → PostgreSQL stop order observed in logs |
| **Orphan Detection** | Post-shutdown process scan | Zero `innowit*` or `postgres*` processes remain |
| **Data Preservation** | Manual check of PostgreSQL data directory | Data files intact, no corruption |

### 9.5 Local Verification (OpenCode-Performed)

| Check | Command | Result |
|---|---|---|
| `cargo check` | `cargo check` in `src-tauri` | Exit 0 (1 warning, pre-existing) |
| `cargo test --lib` | `cargo test --lib` in `src-tauri` | 5 passed, 0 failed (`exit_guard` tests) |
| Binary rebuild | `tauri:build` completes both MSI and NSIS | Both installers produced, hashes recorded |
| Source revision integrity | `git rev-parse HEAD` | `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` |
| Working tree preserved | `git status --short` | 62 entries, all uncommitted, no resets |

### 9.6 Outstanding — Awaiting Physical Evidence

| Item | Status | Blocker |
|---|---|---|
| Installed binary SHA256 match | **PENDING** | Requires physical machine install + `simple-verify.ps1` run |
| Process tree (app → PG → backend) | **PENDING** | Requires physical machine |
| Tray Quit graceful shutdown | **PENDING** | Requires physical machine |
| Orphan-free shutdown | **PENDING** | Requires physical machine |
| Data preservation | **PENDING** | Requires physical machine |
| Windows logoff/shutdown path | **NOT TESTED** | Terminates verification session; out of scope for this environment |
| `INNOWIT_SELFTEST_EXIT=1` self-test | **NOT EXECUTED** | Would require launching the new binary |

---

## 10. Verdict (Updated)

**VERDICT: PARTIAL** — unchanged pending physical-machine gates.

### Passing Gates (Local)

| Gate | Evidence |
|---|---|
| `cargo check` | exit 0 |
| `cargo test --lib` | 5 passed, 0 failed |
| Once-only shutdown (no double cleanup) | unit test |
| Idempotent across tray / ExitRequested / session-end | shared `ExitGuard` + unit tests |
| Session-end handler registered and compiling | `session_end.rs`, `Win32_Graphics_Gdi` in `Cargo.toml:39` |
| 15 s hard bound on session-end | `HARD_BOUND_MS = 15_000` + `tokio::time::timeout` |
| Fresh MSI/NSIS built from current worktree | Both installers produced, hashes recorded |
| Acceptance package prepared | `def012-acceptance-package/` with scripts and manifest |

### Blocking Gates (Physical Machine Required)

| Gate | Why OpenCode Cannot Verify |
|---|---|
| Real Tray Quit → graceful shutdown | No GUI / no interactive session |
| Real Windows logoff / shutdown | Would terminate the verification host |
| Installed binary identity on target | Different filesystem, AV, permissions |
| Process ownership (PG + backend as children) | Bundled PostgreSQL only runs on target |
| Orphan detection on target | Requires clean target environment |
| Data preservation on target | Requires target PostgreSQL data dir |

### Explicitly Deferred (Out of Scope)

- Eight HTTP 400 query-validation defects: **OPEN / DEFERRED / NOT WAIVED** (unchanged)
- DEF-011 Huddles infrastructure: **BLOCKED** (no procurement)
- `IOU-UAT-001` physical second-machine install: **USER-CONFIRMED PASS** (separate track)
- Release authorization: **NOT GRANTED** - no commits, pushes, tags, or deployments

---

## 11. Physical-Machine NSIS Installer Failure Audit & Remediation (2026-12-16 to 2026-12-17)

### 11.1 Incident Description and Screenshot-Derived Facts

When the 2026-12-13 NSIS installer (`Innowit One_1.0.0_x64-setup.exe`, SHA256 `91A535088C16132B5C07EE7C27D8A5C84AB64CF82344AB35575D99538A8F02DD`) was run on the second physical Windows PC, installation aborted mid-extraction:

- Installer UI: NSIS v3.13.
- Progress line: extracting `postgresql\bin\pgbench.exe`.
- Modal error: `Error opening file for writing: C:\Users\Admin\AppData\Local\Innowit One\postgresql\bin\postgres.exe` with `Abort / Retry / Ignore`.
- User-reported symptom: Windows displayed security warnings flagging the application, and the application never completed installation.

### 11.2 Root Cause Classification

**Root cause verdict: PROBABLE (two-factor interaction; physical-PC Defender/Win32 error logs still required to confirm the exact runtime lock source between Defender quarantine vs prior/partial process lock).**

Verified static and build-host findings explaining both symptoms:

1. **Unsigned installers and bundled binaries + minimal publisher metadata (security warning & AV lock risk):**
   - `Get-AuthenticodeSignature` on `def012-acceptance-package\installers\Innowit One_1.0.0_x64-setup.exe`, `Innowit One_1.0.0_x64_en-US.msi`, and `src-tauri\postgresql\bin\postgres.exe` all returned `Status: NotSigned`.
   - `Cert:\CurrentUser\My -CodeSigningCert` and `Cert:\LocalMachine\My -CodeSigningCert` on this build host are both empty (no trusted code-signing certificate is provisioned).
   - `src-tauri\tauri.conf.json` omitted `bundle.publisher`, `bundle.copyright`, `bundle.shortDescription`, and `bundle.longDescription`, causing `src-tauri\target\release\nsis\x64\installer.nsi` lines 35 and 50 to emit `!define MANUFACTURER "innowit"` and `!define COPYRIGHT ""`.
   - On a second physical Windows PC, unsigned downloaded/transferred binaries trigger Windows SmartScreen ("Unknown publisher") and expose freshly extracted unsigned PE executables (`postgres.exe` at line 1984 of `installer.nsi`, immediately following `pgbench.exe` at line 1983) to real-time Defender scanning/locking or quarantine.
   - Local `MpCmdRun.exe -Scan -ScanType 3` on the build host returned exit code `0` ("found no threats") for both `Innowit One_1.0.0_x64-setup.exe` and `src-tauri\postgresql\bin\postgres.exe` (PostgreSQL 16.4, SHA256 `6F28ABDE379E7243037643943DF83DAB08D89E74694697849404500A927C5AD7`).
2. **NSIS extraction preflight only checked `innowit-one.exe`, not `postgres.exe` or backend sidecars:**
   - Inspected `src-tauri\target\release\nsis\x64\installer.nsi`: `INSTALLMODE` is `currentUser` (`$LOCALAPPDATA\Innowit One`), and `Section Install` (line 680) + `Section Uninstall` (line 14752) only invoke `CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"`.
   - `tauri.conf.json` did not configure `bundle.windows.nsis.installerHooks` (and `src-tauri\nsis\postgresql.nsh`, which references `AccessControl::GrantOnFile`, was unreferenced).
   - Consequently, if `postgres.exe`, `pg_ctl.exe`, or `innowit-backend` remained alive from an earlier/partial run, or if a partial extraction left read-only/locked `postgres.exe` in `%LOCALAPPDATA%\Innowit One\postgresql\bin\`, NSIS proceeded straight to extracting 1,806 PostgreSQL files and failed abruptly at `installer.nsi:1984` (`postgres.exe`) without surfacing the underlying Win32 error code.
3. **Verification script gaps discovered during audit (non-blocking for NSIS extraction, blocking for post-install acceptance):**
   - `def012-acceptance-package\scripts\simple-verify.ps1` and `verify-installation.ps1` only looked in `C:\Program Files\Innowit One` (missing per-user NSIS installs in `%LOCALAPPDATA%\Innowit One`), sent `WM_CLOSE` / `CloseMainWindow()` (which hides the window to the system tray per `src-tauri\src\lib.rs:259-263` rather than quitting), and `verify-installation.ps1` compared NSIS against a stale hash (`FBA9B68E...`).

### 11.3 Changes Implemented (Local Source & Acceptance Scripts)

| File | Change & Rationale |
|---|---|
| `src-tauri\nsis\hooks.nsh` | **NEW** - Defines `NSIS_HOOK_PREINSTALL` and `NSIS_HOOK_PREUNINSTALL` to check/stop `innowit-one.exe` first (triggers `ProcessTreeGuard` if alive), then `innowit-backend*.exe`, `pg_ctl.exe`, and `postgres.exe` via Restart Manager; normalizes file attributes on existing `postgres.exe`; and runs a `CreateFileW` write preflight (with 350ms post-shutdown retry) reporting the exact file path and Win32 error code (`5` = access denied / security block, `32` = sharing violation). |
| `src-tauri\tauri.conf.json` | Added `bundle.publisher` (`"Innowit"`), `bundle.copyright`, `bundle.shortDescription`, `bundle.longDescription`, and `bundle.windows.nsis.installerHooks = "nsis/hooks.nsh"`. |
| `def012-acceptance-package\scripts\simple-verify.ps1` | Auto-detects both `%LOCALAPPDATA%\Innowit One` (NSIS) and `C:\Program Files\Innowit One` (MSI), verifies `postgres.exe` + Authenticode signature, checks Tray Quit (or `-SelfTestExit` for `INNOWIT_SELFTEST_EXIT=1`) instead of `WM_CLOSE` hide-to-tray, and scopes orphan scan to app binaries. |
| `def012-acceptance-package\scripts\verify-installation.ps1` | Auto-detects install path, validates installer SHA256 dynamically against `ACCEPTANCE_MANIFEST.json`, captures Defender status/threat/event logs read-only, verifies PostgreSQL binary hashes, tests real Tray Quit / `-SelfTestExit`, and checks actual `AppConfig::postgres_data_dir()` (`%APPDATA%\innowit\Innowit One\data\database`). |
| `def012-acceptance-package\README.md` | Updated with pre-install/post-fail physical-PC diagnostic commands and accurate rebuild status. |

### 11.4 Rebuilt Artifacts, Toolchain Provenance & Local Verification (2026-12-17 / 2026-12-18)

- **Toolchain & build provenance:**
  - Branch: `work/innowit-one-build`, HEAD: `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` (dirty worktree preserved, no commits/pushes).
  - `rustc 1.100.0 (0ef1bc386 2026-11-09)`, `cargo 1.100.0 (3acc79c0c 2026-11-05)`, Node.js `v26.13.0`, NSIS `makensis v3.13`.
  - `cargo test --lib` (`src-tauri`): **PASS** (`5 passed; 0 failed`, 1 pre-existing warning in `secrets.rs:26`).
  - `npm run tauri:build`: **PASS** (`vite build` 16.85s, `cargo build --release` 6m 53s, MSI + NSIS bundled).
  - Generated `src-tauri\target\release\nsis\x64\installer.nsi` verified to include `hooks.nsh` (line 32), `MANUFACTURER "Innowit"` (line 36), `COPYRIGHT "Copyright (c) 2026 Innowit. All rights reserved."` (line 51), and `NSIS_HOOK_PREINSTALL` (lines 677-678).
- **Before vs. After Installer & Payload Hashes (SHA-256):**
  - **2026-12-13 MSI (before):** `CB60394B7502AB56B0F9382B5058B8F2749DFC444E41C2CA1B18750236D39B26` (170,266,527 B, `NotSigned`)
  - **2026-12-13 NSIS (before):** `91A535088C16132B5C07EE7C27D8A5C84AB64CF82344AB35575D99538A8F02DD` (105,966,806 B, `NotSigned`)
  - **2026-12-17 MSI (rebuilt):** `C9437077B0A215371E353D3CAD6261FB90A68CD148A781C6778A2791E6D8ED1B` (`170,254,239` B / `162.37 MiB`, `2026-12-17 23:44:08`, `NotSigned`)
  - **2026-12-17 NSIS (rebuilt):** `7B98CDDEE9F9976D406084CE125D0BE8F85CACBBA70624ACD1AA00D7D738F0ED` (`105,958,278` B / `101.05 MiB`, `2026-12-17 23:52:35`, `NotSigned`)
  - `src-tauri\target\release\innowit-one.exe`: `CB1BDECE9A7B423ED7654D700CFBF4DA969A72C07A9E2DED25D7479A99603F3A` (`23,791,616` B, `NotSigned`); NSIS-installed `innowit-one.exe` (after Tauri NSIS bundle patching): `F873A7F280DD7FD56D1E25654E4E9DA5367A2A3A8093B71CF9AA917E30FBF775` (`23,791,616` B, `Ver=1.0.0`).
  - `src-tauri\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe`: `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5`
  - `src-tauri\postgresql\bin\postgres.exe`: `6F28ABDE379E7243037643943DF83DAB08D89E74694697849404500A927C5AD7`
  - `src-tauri\postgresql\bin\pgbench.exe`: `8B87FBFEECCE1763265653727689A13AD547EDEDFA6EB5D0C37C2DE47BBE95B0`
  - `src-tauri\postgresql\bin\pg_ctl.exe`: `0685AA5B31C255DBC8C034D3B4B123C605FC1E5286465D6D25CBEB10D9FC26B3`
  - `src-tauri\postgresql\bin\initdb.exe`: `E85A7E0F6CAE27F02B407078E5A9676FF1D4A3FB929EDC9431488E01794A83B6`
- **Local verification results:**
  - Defender CLI scan (`MpCmdRun.exe -Scan -ScanType 3`) on rebuilt NSIS installer: `found no threats` (MSI scan timed out in background and was cancelled).
  - Disposable NSIS **Clean Install** (`/S /NS /D=<temp>`): **PASS** (`ExitCode=0`, `Publisher=Innowit`, all 5 PostgreSQL/backend payload hashes match source 1:1).
  - Disposable NSIS **Overwrite / Upgrade Install** with user sentinel file: **PASS** (`ExitCode=0`, all 5 payload hashes match 1:1, sentinel preserved).
  - Disposable NSIS **Interrupted / Partial Install Recovery** (`pgbench.exe` deleted, `postgres.exe` truncated to 0 bytes with `ReadOnly, Hidden, System` attributes): **PASS** (`ExitCode=0`, attributes cleared, all 5 payload hashes restored 1:1).
  - Disposable `msiexec /a` administrative extraction: exited `1603` (not extracted via `/a`).
  - Disposable NSIS **Stale File-Handle Lock Abort** and **Clean Uninstall**: **NOT COMPLETED** (interrupted by host server restarts during execution).

### 11.5 Retest Status and Required Next Steps

- **Physical-machine retest status:** **PENDING** (rebuilt acceptance package is ready at `def012-acceptance-package\`; awaiting physical-PC execution and return of diagnostics + verification log).
- **Remaining limitations:**
  1. No Authenticode code-signing certificate is installed on this build host; rebuilt installers remain `NotSigned` (SmartScreen may still warn on unsigned transfers until signed with a trusted certificate).
  2. Disposable locked-file abort, clean uninstall, and `msiexec /a` payload verification were not completed locally due to host restarts; run `scratch\run-tests45.ps1` if local pre-transfer confirmation of lock-abort/uninstall is desired, and collect physical-PC diagnostics before/during retest.
- **Next required actions:**
  1. On the second physical PC, run Step 1 diagnostics and Step 3 acceptance (`.\scripts\verify-installation.ps1`) in `def012-acceptance-package\README.md`, and return the output + Windows Security Protection History details.
  2. Production `innowit_one` remains untouched; DEF-012 remains **PARTIAL** until physical-PC acceptance evidence is returned.

