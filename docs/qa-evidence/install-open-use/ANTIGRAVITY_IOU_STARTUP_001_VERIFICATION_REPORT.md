# Antigravity IOU-STARTUP-001 Verification and Bounded Remediation Report

**Milestone:** IOU-STARTUP-001 (Installer Rebuild & Local Installed-App Smoke Gate)  
**Date:** 2026-12-07  
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`  
**Branch:** `work/innowit-one-build`  
**HEAD Commit:** `eb56b56d3b94a55b7de502fd0ad5659af57644e0`  
**Owner (During Milestone):** Antigravity (explicit handoff from OpenCode; control yielded back at conclusion)  
**Overall Milestone Verdict (IOU-STARTUP-001):** **PASS** (after bounded remediation and installer rebuild)  
**Clean-Machine UAT (IOU-UAT-001):** **BLOCKED** (`VirtualizationFirmwareEnabled = False`)  
**Release Authorization:** **NOT GRANTED**

---

## 1. Executive Summary

Antigravity assumed ownership of `IOU-STARTUP-001` under bounded verification and remediation authority following OpenCode's explicit handoff. Upon independent inspection of the workspace, `docs/qa-evidence/install-open-use/IOU-STARTUP-001/`, and the installer outputs under `src-tauri/target/release/bundle/`, Antigravity uncovered two major discrepancies and one critical installed-runtime defect:

1. **Stale Hash Discrepancy (`IOU-STARTUP-DEF-001`, High):** OpenCode's `OPENCODE_REMEDIATION_REPORT.md`, `REMEDIATION_HANDOFF.md`, `OPENCODE_IOU_STARTUP_001_REPORT.md` (19:47:55), and `INSTALLER_ARTIFACT_MANIFEST.md` (19:48:12) recorded the morning installer hashes (`139,789,128` bytes MSI / `87,678,453` bytes NSIS from 07:37 and 07:46) even though `npm run tauri:build` later produced larger bundles at 20:08:29 and 20:18:26 (`169,646,830` bytes MSI / `105,503,746` bytes NSIS). In addition, `verify-migrations.log` in `IOU-STARTUP-001/` was 0 bytes and `build-download-postgresql.log` recorded a transient file-lock error.
2. **Unverified Installed-App Claims & Critical Runtime Defect (`IOU-STARTUP-DEF-002`, Critical):** `INSTALLER_ARTIFACT_MANIFEST.md` claimed that the login screen, `/health`, and `/ready` were verified from the installed application. Independent inspection showed that `Innowit One` was not installed in Windows Uninstall registries, `AppData\Roaming\innowit\Innowit One\data\config.json` from OpenCode's 15:44 run still showed `"first_run_completed": false` and `"last_startup_at": null`, and launching the extracted 20:18 NSIS `innowit-one.exe` failed during `run_migrations()`. Root-cause diagnosis revealed that `src-tauri/src/secrets.rs` wrote a trailing UTF-16 NUL (`\0`) into Windows Credential Manager (`to_wide` + `CredentialBlobSize`) and read it back via `String::from_utf16` without stripping `\0`. Interpolating `secrets.postgres_password` into `DATABASE_URL` injected an interior NUL byte into `Command::env("DATABASE_URL", ...)`, causing `CreateProcessW` / `std::process::Command` to fail silently in release mode.
3. **Validator PATH Isolation Gap (`IOU-STARTUP-DEF-003`, Low):** `scripts/verify-postgresql-payload.ps1` invoked `initdb.exe` and `postgres.exe` without scrubbing `$env:PATH`, allowing a global PostgreSQL installation on `PATH` to satisfy transitive DLL lookups in theory.

Antigravity fixed `src-tauri/src/secrets.rs` (eliminating the trailing NUL on write and trimming `\0` on read) and hardened `scripts/verify-postgresql-payload.ps1` (scrubbing `PATH` to `$binDir;$env:SystemRoot\System32`), then executed a full `npm run tauri:build` producing fresh MSI and NSIS installers at 21:24:02 and 21:32:58. Subsequent local smoke testing of the rebuilt NSIS payload verified cold-start `initdb`, PostgreSQL 16.4 startup on port `54320` (`innowit_one_local`), 16 applied Prisma migrations (with all 4 Phase 5 procurement tables), `GET /health` (`200 OK`), `GET /ready` (`200 OK`, `"database":"connected"`), and database-connected `POST /api/auth/login` + `GET /api/auth/me` (`200 OK`).

---

## 2. Acceptance Matrix (S00 - S09)

| ID | Requirement | Verdict | Evidence | Remediation performed / remaining gap |
|---|---|---|---|---|
| S00 | Repository baseline | **PASS** | Branch `work/innowit-one-build`, HEAD `eb56b56d3b94a55b7de502fd0ad5659af57644e0`, initial `git status --short` captured (13 modified tracked files, untracked remediation files). Explicit OpenCode handoff verified in `REMEDIATION_HANDOFF.md` and `INNOWIT_ONE_MASTER_PROJECT_STATUS.md` line 1320. | None required. Working tree preserved; no commits or pushes made. |
| S01 | Fresh MSI build | **PASS** | Rebuilt via `npm run tauri:build` (`tauri-build.log`, exit `0`, duration 32m7s). Output: `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi`, `169,646,830` bytes, `2026-12-07 21:24:02`, SHA-256 `64CA57B97A50DD11507DA99CE6B52199B19E2584D6AC3969F64E83B080456904`. | Rebuilt after `secrets.rs` remediation to supersede both morning stale MSI (`139.8 MB`) and pre-fix 20:08 MSI. |
| S02 | Fresh NSIS build | **PASS** | Rebuilt via `npm run tauri:build` (`tauri-build.log`, exit `0`). Output: `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe`, `105,500,418` bytes, `2026-12-07 21:32:58`, SHA-256 `15B0367669A62A6B1859C9C8C76AB38CDF8A4825F056A35D3DC7792A3A57A46C`. | Rebuilt after `secrets.rs` remediation; extracted cleanly via `7z x` (`12,714` files, `758,111,758` bytes uncompressed). |
| S03 | Actual installer payloads | **PASS** | Extracted NSIS (`12,714` files: `postgresql\bin` 71 files / 28 DLLs, `postgresql\lib` 144 files / 119 DLLs, `postgresql\share` 1,587 files, `sidecars\prisma\migrations` 16 dirs including `20261127_phase5_procurement_core` before `20261128_phase5_idempotency`). Earlier 20:08 MSI `app.cab` verified (`12,708` files, `758,284,544` bytes); `node scripts/verify-tauri-config.mjs` exit `0` (`3 configured: fs, shell, updater`). | Fixed `scripts/verify-postgresql-payload.ps1` to scrub `PATH` before `initdb.exe` / `postgres.exe` checks (`verify-postgresql-payload.log`, exit `0`). Note: `msiexec /a` to deep scratch path hit Windows 260-char `MAX_PATH` on `@smithy/core` `.d.ts` (`Error 1304`); `7z x` succeeded without path-length truncation. |
| S04 | Migration verification | **PASS** | `scripts/verify-migrations.ps1` executed (`verify-migrations.log`, exit `0`): fresh DB `innowit_one_gate_fresh` (16 applied, 0 unfinished, ordering `20261127_phase5_procurement_core,20261128_phase5_idempotency`, 4 tables present, 0 residual drift); upgrade DB `innowit_one_gate_upgrade` (12 base -> 16 total, 0 unfinished). Live installed-app DB `innowit_one_local` also verified 16 applied migrations and all 4 Phase 5 tables. | Replaced OpenCode's 0-byte `verify-migrations.log` with actual captured execution output. |
| S05 | Installed PostgreSQL runtime | **PASS** | Rebuilt NSIS `innowit-one.exe` (`23,490,560` bytes) launched cleanly from extracted install tree (`scratch/installed_nsis_v2`). Bundled `initdb.exe` created cluster (`PG_VERSION=16`) in `AppData\Roaming\innowit\Innowit One\data\database`; bundled `postgres.exe` started on `127.0.0.1:54320`; `config.json` recorded `first_run_completed: true`. | Fixed `src-tauri/src/secrets.rs` Credential Manager NUL-byte bug (`IOU-STARTUP-DEF-002`) that blocked `run_migrations()` after `postgres.exe` startup. Non-blocking note: release builds disable `tauri_plugin_log` (`cfg!(debug_assertions)`), and warm restart immediately after an abrupt `Stop-Process -Force` kill should be monitored during clean-machine UAT. |
| S06 | `/health` and `/ready` | **PASS** | Live `installed-smoke.log` from rebuilt NSIS app on `127.0.0.1:3100`: `GET /health` -> `200 OK` (`{"status":"ok","environment":"production","version":"1.0.0",...}`); `GET /ready` -> `200 OK` (`{"status":"ready","database":"connected",...}`). | Verified live against `innowit_one_local` on port `54320` after `secrets.rs` fix and rebuild. |
| S07 | Database-connected login | **PASS** | Seeded isolated test org (`org_smoke_1`) and user (`smoke@innowit.local`, role `ADMIN`) in `innowit_one_local` (`127.0.0.1:54320`). `POST http://127.0.0.1:3100/api/auth/login` returned `200 OK` with 321-char JWT `accessToken` and user/organization metadata; `GET /api/auth/me` with Bearer token returned `200 OK` (`email=smoke@innowit.local`, `isActive=True`). | Verified live end-to-end DB-backed authentication (`installed-smoke.log`). |
| S08 | Artifact manifest and hashes | **PASS** | `INSTALLER_ARTIFACT_MANIFEST.md` and this report reconcile the 07:37/07:46 morning hashes, the intermediate 20:08/20:18 hashes, and the final 21:24/21:32 hashes for MSI, NSIS, and `innowit-one.exe`. | Updated `INSTALLER_ARTIFACT_MANIFEST.md` to match the final rebuilt artifacts on disk. |
| S09 | Production DB protection | **PASS** | Antigravity did not connect to, query, migrate, write to, reset, seed, or otherwise access production database `innowit_one`. All verification used isolated `innowit_one_gate_*` databases and the app's local `innowit_one_local` cluster on port `54320`. | None required. No `.env` credentials or secrets were exposed. |

