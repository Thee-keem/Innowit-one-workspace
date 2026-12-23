# IOU-STARTUP-003 — Consolidated Verification & Remediation Report

**Milestone:** `IOU-STARTUP-003 — Operational Correctness & Desktop Experience Remediation`
**Repository:** `C:/Users/thee-keem/Projects/Innowit-one-workspace`
**Branch:** `work/innowit-one-build`
**HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25` (unchanged; nothing committed, pushed, or released)
**Verification owner:** Antigravity (independent verification, 2026-12-13)
**Continuation owner:** OpenCode (DEF-012 / DEF-014 / DEF-016, 2026-12-13)
**Current ownership:** Antigravity, on standby (handed back in `REMEDIATION_HANDOFF.md`)

---

## 1. Executive summary

**Overall verdict: PARTIAL.**

Eight of the nine tracked workstreams now have a named acceptance artifact proving a specific
assertion. Six are PASS, one is PARTIAL for a reason that cannot be closed by an agent on this
machine, one is BLOCKED on infrastructure that was never procured, and the milestone as a whole
stays PARTIAL because the shipped installers predate the fixes and because the eight HTTP 400
query-validation defects remain deliberately deferred.

This milestone ran in two turns. Antigravity verified OpenCode's original handoff, created the
seven missing acceptance artifacts, fixed the fullscreen ACL, the auth-gated ERP sync, and the
automation health surface, corrected two contradictory task-toggle assertions, produced real
PDF/CSV exports, and rebuilt both installers. OpenCode then resumed under an explicitly
authorized continuation limited to process lifecycle (`DEF-012`), ERP/attendance schema drift
(`DEF-014`), and the automation backend (`DEF-016`), closing two of the three.

The most consequential finding of the continuation turn is that `DEF-014` was not an API bug at
all. `prisma/schema.prisma` declared 24 tables and 16 enum types that **no committed migration
had ever created**. Prisma generated `SELECT` statements against objects that did not exist,
PostgreSQL raised `relation/column does not exist`, and the route error handler surfaced that as
`500`. No amount of route-level defensive coding would have fixed it.

---

## 2. Method and evidence standard

Three rules governed this milestone, and they are why several verdicts are lower than a narrative
summary would naturally produce:

1. **A PASS requires an artifact proving an exact assertion.** Prose and "should work" reasoning
   do not count.
2. **Subagent output is a claim, not evidence.** Every result here was reproduced by re-running
   the command in the correct repository. Subagents repeatedly ran commands in
   `C:\Users\thee-keem\Projects\Innovit-one-workspace` (single "n"), which is **not** a git
   repository; everything produced there was discarded.
3. **Untested requirements are never converted into PASS.** An unexercised OS-level trigger is an
   unmet gate and a PARTIAL verdict; missing infrastructure is BLOCKED.

---

## 3. Database isolation

The repository `.env` points at **production**:
`postgresql://postgres:postgres@localhost:5432/innowit_one`. Every command in this milestone
carried an explicit `DATABASE_URL` override in the same shell invocation, and the evidence
fixtures hard-refuse any host, port, or database other than the disposable target.

A disposable PostgreSQL 16.4 cluster was created from the bundled binaries under
`src-tauri/postgresql/bin`, bound to `127.0.0.1:55432`, with databases `innowit_one_iou003`,
`innowit_one_iou003_def014`, `innowit_one_iou003_def016`, and `innowit_one_iou003_shadow`.
The full isolation argument is filed in `00-disposable-db-isolation-proof.md`.

Production was re-read at the end of the cycle and is unchanged:

```
_prisma_migrations rows            = 13   (8 applied + 5 rolled-back attempts, all November)
newest finished migration          = 2026-11-19 09:52:35.06964+03
202612* migration rows             = 0
User.maxUpdatedAt                  = 2026-11-19 08:19:58.316
Organization.maxUpdatedAt          = 2026-11-19 08:19:38.789
rows_touched_today (User)          = 0
```

During teardown an unrelated, pre-existing cluster was found listening on `::1:55432` (PID 304,
data directory `C:/pgdata`). It is not part of this milestone, but it is why evidence traffic uses
`127.0.0.1` rather than `localhost`, which can resolve to `::1` and reach the wrong server.

A second trap was confirmed: `src/scripts/seed.ts` prints a manifest and acceptance gates
(`5/5`, `19/19`) but writes **no rows**, so it is not used as persistence evidence anywhere. The
data proves it — `admin@innowit.ke` is absent from the DEF-014 database while the fixture-created
user and organization are present.

---

## 4. Results

