# DEFECT REGISTER — IOU-STARTUP-003

**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` (unchanged; nothing committed, pushed, or released)
**Verifier / Remediation Owner:** OpenCode (continuation turn, DEF-012 / DEF-014 / DEF-016)
**Prior verification owner:** Antigravity (2026-12-13)
**Last updated:** 2026-12-13

| Defect / Workstream | Title | Verdict | Evidence Artifact | Remaining Gate |
|---|---|---|---|---|
| DEF-012 | Background process lifecycle | **PARTIAL** (re-verified) | `DEF-012_PROCESS_LIFECYCLE_EVIDENCE.md` | `cargo check` 0 and `cargo test --lib` 5/5 reproduced; no end-to-end OS-level Quit/logoff/self-test run captured |
| DEF-013 | Sidebar order, defaults & a11y | **PASS** | `DEF-013_SIDEBAR_ACCEPTANCE.md` | None |
| DEF-010 | Reopen Tasks & isolated-DB integration | **PASS** | `DEF-010_TASK_STATUS_INTEGRATION_EVIDENCE.md` | Live CRM UI sync gated by preserved deferred `customers?limit=500 -> 400` |
| DEF-014 | ERP & Attendance API connectivity | **PASS** (subsystem) with disclosed residual | `DEF-014_ERP_ATTENDANCE_API_EVIDENCE.md` | Three former 500s now 200 on a freshly migrated DB (123 tables / 79 enums). Residual: 22 FK constraints, 4 indexes, 1 enum intentionally unattached (would need destructive type changes). 8 HTTP 400s still deferred |
| DEF-015 | Executive BI PDF & CSV exports | **PASS** | `DEF-015_EXPORT_ARTIFACT_VALIDATION.md` | None |
| DEF-016 | Workflow automations health & deletion | **PASS** | `DEF-016_AUTOMATION_HEALTH_AND_DELETION_EVIDENCE.md` | Real `/api/automations` backend, per-org system rules, scheduler execution logging, `/alerts` reachability, and audited deletion all proven (15/15 checks). Rule **action side effects** remain placeholders |
| DEF-017 | Fullscreen (F11 / Escape) | **PASS** | `DEF-017_FULLSCREEN_INSTALLED_APP_EVIDENCE.md` | None |
| DEF-011 / REC-011 | Huddles real-time media | **BLOCKED** | `DEF-011_HUDDLES_CAPABILITY_AND_ACCEPTANCE.md` | Missing signaling client wiring, SFU/TURN infra, camera/media permissions. No procurement authorized |
| DEF-018 | Branding & version (`1.0.0`) | **PASS** | `DEF-018_PRODUCT_IDENTITY_VERSION_EVIDENCE.md` | None |

## Defects Found and Fixed During This Cycle

These were not previously registered; they were discovered by runtime verification and are now closed in source.

| ID | Defect | Location | Status |
|---|---|---|---|
| DEF-016-A | `GET /api/automations/alerts` declared after `GET /:id`, so Express matched `/alerts` as an id and returned 404 | `server/routes/automations.ts` | **FIXED** (`/alerts` moved above `/:id`; now 200) |
| DEF-016-B | Delete treated any rule run in the last 60 s with `SUCCESS` as "running", returning 409 — healthy rules were permanently undeletable | `server/routes/automations.ts` | **FIXED** (in-flight signal = execution row with `startedAt` set and `finishedAt` null; user rules now delete 204) |
| DEF-016-C | Deletion audit wrote `userId: req.user.id` (undefined; JWT payload uses `userId`) | `server/routes/automations.ts` | **FIXED** |
| DEF-016-D | Success path called `res.status(204).json(...)` (invalid; body stripped) | `server/routes/automations.ts` | **FIXED** (`res.status(204).end()`) |
| DEF-016-E | Execution-log writes omitted `organizationId`, orphaning history from its tenant | `server/routes/automations.ts`, `server/services/automation/scheduler.ts` | **FIXED** (`organizationId` stamped on manual and scheduler runs) |
| DEF-016-F | UI carried a disabled Delete button whose tooltip claimed no backend existed | `src/components/views/WorkflowAutomationsView.tsx` | **FIXED** (enabled for user rules, blocked for `systemKey` rules, accurate tooltip) |
| DEF-014-A | 16 enum types and 24 tables declared in `schema.prisma` were never created by any baseline migration, causing 500s | `prisma/migrations/20261215_erp_attendance_catchup/` | **FIXED** (54,074 B additive migration; 0 destructive statements) |

## Preserved Constraints

- Eight HTTP 400 query-validation defects remain **OPEN / DEFERRED / NOT WAIVED** (including `customers?limit=500`, `employees?limit>100`, empty `status`).
- Production database `innowit_one` (`127.0.0.1:5432`) was never accessed; all work ran on a disposable cluster at `127.0.0.1:55432`.
- `IOU-UAT-001` (virtualized clean-machine VM) remains **BLOCKED**.
- Physical second-machine installation/startup remains **USER-CONFIRMED PASS**.
- No commit, push, tag, merge, or release. Release authorization remains **NOT GRANTED**.
- Built installer hashes below were produced **before** this cycle's source changes and therefore do not contain them; a rebuild is required before any release claim.
