-- IOU-STARTUP-003 DEF-016: persist real automation schedules, execution state and
-- ownership so the backend can run and report genuine cron/execution evidence.
-- Additive and idempotent: no column, table or constraint is dropped or renamed,
-- and existing rows keep working (defaults are applied to existing data).

ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "scheduleCron" TEXT;
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Africa/Nairobi';
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "ownerUserId" TEXT;
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "systemKey" TEXT;
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "lastRunAt" TIMESTAMP(3);
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "lastRunStatus" TEXT;
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "nextRunAt" TIMESTAMP(3);
ALTER TABLE "AutomationRule" ADD COLUMN IF NOT EXISTS "runCount" INTEGER NOT NULL DEFAULT 0;

-- System-managed jobs are unique per organisation. PostgreSQL allows many NULL
-- systemKey rows, so user-managed rules (systemKey IS NULL) are unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS "AutomationRule_org_systemKey_key"
  ON "AutomationRule" ("organizationId", "systemKey");
CREATE INDEX IF NOT EXISTS "AutomationRule_nextRunAt_idx" ON "AutomationRule" ("nextRunAt");
CREATE INDEX IF NOT EXISTS "AutomationRule_ownerUserId_idx" ON "AutomationRule" ("ownerUserId");

ALTER TABLE "AutomationExecutionLog" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "AutomationExecutionLog" ADD COLUMN IF NOT EXISTS "triggeredBy" TEXT NOT NULL DEFAULT 'SCHEDULER';
ALTER TABLE "AutomationExecutionLog" ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3);
ALTER TABLE "AutomationExecutionLog" ADD COLUMN IF NOT EXISTS "finishedAt" TIMESTAMP(3);
ALTER TABLE "AutomationExecutionLog" ADD COLUMN IF NOT EXISTS "durationMs" INTEGER;

CREATE INDEX IF NOT EXISTS "AutomationExecutionLog_organizationId_executedAt_idx"
  ON "AutomationExecutionLog" ("organizationId", "executedAt");