| ID | Workstream | Verdict | Proof of record | Open gate |
|---|---|---|---|---|
| DEF-012 | Background process lifecycle | **PARTIAL** | `cargo check` exit 0; `cargo test --lib` 5/5 `exit_guard` tests; source anchors for tray quit, `ExitRequested`, `WM_QUERYENDSESSION`, 15 s bound | No end-to-end Tray Quit, Windows logoff, or `INNOWIT_SELFTEST_EXIT=1` run. On-disk binary predates the change |
| DEF-013 | Sidebar order, defaults, a11y | **PASS** | `DEF-013_SIDEBAR_ACCEPTANCE.md` | None |
| DEF-010 | Reopen tasks & isolated-DB round-trip | **PASS** | `DEF-010_TASK_STATUS_INTEGRATION_EVIDENCE.md` — unit guards plus real round-trip, reopen, persistence, deleted-task 404, invalid-ID 400 | Live CRM UI sync gated by the preserved `customers?limit=500 -> 400` deferral |
| DEF-014 | ERP & Attendance API connectivity | **PASS (subsystem)**, residual disclosed | 54,074 B additive migration, `DESTRUCTIVE_HITS=0`; `migrate deploy` exit 0 → 123 tables / 79 enums; 12/12 HTTP probes | 22 FK constraints, 4 indexes, 1 enum unattached; 8 HTTP 400s deferred |
| DEF-015 | Executive BI PDF & CSV exports | **PASS** | `DEF-015_EXPORT_ARTIFACT_VALIDATION.md` + real artifacts under `samples/` | None |
| DEF-016 | Automation health & deletion | **PASS** | 15/15 HTTP checks: tenant isolation, scheduler execution, `triggeredBy=MANUAL`, `/alerts` 200, delete 403/204, audit row | Rule action side effects remain placeholders |
| DEF-017 | Fullscreen (F11 / Escape) | **PASS** | `DEF-017_FULLSCREEN_INSTALLED_APP_EVIDENCE.md` (installed app) | None |
| DEF-018 | Branding & version `1.0.0` | **PASS** | `DEF-018_PRODUCT_IDENTITY_VERSION_EVIDENCE.md` | None |
| DEF-011 / REC-011 | Huddles real-time media | **BLOCKED** | `DEF-011_HUDDLES_CAPABILITY_AND_ACCEPTANCE.md`, gate HUD-1 open | Signaling, media client, SFU/TURN, capture permission, shared backend. No procurement authorized |

Static gates: both `tsc --noEmit` configs exit 0, `vitest.unit.config.ts` reports 34 passed /
4 skipped, and the automation health suite is 7/7.

---

## 5. DEF-014 — the root cause was schema, not routing

Diffing a database built **only** from the committed migrations against
`prisma/schema.prisma` showed 24 tables and 16 enum types that had never been created — the
supplier-quote, RFQ, requisition, purchase-order-item, GRN-item, sales-allocation, BOM,
work-center, production, asset, and depreciation families.

The generated 68 KB diff was **not** applied wholesale. It was reduced to a strictly additive,
idempotent subset: 16 `CREATE TYPE`, 24 `CREATE TABLE IF NOT EXISTS`, 17
`ADD COLUMN IF NOT EXISTS`, 80 guarded `CREATE INDEX`, 93 guarded `ADD FOREIGN KEY`, and 9
`ADD VALUE IF NOT EXISTS`. Every `DROP`, `ALTER COLUMN … TYPE`, `RENAME`, and enum rebuild was
excluded, which is why `DESTRUCTIVE_HITS=0` and the migration is safe on a populated database.

Result: `GET /api/inventory/movements`, `GET /api/purchase-orders`, and `GET /api/sales/orders`
return **200** where they previously returned 500, and attendance plus six sibling ERP lists do
not regress. The three validation defects in the same subsystem still return **400** — that is
the intended outcome, not a regression.

The residual is stated rather than hidden: 22 FK constraints and 4 indexes were excluded because
they depended on the discarded `ALTER COLUMN … TYPE` changes, and one enum exists only as a
rebuild artefact. Full schema convergence therefore requires a destructive migration this
milestone is not authorized to run.

---

## 6. DEF-016 — two real bugs the tests could not see

Runtime verification, not unit tests, found both:

1. **`GET /api/automations/alerts` was unreachable.** It was declared after `GET /:id`, so
   Express matched `alerts` as an identifier and returned 404. The endpoint existed, the query
   existed, and no test caught it — because no test called the HTTP surface.
