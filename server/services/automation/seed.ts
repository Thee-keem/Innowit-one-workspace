// Seed service for ensuring system automation rules are present
// Idempotent seed of protected system-managed rules (systemKey non-null, ownerUserId null)
// Safe on every boot, must not overwrite operator changes

import { prisma } from '../../prisma';
import { AutomationRule } from '@prisma/client';
import { assertAutomationDatabaseAllowed } from './guard';
import { computeNextRunAt } from './cron';

/**
 * Ensure system automation rules exist.
 * This is idempotent - safe to call on every boot.
 * Only creates rules where systemKey is non-null and ownerUserId is null.
 * Does not overwrite existing operator-created rules.
 * 
 * System rules are protected: cannot be deleted via user operations (403),
 * cannot have schedule modified via PATCH, and are refused deletion.
 */
export async function ensureSystemAutomationRules(): Promise<{
  created: Array<{ id: string; name: string; systemKey: string }>;
  alreadyExists: Array<{ id: string; name: string }>;
  skipped: Array<{ id: string; name: string; reason: string }>;
}> {
  const created: Array<{ id: string; name: string; systemKey: string }> = [];
  const alreadyExists: Array<{ id: string; name: string }> = [];
  const skipped: Array<{ id: string; name: string; reason: string }> = [];

  // Refuse to seed a protected database (defence in depth, DEF-016).
  assertAutomationDatabaseAllowed('systemRuleSeed');

  // Define protected system rules - these are the core automation rules
  // that the system manages. They have systemKey set and ownerUserId null.
  const systemRules = [
    {
      name: 'Health Check',
      description: 'Periodic health check automation',
      trigger: 'SCHEDULER',
      scheduleCron: '*/5 * * * *', // Every 5 minutes
      timezone: 'Africa/Nairobi',
      actionType: 'NOTIFICATION',
      actionConfigJson: JSON.stringify({ type: 'health_check', recipients: [] }),
      targetRole: 'admin',
    },
    {
      name: 'Daily Report',
      description: 'Daily summary report generation',
      trigger: 'SCHEDULER',
      scheduleCron: '0 8 * * *', // Daily at 8:00 AM
      timezone: 'Africa/Nairobi',
      actionType: 'EMAIL',
      actionConfigJson: JSON.stringify({ type: 'daily_report', format: 'pdf' }),
      targetRole: 'user',
    },
    {
      name: 'Maintenance Window',
      description: 'System maintenance schedule trigger',
      trigger: 'SCHEDULER',
      scheduleCron: '0 2 * * 0', // Weekly Sunday at 2:00 AM
      timezone: 'Africa/Nairobi',
      actionType: 'CUSTOM',
      actionConfigJson: { type: 'maintenance_window', commands: [] },
      targetRole: 'admin',
    },
  ];

  // AutomationRule.organizationId is a required foreign key, so system rules
  // are tenant-scoped: seed one protected set per organization.
  const organizations = await prisma.organization.findMany({ select: { id: true } });

  if (organizations.length === 0) {
    skipped.push({
      id: 'no-organization',
      name: 'system-rules',
      reason: 'No organization exists yet; system rules will be seeded on the next boot.',
    });
    return { created, alreadyExists, skipped };
  }

  for (const org of organizations) {
    for (const ruleData of systemRules) {
      const systemKey = `SYSTEM-${ruleData.name.replace(/ /g, '-').toUpperCase()}`;

      const existing = await prisma.automationRule.findFirst({
        where: { organizationId: org.id, systemKey },
      });

      if (existing) {
        // Backfill a missing schedule anchor so the scheduler can pick the rule
        // up. Never overwrite an operator-managed nextRunAt or schedule.
        if (!existing.nextRunAt) {
          try {
            await prisma.automationRule.update({
              where: { id: existing.id },
              data: {
                nextRunAt: computeNextRunAt(
                  ruleData.scheduleCron,
                  new Date(),
                  ruleData.timezone
                ),
              },
            });
          } catch (err) {
            console.error(`[Automation] Could not backfill nextRunAt for ${existing.name}:`, err);
          }
        }
        alreadyExists.push({ id: existing.id, name: existing.name });
        continue;
      }

      // Create the system rule
      try {
        const rule = await prisma.automationRule.create({
          data: {
            organizationId: org.id,
            name: ruleData.name,
            description: ruleData.description,
            trigger: ruleData.trigger,
            scheduleCron: ruleData.scheduleCron,
            timezone: ruleData.timezone,
            isActive: true,
            systemKey,
            ownerUserId: null,
            actionType: ruleData.actionType,
            conditionsJson: '{}',
            actionConfigJson: typeof ruleData.actionConfigJson === 'string'
              ? ruleData.actionConfigJson
              : JSON.stringify(ruleData.actionConfigJson),
            targetRole: ruleData.targetRole,
            // Anchor the first due time, otherwise the scheduler would skip it
            // forever as "nextRunAt not yet due".
            nextRunAt: computeNextRunAt(
              ruleData.scheduleCron,
              new Date(),
              ruleData.timezone
            ),
          },
        });

        created.push({
          id: rule.id,
          name: rule.name,
          systemKey: rule.systemKey ?? systemKey,
        });
      } catch (error) {
        // Rule might have been created concurrently - check again
        const check = await prisma.automationRule.findFirst({
          where: { organizationId: org.id, systemKey },
        });

        if (check) {
          alreadyExists.push({ id: check.id, name: check.name });
        } else {
          skipped.push({
            id: `temp-${ruleData.name}`,
            name: ruleData.name,
            reason: `Create failed: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    }
  }

  return { created, alreadyExists, skipped };
}

// If run directly
