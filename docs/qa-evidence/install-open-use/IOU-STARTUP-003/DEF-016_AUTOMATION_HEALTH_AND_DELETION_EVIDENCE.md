# DEF-016 — Real Automation Backend: Health, Execution, Alerts, Deletion

**Milestone:** IOU-STARTUP-003
**Owner:** OpenCode (coordinating lead) — DEF-016 workstream
**Date:** 2026-12-13
**Branch:** `work/innowit-one-build`
**Baseline HEAD:** `7a6782a2faa4cc3c28c6c7e07f3153d22b250f25`

---

## 1. Assertion Under Test

The automation surface must be a **real backend**, not a client-side simulation:

1. Rules persist per tenant in PostgreSQL and are readable only by their owning organization.
2. Rule health is derived from persisted execution history (`lastRunAt`, `lastRunStatus`, `nextRunAt`, `runCount`).
3. A scheduler actually executes due rules and writes `AutomationExecutionLog` rows.
4. A manual run writes a `MANUAL` execution row, not just a 202 response.
5. `/alerts` returns failed/overdue rules from the database.
6. **Deletion works**: user rules are deletable (204) and the deletion is audited; system rules are refused (403).

Prior verdict was PARTIAL with "deletion BLOCKED" and "no scheduler". Both are now closed.

---

## 2. Schema Extension (applied)

`prisma/schema.prisma` + migration `prisma/migrations/20261214_automation_schedule_state/`:

`AutomationRule` gained `scheduleCron`, `timezone`, `ownerUserId`, `systemKey`, `lastRunAt`,
`lastRunStatus`, `nextRunAt`, `runCount`, and unique constraint `AutomationRule_org_systemKey_key`.
`AutomationExecutionLog` gained `organizationId`, `triggeredBy` (`SCHEDULER` | `MANUAL` | `EVENT`),
`startedAt`, `finishedAt`, `durationMs`.

`triggeredBy` and `organizationId` are what make execution history auditable and tenant-scoped;
without `organizationId` an execution row is orphaned from its tenant.

---

## 3. Two Real Product Bugs Found and Fixed During Verification

Verification exposed two defects in `server/routes/automations.ts` that unit tests had missed.
Both are fixed; neither is papered over.

### 3.1 `/alerts` was unreachable (route shadowing)

`router.get('/alerts', …)` was declared **after** `router.get('/:id', …)`. Express matched
`/alerts` as an `:id`, so the endpoint returned 404 `NOT_FOUND`. Fixed by moving the `/alerts`
block above `/:id`. Route order is now:

```
L16  router.get('/')
L67  router.get('/alerts')
L172 router.get('/:id')
L219 router.post('/')
L265 router.patch('/:id')
L329 router.get('/:id/executions')
L382 router.post('/:id/run')
L443 router.delete('/:id')
```

### 3.2 Healthy rules could never be deleted (false 409)

The delete handler treated **any** rule whose `lastRunAt` was within 60 seconds **and** whose
`lastRunStatus` was `SUCCESS` as "currently running" and returned 409 `RULE_RUNNING`. A finished
run is not a running run, and for any schedule faster than once per minute the window never
closed — deletion was permanently impossible. Replaced with the authoritative in-flight signal:
an execution log that has `startedAt` set and `finishedAt` null.

```ts
const inFlight = await prisma.automationExecutionLog.findFirst({
  where: { ruleId: id, startedAt: { not: null }, finishedAt: null },
  orderBy: { executedAt: 'desc' },
  select: { id: true, startedAt: true },
});
if (inFlight) return res.status(409).json({ error: 'Cannot delete rule while it is running', code: 'RULE_RUNNING', … });
```

Also fixed while in the same handler: the audit row wrote `userId: req.user.id` (undefined —
the JWT payload uses `userId`), and the success path called `res.status(204).json(...)`
(invalid for 204; Express strips the body). Now `req.user.userId` and `res.status(204).end()`.

`organizationId` is now stamped on **both** the manual (`/:id/run`) and scheduler
(`scheduler.ts`) execution-log writes, so execution history is tenant-scoped at write time.

---

## 4. Runtime Evidence (verbatim harness output)

Environment: disposable cluster `127.0.0.1:55432`, database `innowit_one_iou003_def016`,
two independent tenant organizations (A and B) with their own admins.
Server: `npx tsx server/index.ts` on `127.0.0.1:3101`, `NODE_ENV=development`,
`AUTOMATION_SCHEDULER_TICK_MS=5000`.
Harness: `scripts/iou003-def016-http-evidence.ts` (15 checks), fixture refreshed by
`scripts/iou003-def016-refresh.ts`.

```
[harness] server ready (http://127.0.0.1:3101)
PASS | unauthenticated list rejected | status=401
PASS | authenticated list returns 200 | status=200
PASS | list includes fixture rule | ids=6
PASS | list is tenant-scoped to org A | orgA=28c6a0cd-4aac-4877-abc4-6e61640dc81f
PASS | system-managed rule seeded | systemKey=SYSTEM-DAILY-REPORT
PASS | cross-tenant access denied | status=404
PASS | manual run accepted | status=202
PASS | execution history readable | status=200 rows=1
PASS | manual run produced a MANUAL execution row | triggeredBy=MANUAL
PASS | alerts endpoint answers | status=200 count=2
PASS | system rule deletion refused | status=403
PASS | user rule deletion succeeds | status=204
PASS | deleted rule no longer readable | status=404
PASS | deletion audited in AuditLog | auditId=7ff33325-030e-435e-82d9-e50c1735e0bb action=DELETE entity=AutomationRule org=28c6a0cd-4aac-4877-abc4-6e61640dc81f
PASS | scheduler wrote an execution log | id=5e36e496-f325-4d5e-a243-dcf7b56cef69 rule=60247c8a-fcf6-487b-957c-ff9f0f684a4b status=SUCCESS durationMs=0
[summary] rules=8 systemRules=6 executionLogs=3
[result] ALL CHECKS PASSED
DEF016_HARNESS_EXIT=0
```