2. **Healthy rules could never be deleted.** The handler treated any rule whose last run
   succeeded within 60 seconds as "currently running" and returned 409. A finished run is not a
   running run, and for any schedule faster than once per minute the window never closed. The
   check was replaced with the authoritative in-flight signal: an execution row with `startedAt`
   set and `finishedAt` null.

Three smaller defects were fixed in the same handler: the audit row wrote `req.user.id`
(undefined; the JWT payload uses `userId`), the success path called `res.status(204).json(...)`
(invalid), and execution-log writes omitted `organizationId`, orphaning history from its tenant —
now stamped on both the manual and scheduler paths.

End state: 401 unauthenticated, tenant-scoped list, cross-tenant 404, manual run 202 with
`triggeredBy=MANUAL`, `/alerts` 200, system-rule delete 403, user-rule delete 204, deleted rule
404, `AuditLog` row with `action=DELETE entity=AutomationRule`, and a scheduler execution row
with `nextRunAt` advanced. The UI's permanently disabled Delete button — whose tooltip claimed no
backend existed — is now enabled for user rules and blocked for `systemKey` rules.

---

## 7. DEF-012 — why it stays PARTIAL

The lifecycle implementation is real and compiles: a pure `Idle → ShuttingDown → Complete` state
machine with five passing unit tests, a message-only window handling `WM_QUERYENDSESSION` and
`WM_ENDSESSION`, a hard 15,000 ms bound, and one shared guard across tray quit, `ExitRequested`,
and session end, so cleanup runs exactly once.

What is missing is the trigger. An interactive Tray Quit needs GUI automation; a Windows logoff
would terminate the verification session; and `INNOWIT_SELFTEST_EXIT=1` routes through the same
`app.exit(0)`, but the only binary on disk predates these changes and would exercise old code. An
earlier draft quoted a self-test trace with plausible timings that no executed command produced;
it was deleted rather than left in place.

Everything except the OS-level trigger is proven. The trigger is implemented but unexercised.

---

## 8. Preserved constraints

- Eight HTTP 400 query-validation defects remain **OPEN / DEFERRED / NOT WAIVED**, including
  `customers?limit=500`, `employees?limit>100`, and empty `status` filters.
- `DEF-013`, `DEF-010`, `DEF-015`, `DEF-017`, `DEF-018` were **not** re-opened; no contradictory
  evidence was found.
- `DEF-011` Huddles remains **BLOCKED**. No infrastructure was procured.
- `IOU-UAT-001` (clean-machine VM) remains **BLOCKED**. Physical second-machine
  installation/startup remains **USER-CONFIRMED PASS**.
- No commit, push, tag, merge, or release. Release authorization is **NOT GRANTED**.

**Installer caveat.** The on-disk artifacts are MSI
`E45F9E38761DCB877CC1B88B1253C26E805B8685319C5B0FF93D9585CEC4BB47` (170,208,756 B) and NSIS
`60A83819DD04D6DB9EB663B03CFEFC294A289BEC563AEED63361F17227C0B09` (105,938,640 B). Both predate
the continuation turn and do not contain the DEF-012, DEF-014, or DEF-016 changes, so they must
not be cited as evidence that those defects are fixed in a shipped build. A rebuild and a repeat
of the NSIS install test come first.

---

## 9. Teardown

The disposable cluster and both evidence API servers were stopped at the end of the cycle:
`pg_ctl stop -m fast -w -t 30` returned 0, the cluster directory (4,510 files / 113,496,993
bytes) was removed, and no listeners remain on 3101, 3102, or IPv4 55432. Details in
`ORCHESTRATION_RECORD.md` §10.6.

---

## 10. Next actions

1. **DEF-012:** run one interactive Tray Quit and one real Windows logoff on a machine where
   ending the session is acceptable, or rebuild and launch with `INNOWIT_SELFTEST_EXIT=1`.
2. **DEF-014 residual:** decide whether 22 unattached FK constraints and 4 indexes are acceptable
   at `1.0.0`; closing them needs destructive `ALTER COLUMN … TYPE` work.
3. **DEF-016 actions:** `executeRuleAction` writes history but performs no external side effect.
   "Automations work end to end" is not claimable until it does.
4. **Rebuild installers**, re-run the NSIS `/S` test, and replace the hashes in
   `INSTALLER_ARTIFACT_MANIFEST.md`.
5. Run the elevated MSI test (`INS-01`) and `IOU-UAT-001` when a clean target exists.
6. Keep the eight HTTP 400 defects deferred until separately authorized.

Ownership is handed back to Antigravity in `REMEDIATION_HANDOFF.md`. The working tree is dirty by
design and every change is uncommitted.
