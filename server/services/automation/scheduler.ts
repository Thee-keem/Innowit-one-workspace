// Scheduler service for automation rule execution
// In-process scheduler that ticks every 60s, executes active rules, manages execution logs
// Provides overlap guard so a rule cannot double-run

import { prisma } from '../../prisma';
import { computeNextRunAt, validateCron } from './cron';
import { assertAutomationDatabaseAllowed } from './guard';
import { AutomationRule, AutomationExecutionLog } from '@prisma/client';

// Tick interval in ms (configurable via env, default 60000ms = 60s)
const TICK_MS = Number(process.env.AUTOMATION_SCHEDULER_TICK_MS || '60000');
const SCHEDULER_DISABLED = process.env.AUTOMATION_SCHEDULER_DISABLED === '1';

// In-memory locks per rule ID to prevent double-run within the process
const ruleLocks = new Map<string, boolean>;

/**
 * Main scheduler tick - called every AUTOMATION_SCHEDULER_TICK_MS milliseconds
 * Finds active rules with nextRunAt <= now and executes them
 */
export async function tick(): Promise<{
  executed: Array<{ ruleId: string; ruleName: string; status: string; durationMs: number }>;
  skipped: Array<{ ruleId: string; reason: string }>;
  errors: Array<{ ruleId: string; error: string }>;
}> {
  if (SCHEDULER_DISABLED) {
    return { executed: [], skipped: [], errors: [{ ruleId: 'scheduler', error: 'Scheduler disabled via AUTOMATION_SCHEDULER_DISABLED=1' }] };
  }

  const now = new Date();
  const executed: Array<{ ruleId: string; ruleName: string; status: string; durationMs: number }> = [];
  const skipped: Array<{ ruleId: string; reason: string }> = [];
  const errors: Array<{ ruleId: string; error: string }> = [];

  try {
    // Refuse to touch a protected database (defence in depth, DEF-016).
    assertAutomationDatabaseAllowed('scheduler.tick');

    // Fetch all active automation rules that have a cron schedule
    const rules = await prisma.automationRule.findMany({
      where: {
        isActive: true,
        scheduleCron: { not: null },
      },
      orderBy: { nextRunAt: 'asc' },
    });

    for (const rule of rules) {
      // Overlap guard: check in-memory lock
      if (ruleLocks.get(rule.id)) {
        skipped.push({ ruleId: rule.id, reason: 'already running (in-memory lock)' });
        continue;
      }

      // Validate cron expression
      const cronValid = validateCron(rule.scheduleCron!);
      if (!cronValid.valid) {
        // Mark as unparseable - skip but don't crash
        errors.push({ ruleId: rule.id, error: `Invalid cron: ${cronValid.errors.join(', ')}` });
        // Still update lastRunStatus to indicate issue
        await prisma.automationRule.update({
          where: { id: rule.id },
          data: { lastRunStatus: 'UNPARSEABLE', lastRunAt: now, runCount: { increment: 1 } },
        });
        skipped.push({ ruleId: rule.id, reason: 'invalid cron expression' });
        continue;
      }

      // Check if nextRunAt is due
      const nextRun = rule.nextRunAt;
      if (!nextRun || nextRun > now) {
        skipped.push({ ruleId: rule.id, reason: 'nextRunAt not yet due' });
        continue;
      }

      // Acquire lock for this rule
      ruleLocks.set(rule.id, true);

      try {
        // Execute the rule under try/catch - never crash the server
        const start = new Date();
        
        // Determine trigger source
        const triggeredBy = 'SCHEDULER';
        
        // Execute rule logic - this is where user-defined action would run
        // For now, we mark the execution and compute next run
        let status: 'SUCCESS' | 'FAILED' | 'SKIPPED' | 'WARNING' = 'SUCCESS';
        let durationMs = 0;
        let details: string | null = null;
        let matchedEntityCount = 0;
        
        try {
          // Execute the action associated with this rule
          // This is a placeholder for the actual action execution
          // In a real implementation, this would call the rule's actionConfigJson logic
          await executeRuleAction(rule);
          
          // Check if any errors occurred during execution
          // For now assume success unless an exception was thrown
          status = 'SUCCESS';
          durationMs = new Date().getTime() - start.getTime();
        } catch (execError) {
          // A rule failure must never crash the server
          status = 'FAILED';
          durationMs = new Date().getTime() - start.getTime();
          details = (execError instanceof Error ? execError.message : String(execError));
          // Log the failure but continue
        }
        
        // Compute next run time
        let nextRunAt: Date;
        try {
          nextRunAt = computeNextRunAt(rule.scheduleCron!, now, rule.timezone || 'Africa/Nairobi');
        } catch (computeError) {
          nextRunAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // fallback: 1 day
        }
        
        // Write AutomationExecutionLog entry
        await prisma.automationExecutionLog.create({
          data: {
            ruleId: rule.id,
            ruleName: rule.name,
            trigger: rule.trigger,
            // Tenant scoping for execution-history queries (DEF-016 provenance).
            organizationId: rule.organizationId,
            triggeredBy,
            startedAt: start,
            finishedAt: new Date(),
            durationMs,
            status,
            details,
            matchedEntityCount: matchedEntityCount,
          },
        });
        
        // Update the rule: lastRunAt, lastRunStatus, runCount, nextRunAt
        await prisma.automationRule.update({
          where: { id: rule.id },
          data: {
            lastRunAt: now,
            lastRunStatus: status,
            runCount: { increment: 1 },
            nextRunAt: nextRunAt,
          },
        });
        
        executed.push({
          ruleId: rule.id,
          ruleName: rule.name,
          status,
          durationMs,
        });
        
      } finally {
        // Release lock
        ruleLocks.delete(rule.id);
      }
    }
  } catch (error) {
    // A scheduler error must never crash the server
    console.error('Scheduler tick error:', error);
    errors.push({ ruleId: 'scheduler', error: `Scheduler tick failed: ${error instanceof Error ? error.message : String(error)}` });
  }

  return { executed, skipped, errors };
}

