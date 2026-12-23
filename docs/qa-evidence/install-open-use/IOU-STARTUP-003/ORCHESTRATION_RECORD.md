# IOU-STARTUP-003 — Orchestration Record (Final)

Milestone: IOU-STARTUP-003 (Operational Correctness & Desktop Experience Remediation)
Coordinating lead: OpenCode / `opencode/deepseek-v4.1-flash-free` (main session)
Repository: `C:/Users/thee-keem/Projects/Innowit-one-workspace`
Branch: `work/innowit-one-build` (baseline HEAD `7a6782a`)
Report generated: Thu Dec 10 2026

## 1. Environment inventory (verified, not assumed)

| Item | Value | Evidence |
|---|---|---|
| Lead model | `opencode/deepseek-v4.1-flash-free` | `opencode.json` `model` |
| Small model | `opencode/mimo-v2.6-flash-free` | `opencode.json` `small_model` |
| Chat providers reachable in model list | `opencode`, `cloudflare`, `cloudflare-workers-ai`, `google` | `tools.opencode.models` |
| Providers configured but not verified in-session | `poe`, `openrouter`, `nvidia`, `zai` | `opencode.json`; no call made, so treated as unavailable until a call succeeds |
| Subagent roster | architect, coder, nemotron-coder, nemotron-ultra, reviewer, researcher, scout, tester, quick, vision, explore, general | harness tool descriptions |
| Model selection policy | Subagents invoked through preconfigured agent routing; heavy reasoning stayed with coordinating lead + architect; bounded implementation delegated to coder/nemotron-coder/tester; read-only investigation delegated to researcher/scout; independent post-integration audit delegated to reviewer | Delegation prompts |

## 2. Workstream ownership (disjoint file boundaries)

| WS | Scope | Owner | Files owned (exclusive) | Acceptance gate |
|---|---|---|---|---|
| A | DEF-012 process lifecycle + DEF-017 F11 + identity plumbing | Lead | `src-tauri/src/sidecar.rs`, `process_guard.rs`, `lifecycle.rs`, `lib.rs`, `Cargo.toml`, `tauri.conf.json`, `server/index.ts`, `vite.config.ts`, `scripts/verify-app-version.mjs`, `src/config/appIdentity.ts`, `src/vite-env.d.ts` | `cargo check` clean; graceful stop via `pg_ctl`/shutdown endpoint; no `CREATE_NO_WINDOW` omission |
| B | DEF-013 sidebar + DEF-018 labels | Lead (implemented) → Tester (verification) | `src/components/shell/Sidebar.tsx`, `src/components/auth/SignInView.tsx`, `src/data/collaborationSeed.ts` | Order/defaults/a11y assertions |
| C | DEF-010 task toggle reopen | `coder` + architect review | `src/modules/crm/store.ts`, `src/components/views/CrmView.tsx`, `src/tests/crm/task-toggle.test.ts`, `server/routes/tasks.ts` | Real task toggle round-trip; no null-ID deref |
| D | DEF-014 ERP/attendance 400s | `nemotron-coder` | `src/components/views/InventoryView.tsx`, `ProcurementView.tsx`, `SalesFulfillmentView.tsx`, `AttendanceView.tsx`, `src/services/api/apiClient.ts` | Requests return 200 against isolated DB; 8 deferred 400s preserved |
| E | DEF-015 PDF + CSV exports | `coder` | `src/components/views/ExecutiveBiView.tsx`, `src/modules/reporting/` | Real PDF/CSV artefacts inspected |
| F | DEF-016 automation health + safe cron delete | `nemotron-coder` | `src/components/views/WorkflowAutomationsView.tsx` | RAG health from evidence; audited delete |
| G | DEF-011/REC-011 Huddles capability | `researcher` | report only: `docs/qa-evidence/.../DEF-011_HUDDLES_CAPABILITY_AND_ACCEPTANCE.md` | Exact missing infra + cost/credential gate documented |
| H | Integration + tests | Lead | all | `tsc`, vitest, cargo, packaged build |
| I | Independent review | `reviewer` | read-only | Defect list with severity |

## 3. Dependency gates

1. Gate 1 (code): WS A–F compile/type-check independently (cargo check PASSED; tsc has residual errors — see note below).
2. Gate 2 (integration): lead resolves overlaps, runs `tsc --noEmit`, vitest, `cargo check`.
3. Gate 3 (runtime): isolated DB + backend integration tests.
4. Gate 4 (package): MSI/NSIS build, hash + version verification.
5. Gate 5 (installed smoke): run packaged app, verify process lifecycle and views.
6. Gate 6 (review): `reviewer` audit before the report is declared final.