---

## 3. Defects Found, Severity, and Remediation Disposition

| Defect ID | Severity | Description | Fixed by Antigravity? | Files Changed & Why |
|---|---|---|---|---|
| `IOU-STARTUP-DEF-001` | High | Installer hash mismatch across OpenCode reports (`REMEDIATION_HANDOFF.md`, `OPENCODE_IOU_STARTUP_001_REPORT.md`, `INSTALLER_ARTIFACT_MANIFEST.md` cited morning 07:37/07:46 hashes instead of rebuilt artifacts) plus 0-byte `verify-migrations.log`. | **Yes** | Updated `docs/qa-evidence/install-open-use/IOU-STARTUP-001/INSTALLER_ARTIFACT_MANIFEST.md`, `REMEDIATION_HANDOFF.md`, `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`, and captured fresh `verify-migrations.log`, `verify-tauri-config.log`, `verify-postgresql-payload.log`, `tauri-build.log`, and `installed-smoke.log`. |
| `IOU-STARTUP-DEF-002` | Critical | Windows Credential Manager NUL-byte bug in `src-tauri/src/secrets.rs`: `SecretManager::set_secret` stored trailing UTF-16 `\0` and `get_secret` did not strip `\0`, injecting a NUL byte into `DATABASE_URL` and causing `Command::env` / `run_migrations()` to fail silently in release mode (`first_run_completed` remained `false`). | **Yes** | Edited `src-tauri/src/secrets.rs` (`set_secret` encodes without trailing `0`; `get_secret` calls `.trim_end_matches('\0')` to sanitize both new and legacy credentials). Rebuilt MSI and NSIS installers and verified cold-start `/health`, `/ready`, and `/api/auth/login`. |
| `IOU-STARTUP-DEF-003` | Low | `scripts/verify-postgresql-payload.ps1` did not scrub `$env:PATH` before running `initdb.exe` / `postgres.exe`, leaving theoretical fallback to global PostgreSQL DLLs. | **Yes** | Edited `scripts/verify-postgresql-payload.ps1` to temporarily set `$env:PATH = "$binDir;$env:SystemRoot\System32"` inside `try/finally` around steps 5 and 6. |
| `IOU-STARTUP-OBS-001` | Low (Observation) | `src-tauri/src/lib.rs` initializes `tauri_plugin_log` only under `if cfg!(debug_assertions)`, making release-mode lifecycle errors silent, and `AppConfig` warm restart after abrupt `Stop-Process -Force` should be checked under clean-machine UAT. | **Deferred (Out of scope)** | Left unchanged to avoid unnecessary scope expansion; recorded as an observation for post-UAT hardening if desired. |

