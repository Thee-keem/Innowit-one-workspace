# REMEDIATION HANDOFF — IOU-STARTUP-003

**From:** OpenCode (continuation turn: DEF-012 / DEF-014 / DEF-016)
**To:** Antigravity (next verification owner)
**Date:** `2026-12-13`
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` (unchanged; nothing committed, pushed, or released)

---

## 1. Ownership Yield

OpenCode completed the authorized IOU-STARTUP-003 continuation — closing DEF-012, DEF-014,
and DEF-016 to the extent this environment permits — and **explicitly hands ownership back to
Antigravity**. No commit, push, tag, merge, release, or release authorization was performed.

The working tree is dirty by design: all changes below are uncommitted and must be preserved.

---

## 2. Verdict Movement

| Defect | Before this cycle | After this cycle | Basis |
|---|---|---|---|
| DEF-012 Process lifecycle | PARTIAL | **PARTIAL** (unchanged) | `cargo check` 0 and `cargo test --lib` 5/5 reproduced independently; no OS-level Quit/logoff/self-test execution captured |
| DEF-014 ERP/Attendance 500s | PARTIAL | **PASS (subsystem)** with disclosed residual | Three former 500s return 200 on a database migrated from the committed set alone (123 tables / 79 enums) |
| DEF-016 Automation backend | PARTIAL (deletion BLOCKED) | **PASS** | Real persistence, per-org system rules, scheduler execution logging, `/alerts` 200, audited deletion 204/403 (15/15 checks) |
| DEF-013, DEF-010, DEF-015, DEF-017, DEF-018 | PASS | **PASS (unchanged)** | Not reopened; no contradictory evidence found |
| DEF-011 Huddles | BLOCKED | **BLOCKED (unchanged)** | No infrastructure procured |

---

## 3. What Changed (uncommitted)

**DEF-012 — process lifecycle**
- `src-tauri/src/exit_guard.rs` (new) — pure `Idle → ShuttingDown → Complete` state machine, 5 unit tests.
- `src-tauri/src/session_end.rs` (new) — message-only window handling `WM_QUERYENDSESSION` / `WM_ENDSESSION`, 15 s hard bound.
- `src-tauri/src/lib.rs` — shared guard wired into tray quit, `ExitRequested`, and session-end; `INNOWIT_SELFTEST_EXIT=1` trigger.
- `src-tauri/Cargo.toml` — `Win32_Graphics_Gdi` feature.

**DEF-014 — schema drift**
- `prisma/migrations/20261215_erp_attendance_catchup/migration.sql` (new, 54,074 B) — 16 `CREATE TYPE`, 24 `CREATE TABLE IF NOT EXISTS`, 17 `ADD COLUMN IF NOT EXISTS`, 80 `CREATE INDEX`, 93 guarded `ADD FOREIGN KEY`, 9 `ADD VALUE IF NOT EXISTS`. Zero destructive statements.

**DEF-016 — automation backend**
- `prisma/schema.prisma` + `prisma/migrations/20261214_automation_schedule_state/` — schedule state, provenance, per-org `systemKey` uniqueness.
- `server/index.ts` — mounts `/api/automations`, seeds system rules per organization, starts/stops the scheduler.
- `server/services/automation/{scheduler,seed,cron,guard}.ts` — real tick loop, per-org seeding, production-refusal guard.
- `server/routes/automations.ts` — `/alerts` moved above `/:id`; delete in-flight check; `req.user.userId` audit fix; `204` without body; `organizationId` on execution rows.
- `src/components/views/WorkflowAutomationsView.tsx`, `src/App.tsx`, `src/types/index.ts` — Delete enabled for user rules, blocked for system rules, `DELETE` audit entry.

**Verification scripts (new, reusable)**
- `scripts/iou003-def014-fixture.ts`, `scripts/iou003-def014-token.ts`, `scripts/iou003-def014-http-evidence.ts`
- `scripts/iou003-def016-fixture.ts`, `scripts/iou003-def016-refresh.ts`, `scripts/iou003-def016-http-evidence.ts`
- `scripts/iou003-db-target-probe.ts`

---

## 4. Remaining Actions for Antigravity / User

1. **DEF-012:** perform the interactive Tray Quit check and one real Windows logoff/shutdown
   observation on a machine where terminating the session is acceptable. Alternatively build
   and run the app with `INNOWIT_SELFTEST_EXIT=1` from a post-change binary (the on-disk
   `innowit-one.exe` predates the change and will not exercise it).
2. **DEF-014 residual:** decide whether the 22 unattached FK constraints and 4 indexes are
   acceptable at `1.0.0`. Closing them requires destructive `ALTER COLUMN … TYPE` work, which
   this milestone is not authorized to run.
3. **DEF-016 actions:** `executeRuleAction` is still a placeholder; rule execution writes a log
   row but performs no side effect. Any claim of "automations work end to end" depends on this.
4. **Rebuild installers** (`npm run backend:bundle` -> `npm run tauri:build`) before any release
   claim; the on-disk MSI/NSIS predate every change in §3. Re-run the NSIS `/S` install test and
   update `INSTALLER_ARTIFACT_MANIFEST.md` hashes.
5. Run the elevated MSI test (`INS-01`) and `IOU-UAT-001` when a clean target exists.
6. Keep the 8 HTTP 400 query-validation defects `OPEN / DEFERRED / NOT WAIVED` until separately authorized.
7. Do **not** point `DATABASE_URL` at `127.0.0.1:5432/innowit_one` — that is production. Use the
   bundled PostgreSQL binaries under `src-tauri/postgresql/bin` on a disposable port.

---

## 5. Environment Notes That Will Save Time

- The repo `.env` targets production (`postgresql://postgres:postgres@localhost:5432/innowit_one`).
  Every command must set `DATABASE_URL` explicitly in the same shell invocation.
- `prisma/migrations/migration_lock.toml` is absent, so `prisma migrate diff --from-migrations`
  fails. Use `--from-url` against an already-migrated database.
- `src/scripts/seed.ts` prints a manifest and acceptance gates but writes **no rows** to the
  target database. Do not treat its "5/5 gates, 19/19 assertions" output as persistence evidence.
- The disposable cluster used for this cycle was `127.0.0.1:55432`
  (password `innowit_local_dev_only`). It was torn down at the end of the cycle.
- A typo directory `C:\Users\thee-keem\Projects\Innovit-one-workspace` (single "n") exists and is
  **not** a git repository. Subagents repeatedly wrote there. Never trust artifacts found there.
