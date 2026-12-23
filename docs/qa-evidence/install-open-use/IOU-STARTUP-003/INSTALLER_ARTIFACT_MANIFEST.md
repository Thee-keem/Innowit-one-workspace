# INSTALLER ARTIFACT MANIFEST — IOU-STARTUP-003

**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25`
**Build Date (artifacts on disk):** 2026-12-13
**Build Command:** `npm run backend:bundle` -> `npm run tauri:build`
**Last manifest update:** 2026-12-13 (OpenCode continuation turn)

## Final Built Artifacts (Post-Antigravity Bounded Remediation)

| Format | Path | Size | SHA-256 | Install Test |
|---|---|---|---|---|
| MSI (x64) | `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` | `170,208,756 B` (`162.32 MiB`) | `E45F9E38761DCB877CC1B88B1253C26E805B8685319C5B0FF93D9585CEC4BB47` | Not run elevated (prior `1603` / `Error 1925` non-elevated) |
| NSIS (x64) | `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe` | `105,938,640 B` (`101.03 MiB`) | `60A83819DD04D6DB9EB663B03CFEFC294A289BEC563AEED63361F17227C0B09` | **PASS** (`/S` exit `0`; full live CDP + DB + process test passed) |

*Historical IOU-STARTUP-002 hashes preserved for traceability: MSI `10BCA36AC5A42FDF5994CC45CCEC48E93C5B36B32E2C0553BED1CE32CABAB9B2` (`170,183,969 B`), NSIS `E6C7E71F41ED247A6A120237CC0521EADFAA933B0860AC6933FDF46275081802` (`105,912,834 B`).*

## ⚠ These Artifacts Do Not Contain the DEF-012 / DEF-014 / DEF-016 Continuation Fixes

The two installers above were built **before** the 2026-12-13 continuation turn. The following
changes exist only in the working tree and are **not** inside either installer:

| Change | Files |
|---|---|
| DEF-012 process lifecycle | `src-tauri/src/exit_guard.rs` (new), `src-tauri/src/session_end.rs` (new), `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml` |
| DEF-014 schema catch-up | `prisma/migrations/20261215_erp_attendance_catchup/migration.sql` (new, 54,074 B) |
| DEF-016 automation backend | `prisma/schema.prisma`, `prisma/migrations/20261214_automation_schedule_state/`, `server/index.ts`, `server/routes/automations.ts`, `server/services/automation/*` |
| DEF-016 UI deletion | `src/components/views/WorkflowAutomationsView.tsx`, `src/App.tsx`, `src/types/index.ts` |

**Consequence:** the on-disk MSI/NSIS hashes above must **not** be cited as evidence that
DEF-012, DEF-014, or DEF-016 are fixed in a shipped build. A rebuild
(`npm run backend:bundle` -> `npm run tauri:build`) plus a repeat of the NSIS install test is
required before any release claim, and the new hashes must replace these.

No installer was built, rebuilt, signed, or published in this cycle.

## Build Prerequisites Already Satisfied

- Bundled PostgreSQL 16.4 payload present under `src-tauri/postgresql/` (bin/lib/share).
- Bundled backend payload present under `src-tauri/sidecars/`.
- App **not** installed on this machine; no registry or Program Files state was modified.