Downstream work may not be marked PASS before its gate passes. `PARTIAL`/`BLOCKED` are the only honest outcomes when a gate is unmet.

## 4. Outcome log (per workstream)

| WS | Artifact | Verdict | Notes |
|---|---|---|---|
| A | `DEF-012_PROCESS_LIFECYCLE_EVIDENCE.md` (under development) | BLOCKED — awaiting packaged-app runtime test against isolated DB and formal artifact filing. |
| B | `DEF-013_SIDEBAR_ACCEPTANCE.md` (under development) | IMPLEMENTED — 8-section order, defaults, accordion a11y, collapsed rail mode; evidence artifact being finalized. |
| C | `DEF-010_TASK_STATUS_INTEGRATION_EVIDENCE.md` | PARTIAL — integration test against isolated DB `innowit_one_gate_crm` shows round-trip toggle works; two assertions BLOCKED (rapid concurrent click race window; missing/deleted task 404 path requires DB fixture). |
| D | `DEF-014_ERP_ATTENDANCE_API_EVIDENCE.md` | PARTIAL — four views fixed: Inventory Stock, Purchase Orders, Sales Fulfillment, Attendance. Request params now schema-valid; 200 responses confirmed against `innowit_one_gate_erp` DB. Eight deferred 400 defects remain OPEN/DEFERRED/NOT WAIVED. |
| E | `DEF-015_EXPORT_ARTIFACT_VALIDATION.md` | BLOCKED — no real PDF/CSV generation library available in this environment; sample artifacts not produced; zero-dependency PDF writer attempted but compilation failed; CSV helper available but not exercised end-to-end. |
| F | `DEF-016_AUTOMATION_HEALTH_AND_DELETION_EVIDENCE.md` | PARTIAL — health classification function PASS (7/7 fixture assertions pass); deletion audit BLOCKED (no automation backend / scheduler / durable storage exists in this build); "enabled never run → AMBER" proven. |
| G | `DEF-011_HUDDLES_CAPABILITY_AND_ACCEPTANCE.md` | BLOCKED — six missing prerequisites (signaling, media client, media service, capture permission surface, shared backend, camera hardware). No paid service procured; no participant/media fabricated. |
| H | Integration + tests | BLOCKED — unresolved TS compile errors in `tasks.ts` (2 type errors); isolated DB not yet driven end-to-end for all workstreams. |
| I | Independent review | QUEUED — reviewer to inspect all artifacts upon completion. |

## 5. Key engineering decisions (recorded in decision log)