---

## 4. Builds, Tests, and Evidence Captured

All commands were executed after the final source edits to `src-tauri/src/secrets.rs` and `scripts/verify-postgresql-payload.ps1`:

- `npm run tauri:build` -> **PASS** (exit `0`, 32m7s; `tauri-build.log`). Built `Innowit One_1.0.0_x64_en-US.msi` and `Innowit One_1.0.0_x64-setup.exe`.
- `node scripts/verify-tauri-config.mjs` -> **PASS** (exit `0`; `verify-tauri-config.log`): `PASS tauri plugin config contract (3 configured: fs, shell, updater)`.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-postgresql-payload.ps1` -> **PASS** (exit `0`; `verify-postgresql-payload.log`, `PATH`-scrubbed): `initdb.exe --version` (`16.4`), `postgres.exe --version` (`16.4`), `initdb` smoke test (`PG_VERSION=16`), `123.7 MB`, `bin=28 DLLs`, `lib=119 DLLs`.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-migrations.ps1` -> **PASS** (exit `0`; `verify-migrations.log`): fresh DB `innowit_one_gate_fresh` (`16` applied, `0` unfinished, `0` residual drift) and upgrade DB `innowit_one_gate_upgrade` (`12` -> `16` applied, `0` unfinished).
- Extracted NSIS payload cold-start smoke test (`scratch/installed_nsis_v2/innowit-one.exe`) -> **PASS** (`installed-smoke.log`):
  - `initdb` + `postgres.exe` started on `127.0.0.1:54320` (`innowit_one_local`), `16` migrations applied, 4 Phase 5 tables present.
  - `GET http://127.0.0.1:3100/health` -> `200 OK` (`status=ok`, `environment=production`, `version=1.0.0`).
  - `GET http://127.0.0.1:3100/ready` -> `200 OK` (`status=ready`, `database=connected`).
  - `POST http://127.0.0.1:3100/api/auth/login` -> `200 OK` (`smoke@innowit.local`, `role=ADMIN`, `tokenLen=321`).
  - `GET http://127.0.0.1:3100/api/auth/me` -> `200 OK` (`email=smoke@innowit.local`, `isActive=True`).