/**
 * Execute a rule's action based on its actionType and actionConfigJson
 * This is a placeholder - in production would dispatch to the appropriate action handler
 */
async function executeRuleAction(rule: AutomationRule): Promise<void> {
  const actionType = rule.actionType;
  const actionConfig = rule.actionConfigJson;
  
  // Dispatch based on action type
  switch (actionType) {
    case 'EMAIL':
      // Would send email - placeholder
      break;
    case 'WEBHOOK':
      // Would call webhook - placeholder
      break;
    case 'NOTIFICATION':
      // Would send notification - placeholder
      break;
    case 'DB_UPDATE':
      // Would update database - placeholder
      break;
    case 'CUSTOM':
      // Would execute custom logic - placeholder
      break;
    default:
      // Unknown action type - skip
      break;
  }
}

/**
 * Start the scheduler tick loop
 * Should be called after httpServer.listen()
 */
export function startScheduler(httpServer: import('http').Server): void {
  if (SCHEDULER_DISABLED) {
    console.log('Scheduler disabled via AUTOMATION_SCHEDULER_DISABLED=1');
    return;
  }

  // Loud, fail-fast refusal when pointed at a protected database.
  assertAutomationDatabaseAllowed('scheduler.start');

  // Initial tick
  tick().then(() => {
    // Set up periodic tick
    const intervalId = setInterval(async () => {
      try {
        await tick();
      } catch (error) {
        console.error('Scheduler interval error:', error);
      }
    }, TICK_MS);

    // Expose for testing/control
    (global as any).automationSchedulerInterval = intervalId;

    console.log(`Scheduler started with ${TICK_MS}ms tick interval`);
  });
}

/**
 * Stop the scheduler - called inside existing shutdown()
 */
export function stopScheduler(httpServer: import('http').Server): Promise<void> {
  if ((global as any).automationSchedulerInterval) {
    clearInterval((global as any).automationSchedulerInterval as NodeJS.Timeout);
    delete (global as any).automationSchedulerInterval;
  }
  ruleLocks.clear();
  return Promise.resolve();
}

// If called directly, run one tick