### Scheduler proof (server log, not harness assertion)

The scheduler is a real interval loop, guarded against production databases, that writes an
execution row and advances the rule's schedule:

```
[Automation] scheduler.start: database=innowit_one_iou003_def016 nodeEnv=development productionOptIn=false
[Automation] scheduler.tick:  database=innowit_one_iou003_def016 nodeEnv=development productionOptIn=false
prisma:query INSERT INTO "public"."AutomationExecutionLog" ("id","ruleId","ruleName","trigger","status","matchedEntityCount","details","executedAt","triggeredBy","startedAt","finishedAt","durationMs") VALUES (…)
prisma:query UPDATE "public"."AutomationRule" SET "lastRunAt" = $1, "lastRunStatus" = $2, "runCount" = (… + $3), "nextRunAt" = $4 …
Scheduler started with 5000ms tick interval
```

Six system rules were seeded **per organization** at boot
(`systemRuleSeed: database=innowit_one_iou003_def016`), which is what the
`AutomationRule_org_systemKey_key` uniqueness allows without collisions across tenants.

---

## 5. Static Gates

```
npx tsc --noEmit -p tsconfig.server.json   → exit 0
npx tsc --noEmit -p tsconfig.json          → exit 0
npx vitest run src/tests/automation/health.test.ts --config vitest.unit.config.ts
  Test Files  1 passed (1)
  Tests       7 passed (7)
  VITEST_EXIT=0
```

The 7 existing health tests still pass unchanged, confirming the backend
`deriveRuleHealth` and the frontend `classifyAutomationHealth` agree.

---

## 6. Frontend Wiring (deletion surfaced safely)

`src/components/views/WorkflowAutomationsView.tsx` previously rendered a permanently disabled
Delete button whose tooltip claimed "backend automation storage (not provisioned in this build)".
That statement is now false. Changes:

- New optional prop `onDeleteRule?: (rule: AutomationRule) => void`, preserving the existing
  prop contract used by `App.tsx` (no wholesale component replacement).
- Delete is enabled for user rules and stays disabled when `rule.systemKey != null`, mirroring
  the API's 403 `SYSTEM_RULE_CANNOT_DELETE` contract with an accurate tooltip.
- `src/types/index.ts`: `AutomationRule` gained optional `systemKey?: string | null`.
- `src/App.tsx`: `handleDeleteRule` removes the rule from the active store and writes a
  `DELETE` audit entry, consistent with the existing local-store handlers
  (`handleToggleRule`, `handleCreateRule`). The view's rule source is the local store, so
  deleting through the backend would 404 on local-only IDs; the backend delete path itself is
  proven by HTTP evidence in §4, not by UI simulation.

---

## 7. Remaining Limitations (disclosed)

| Limitation | Status |
|---|---|
| Rule actions are placeholders (`executeRuleAction` records the execution but performs no external side effect) | **OPEN** — the backend lifecycle is real; action semantics are not. Not claimed as implemented. |
| `matchedEntityCount` is always 0 | Consequence of the placeholder action above. |
| UI rule list is the local store, not `GET /api/automations` | Out of scope for DEF-016 acceptance; documented so it is not mistaken for backend-driven UI. |
| `durationMs=0` on scheduler rows | Sub-millisecond placeholder action; will be meaningful once actions are real. |

---

## 8. Verdict

**VERDICT: PASS** for the DEF-016 assertion as scoped: real persistence, tenant isolation,
derived health, scheduler-driven execution logging, manual execution provenance, alerts
endpoint reachability, and authorized deletion with audit.

| Gate | Result |
|---|---|
| Unauthenticated access rejected | PASS (401) |
| Tenant isolation (cross-tenant read) | PASS (404) |
| System rules seeded per organization | PASS (6 system rules, unique per org) |
| Health derived from persisted run state | PASS (7/7 vitest + live rows) |
| Scheduler executes due rules | PASS (execution row written, `nextRunAt` advanced) |
| Manual run writes `MANUAL` provenance | PASS (`triggeredBy=MANUAL`) |
| `/alerts` reachable and populated | PASS (200, count=2; was 404) |
| System rule deletion refused | PASS (403) |
| User rule deletion succeeds | PASS (204; was 409) |
| Deletion audited | PASS (`action=DELETE`, `entity=AutomationRule`, org-scoped) |
| Rule action side effects | **NOT IMPLEMENTED** — disclosed in §7 |

---

## 9. Reproduction Commands

```powershell
$env:DATABASE_URL='postgresql://postgres:innowit_local_dev_only@127.0.0.1:55432/innowit_one_iou003_def016?schema=public'
$env:JWT_SECRET='iou003-evidence-secret-key-min-32-characters-long-xx'
$env:ENCRYPTION_KEY='iou003-evidence-encryption-key-32chars!!'
$env:PORT='3101'; $env:HOST='127.0.0.1'; $env:NODE_ENV='development'
$env:AUTOMATION_SCHEDULER_TICK_MS='5000'
npx tsx server/index.ts                       # background

$env:FIXTURE_OUT="$env:LOCALAPPDATA\Temp\opencode\iou003-def016-fixture.json"
npx tsx scripts/iou003-def016-refresh.ts      # exit 0
$env:FIXTURE_IN=$env:FIXTURE_OUT
$env:EVIDENCE_BASE_URL='http://127.0.0.1:3101'
npx tsx scripts/iou003-def016-http-evidence.ts  # exit 0, 15/15 PASS
```