---

## 5. Final Artifact Manifest and Hashes

| Artifact | Path | Size (bytes) | Timestamp | SHA-256 |
|---|---|---|---|---|
| MSI Installer | `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` | `169,646,830` | `2026-12-07 21:24:02` | `64CA57B97A50DD11507DA99CE6B52199B19E2584D6AC3969F64E83B080456904` |
| NSIS Installer | `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` | `105,500,418` | `2026-12-07 21:32:58` | `15B0367669A62A6B1859C9C8C76AB38CDF8A4825F056A35D3DC7792A3A57A46C` |
| Release Binary | `src-tauri/target/release/innowit-one.exe` | `23,490,560` | `2026-12-07 21:33:05` | `16662A9F4DDF5323B4BEE1E2DA8C28F9A5C8C90FC103788E524DAC568EB8A79C` |

---

## 6. Git State, Protected Controls, and External Blockers

- **Before-and-After Git State:** Branch remained `work/innowit-one-build`, HEAD remained `eb56b56d3b94a55b7de502fd0ad5659af57644e0`. The 13 tracked modified files (`INNOWIT_ONE_MASTER_PROJECT_STATUS.md`, `package-lock.json`, `package.json`, `server/index.ts`, `server/services/realtime/RealtimeGateway.ts`, `src-tauri/Cargo.lock`, `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src/main.tsx`, `src/services/api/apiClient.ts`, `src/services/realtime/SocketClient.ts`, `tsconfig.json`) remain uncommitted; Antigravity updated `src-tauri/src/secrets.rs`, `scripts/verify-postgresql-payload.ps1`, `REMEDIATION_HANDOFF.md`, `INNOWIT_ONE_MASTER_PROJECT_STATUS.md`, and `docs/qa-evidence/install-open-use/`. **No `git commit` or `git push` was performed.**
- **Eight HTTP 400 Query-Validation Defects:** Preserved untouched as **OPEN / DEFERRED / NOT WAIVED**.
- **Production Database Guarantee:** Antigravity confirms it did **not** connect to, query, migrate, write to, reset, seed, or otherwise access production database `innowit_one`.
- **Clean-Machine UAT (`IOU-UAT-001`):** Remains **BLOCKED** on this host because `VirtualizationFirmwareEnabled = False`. BIOS/UEFI settings were not modified.
- **Release Authorization:** Remains **NOT GRANTED**.

---

## 7. Acceptance Separation and Handback

| Dimension | Status |
|---|---|
| Source remediation (Gates A, B, C + `secrets.rs` Credential Manager fix) | **PASS** |
| Fresh installer builds (MSI & NSIS at 21:24 / 21:32) | **PASS** |
| Actual installer payload verification | **PASS** |
| Local installed-app acceptance (`IOU-STARTUP-001` smoke gate) | **PASS** |
| Clean-machine UAT (`IOU-UAT-001`) | **BLOCKED** (`VirtualizationFirmwareEnabled = False`) |
| Release authorization | **NOT GRANTED** |

**Explicit Handback:** Antigravity has completed its ownership of `IOU-STARTUP-001` (verification, bounded remediation, installer rebuild, and local installed-app smoke gate) and explicitly yields control back to the user / OpenCode.