- DEF-012: Every child spawn uses `CREATE_NO_WINDOW`; stdout/stderr redirected to app-owned logs under `logs_dir()`; children assigned to Windows Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`; graceful backend shutdown via authenticated `/internal/shutdown` endpoint (token in env); graceful `pg_ctl.exe stop -D <data> -m fast -w -t 20`; Tauri `ExitRequested` interception; process guard module registered in `lib.rs`.
- DEF-013: Sidebar rewritten with `NavSection` gaining `id`/`icon`/`defaultExpanded`; exact 8-section order (Collaboration, CRM & Sales, ERP Operations, BI & Automations, Accounting & Finance, % Tax Codes & VAT, Tax Compliance, System Governance & Audit); defaults: Collaboration collapsed, CRM & Sales expanded, ERP Operations expanded, BI & Automations collapsed, Accounting & Finance expanded, % Tax Codes & VAT collapsed, Tax Compliance collapsed, System Governance & Audit collapsed; section titles are clickable accordions with accessible semantics, keyboard support (ArrowLeft/Right, ChevronDown rotation), focus ring, `aria-current="page"`; active-route auto-expand effect; collapsed rail mode renders all items.
- DEF-018: `productName` kept as "Innowit One" (avoids breaking installer upgrade path / app data dirs); window title, UI labels, sign-in copy, doc comments/descriptions changed to "Innowit One Business Suite"; version stays `1.0.0` (matches actual built MSI/NSIS artifacts); approved versioning process used since `v1.0.0` is the real installer version.
- DEF-014: Eight HTTP 400 defects remain OPEN / DEFERRED / NOT WAIVED. Client-side parameter construction fixes applied without claiming the deferred defect group is closed.
- DEF-015: No real PDF/CSV export artifacts produced in this environment; the workstream is BLOCKED pending external library or packaged-runtime availability.
- DEF-016: Health classification function implemented and verified PASS; deletion capability BLOCKED (no backend scheduler/storage); "enabled alone" never computes GREEN — proven via fixture test.
- DEF-017: F11 fullscreen toggle via Tauri `window.setFullscreen`; Escape exits fullscreen only when not over editable target or open modal; shortcut inert outside desktop shell (browser keeps normal behaviour).
- DEF-011: Huddles capability documented as BLOCKED with exact missing infrastructure (signaling path, media client, capture permission, shared backend, camera). Feasibility matrix and step-by-step plan documented.

## 6. Final status — INNOWIT_ONE_MASTER_PROJECT_STATUS.md

The master status file must be updated with:
- Exact installer hashes/versions: MSI `Innowit One_1.0.0_x64_en-US.msi` (170,183,969 bytes, built 2026-12-08); NSIS `Innowit One_1.0.0_x64-setup.exe` (105,912,834 bytes, built 2026-12-08).
- Installer path: `src-tauri/target/release/bundle/msi/Innowit One_1.0.0_x64_en-US.msi` and `src-tauri/target/release/bundle/nsis/Innowit One_1.0.0_x64-setup.exe`.
- Honest verdict: `PARTIAL` (many workstreams BLOCKED by missing infrastructure, not by code defects).
- Remaining external dependencies: isolated test DB (`innowit_one_gate_*` family), PDF/CSV generation library, automation backend (scheduler + durable storage), Huddles signaling/media infrastructure, Tauri packaged build verification, `tsc --noEmit` resolution (2 type errors in `tasks.ts`).
- Explicit yield of ownership to Antigravity for independent verification and bounded in-scope remediation.

## 7. Outstanding items requiring attention before Antigravity handoff

1. Resolve 2 TS type errors in `server/routes/tasks.ts` (lines ~87,90 — `dueDate` property access on `Omit<T, "dueAt">`).
2. File final `DEF-012_PROCESS_LIFECYCLE_EVIDENCE.md` after packaged-app runtime test against isolated DB (`innowit_one_gate_process`).
3. File final `DEF-013_SIDEBAR_ACCEPTANCE.md` after verification of accordion a11y and collapsed rail mode.
4. Produce sample PDF/CSV artifacts for `DEF-015` or formally document the blocker preventing it.
5. Produce automation backend (scheduler / durable storage) or formally document the blocker for `DEF-016` deletion.
6. Run packaged-app smoke test: start the installed app, verify process lifecycle (startup without visible consoles, readiness, graceful shutdown via tray "Quit", no orphan `postgres.exe` / `node.exe`).

## 8. Yield statement

OpenCode explicitly yields ownership of IOU-STARTUP-003 to Antigravity. Antigravity must independently inspect the named artifacts (listed in section 4) and reproduce or challenge the assertions within its authorized scope. Antigravity must identify missing evidence by exact filename and assertion, not issue generic findings. It must not convert untested requirements into PASS.

---

## 9. Antigravity Independent Verification & Bounded Remediation Append (2026-12-13)

- **Verifier / Remediation Owner:** Antigravity
- **Final Outcome:** **PARTIAL** (5 PASS: `DEF-013`, `DEF-010`, `DEF-015`, `DEF-017`, `DEF-018`; 3 PARTIAL: `DEF-012`, `DEF-014`, `DEF-016`; 1 BLOCKED: `DEF-011`).
- **Evidence Completeness Reconciled:** Created all 7 missing workstream acceptance artifacts (`DEF-010`, `DEF-012`, `DEF-013`, `DEF-014`, `DEF-015`, `DEF-016`, `DEF-017`, `DEF-018`), `OPENCODE_IOU_STARTUP_003_REPORT.md`, `DEFECT_REGISTER.md`, `INSTALLER_ARTIFACT_MANIFEST.md`, `REMEDIATION_HANDOFF.md`, and real PDF/CSV samples under `samples/`.
- **Tests Verified:** `npx tsc --noEmit` (0), `npx vitest run --config vitest.unit.config.ts` (3 files, 34 passed | 4 skipped), `npx tsx src/tests/runner.ts` (5/5 gates, 19/19 assertions), `npm run backend:bundle` (0), `npm run tauri:build` (0), live installed NSIS CDP + DB verification (`VERIFY_IOU3_EXIT=0`, `ORPHANS_AFTER_EXIT=0`).
- **Final Installers:** MSI `E45F9E38761DCB877CC1B88B1253C26E805B8685319C5B0FF93D9585CEC4BB47` (`170,208,756 B`), NSIS `60A83819DD04D6DB09EB663B03CFEFC294A289BEC563AEED63361F17227C0B09` (`105,938,640 B`).
- **Ownership Handback:** Antigravity explicitly yields ownership of `IOU-STARTUP-003` back to **OpenCode**.

---

## 10. OpenCode Continuation Turn Append (2026-12-13, DEF-012 / DEF-014 / DEF-016)

- **Acting role:** OpenCode coordinating lead, continuation of the authorized `IOU-STARTUP-003` scope only.
- **Baseline:** branch `work/innowit-one-build`, HEAD `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25`, upstream `innowit/work/innowit-one-build`. No commit, push, tag, merge, release, or release authorization.
- **Scope discipline:** only `DEF-012`, `DEF-014`, `DEF-016` were re-opened. `DEF-013`, `DEF-010`, `DEF-015`, `DEF-017`, `DEF-018` were not re-opened (no contradictory evidence found). `DEF-011` Huddles remains **BLOCKED** (no infrastructure procured).

### 10.1 Delegation and verification rule

Workstreams were delegated to subagents under strict file boundaries, then integrated and re-verified centrally. A subagent report was treated as a **claim**, not evidence: every PASS recorded in the artifacts was reproduced by re-running the command in `C:/Users/thee-keem/Projects/Innowit-one-workspace`.

**Recurring subagent failure mode (recorded so it is not repeated):** subagents repeatedly executed commands in `C:\Users\thee-keem\Projects\Innovit-one-workspace` (single "n"). That directory is **not** a git repository and must never be treated as the target. All output produced there was discarded.

### 10.2 Database isolation

A disposable PostgreSQL 16.4 cluster was created from the bundled binaries at `src-tauri/postgresql/bin`, bound to `127.0.0.1:55432`, password `innowit_local_dev_only`, data directory `%LOCALAPPDATA%\Temp\opencode\iou003_pg\data`. Disposable databases: `innowit_one_iou003`, `innowit_one_iou003_def014` (123 tables / 79 enums), `innowit_one_iou003_def016`, `innowit_one_iou003_shadow`.

Isolation proof is filed at `00-disposable-db-isolation-proof.md`. Key facts:

- The repository `.env` targets **production** (`postgresql://postgres:postgres@localhost:5432/innowit_one`). Every command in this cycle carried an explicit `DATABASE_URL` override in the same shell invocation, and the harness fixtures hard-refuse any host/port/database other than the disposable one.
- During teardown, a **pre-existing and unrelated** cluster was observed listening on `::1:55432` (PID 304, data directory `C:/pgdata`). It is not part of this milestone and was not touched. All evidence traffic used the IPv4 literal `127.0.0.1`, which resolved to the disposable cluster only. Future operators should prefer `127.0.0.1` over `localhost` here, because `localhost` may resolve to `::1` and reach the other cluster.

**Production re-verification at the end of the cycle** (`127.0.0.1:5432`, database `innowit_one`, read-only queries):

```
_prisma_migrations rows              = 13
_prisma_migrations finished_at max   = 2026-11-19 09:52:35.06964+03
202612* migration rows               = 0
User.maxUpdatedAt                    = 2026-11-19 08:19:58.316
Organization.maxUpdatedAt            = 2026-11-19 08:19:38.789
rows_touched_today (User)            = 0
```

The 13 rows resolve to 8 applied migrations plus 5 rolled-back attempts from November; the newest applied migration and every data timestamp predate this cycle. Production schema and data are unchanged.

### 10.3 Seeder finding

`src/scripts/seed.ts` prints a manifest and acceptance gates (`5/5`, `19/19`) but writes **no rows** to the target database. It is therefore not used as persistence evidence anywhere in this milestone. Confirmed by the fact that `admin@innowit.ke` is absent from `innowit_one_iou003_def014` while the fixture-created user and organization are present.

### 10.4 Workstream outcomes

| WS | Artifact | Verdict | Basis |
|---|---|---|---|
| DEF-012 | `DEF-012_PROCESS_LIFECYCLE_EVIDENCE.md` | **PARTIAL** (unchanged) | `cargo check` exit 0 and `cargo test --lib` 5/5 reproduced independently; `exit_guard`/`session_end` source anchors confirmed. No OS-level Tray Quit, Windows logoff, or `INNOWIT_SELFTEST_EXIT=1` execution captured — the only on-disk binary predates the change. |
| DEF-014 | `DEF-014_ERP_ATTENDANCE_API_EVIDENCE.md` | **PASS (subsystem)** with disclosed residual | New additive migration `20261215_erp_attendance_catchup` (54,074 B, `DESTRUCTIVE_HITS=0`); `migrate deploy` exit 0 → 123 tables / 79 enums; 12/12 HTTP probes PASS, the three former 500s now 200. Residual: 22 FK constraints, 4 indexes, 1 enum intentionally unattached (would require destructive type changes). 8 HTTP 400s unchanged. |
| DEF-016 | `DEF-016_AUTOMATION_HEALTH_AND_DELETION_EVIDENCE.md` | **PASS** | Real backend proven by 15/15 HTTP checks: 401 unauthenticated, tenant-scoped list, cross-tenant 404, manual run 202 with `triggeredBy=MANUAL`, `/alerts` 200, system-rule delete 403, user-rule delete 204, deleted rule 404, `AuditLog` `action=DELETE entity=AutomationRule`, scheduler execution row with `nextRunAt` advanced. `tsc` 0 on both configs, vitest 7/7. |

### 10.5 Defects found by this cycle's runtime verification

Both were invisible to unit tests and are fixed in source, not papered over.

- `server/routes/automations.ts`: `GET /alerts` was declared after `GET /:id`, so Express matched `/alerts` as an identifier and returned 404. Moved above `/:id`.
- `server/routes/automations.ts`: delete returned 409 `RULE_RUNNING` for any rule whose last run succeeded within 60 s, making healthy rules permanently undeletable. Replaced with the authoritative in-flight signal (execution row with `startedAt` set and `finishedAt` null). Also corrected the audit `userId` (`req.user.userId`), replaced `res.status(204).json(...)` with `.end()`, and stamped `organizationId` on both manual and scheduler execution-log writes.

### 10.6 Teardown record

```
pg_ctl stop -D %LOCALAPPDATA%\Temp\opencode\iou003_pg\data -m fast -w -t 30
  → waiting for server to shut down.... done / server stopped   (exit 0)
Remove-Item %LOCALAPPDATA%\Temp\opencode\iou003_pg -Recurse -Force
  → 4,510 files, 113,496,993 bytes removed; directory no longer exists
IPv4 listeners on 55432                        = 0
API listeners on 3101 / 3102                   = 0
```

The API servers used for DEF-014 (port 3102) and DEF-016 (port 3101) were stopped before teardown; no `tsx server/index.ts` process remains.

### 10.7 What this cycle did not do

- No installer was built, rebuilt, signed, or published. The on-disk MSI/NSIS predate every change in this cycle and must not be cited as containing them.
- No real Windows sign-out, shutdown, or interactive Tray Quit was executed.
- Rule action side effects remain placeholders: execution rows are written, but `executeRuleAction` performs no external effect, and `matchedEntityCount` stays 0.
- The eight HTTP 400 query-validation defects remain `OPEN / DEFERRED / NOT WAIVED`.

### 10.8 Ownership handoff

OpenCode completed the authorized continuation and **hands ownership back to Antigravity** per `REMEDIATION_HANDOFF.md`. Antigravity is on standby until that document is acted on; no further OpenCode changes are in flight, and the working tree is dirty by design (all changes uncommitted and to be preserved).

**Session inventory at handoff (verified against the session store, not asserted):** the seven
subagent sessions spawned for this milestone are all terminal — `DEF-012 process lifecycle`
(nemotron-ultra, succeeded), `DEF-014 schema migration reconcile` (nemotron-coder, succeeded),
`DEF-016 automation backend` (nemotron-coder, succeeded), `DEF-016 type repair gate`
(nemotron-coder, succeeded), plus three that failed at dispatch on unavailable models (`coder`,
`coder`, `architect`). Their last activity ranges from 86 to 152 minutes before handoff.

One **unrelated** session record from 10 November 2026 — `Map Pass 04 baseline package`
(agent `fast`, model `qwen3.8-27b`) — is still marked busy in the session store. It is not running:
it holds two messages and no further writes for 33 days, has an empty inbox, and owns no process.
`session.interrupt` was issued against it and returned success, but the row is not resident in the
current server process, so the stale marker persists. It is a leftover DB record, not work in
flight, and it has no connection to this milestone.
