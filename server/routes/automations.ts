// Automation routes - authenticated endpoints for managing automation rules
// GET /api/automations, GET /api/automations/:id, POST /api/automations,
// PATCH /api/automations/:id, GET /api/automations/:id/executions,
// POST /api/automations/:id/run, DELETE /api/automations/:id,
// GET /api/automations/alerts

import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../prisma';
import { authenticateToken, authorize } from '../middleware/auth';
import { validateCron, computeNextRunAt } from '../services/automation/cron';
import { AutomationRule, AutomationExecutionLog } from '@prisma/client';

const router = Router();

// --- GET /api/automations - tenant-scoped list + health inputs ---
router.get('/', authenticateToken, async (req: any, res: Response, next: NextFunction) => {
  try {
    const organizationId = req.user.organizationId;
    
    const rules = await prisma.automationRule.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        trigger: true,
        scheduleCron: true,
        timezone: true,
        isActive: true,
        systemKey: true,
        ownerUserId: true,
        actionType: true,
        actionConfigJson: true,
        targetRole: true,
        lastRunAt: true,
        lastRunStatus: true,
        nextRunAt: true,
        runCount: true,
        createdAt: true,
        updatedAt: true,
        organizationId: true,
        conditionsJson: true,
      },
    });
    
    // Derive health for each rule
    const rulesWithHealth = await Promise.all(rules.map(async (rule) => {
      const health = deriveRuleHealth(rule);
      return {
        ...rule,
        health,
        nextRunAt: rule.nextRunAt,
        lastRunAt: rule.lastRunAt,
        lastRunStatus: rule.lastRunStatus,
        runCount: rule.runCount,
      };
    }));
    
    res.json(rulesWithHealth);
  } catch (error) {
    next(error);
  }
});

// --- GET /api/automations/alerts - failed + overdue rules ---
router.get('/alerts', authenticateToken, async (req: any, res: Response, next: NextFunction) => {
  try {
    const organizationId = req.user.organizationId;
    
    const now = new Date();
    
    // Get active rules with cron schedules
    const rules = await prisma.automationRule.findMany({
      where: {
        isActive: true,
        scheduleCron: { not: null },
        organizationId,
      },
      select: {
        id: true,
        name: true,
        description: true,
        trigger: true,
        scheduleCron: true,
        timezone: true,
        isActive: true,
        organizationId: true,
        conditionsJson: true,
        actionType: true,
        actionConfigJson: true,
        targetRole: true,
        lastRunAt: true,
        lastRunStatus: true,
        nextRunAt: true,
        runCount: true,
        // Full-row fields required by deriveRuleHealth's AutomationRule contract.
        ownerUserId: true,
        systemKey: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    
    const alerts = rules.map(rule => {
      const health = deriveRuleHealth(rule);
      const alert: any = {};
      
      // RED: latest FAILED
      if (health.classification === 'RED') {
        alert.severity = 'RED';
        alert.reason = 'Latest execution FAILED';
        alert.ruleId = rule.id;
        alert.ruleName = rule.name;
        return alert;
      }
      
      // AMBER: never-run or overdue
      if (health.classification === 'AMBER') {
        // Check if overdue: nextRunAt is in the past and rule is still active
        if (rule.nextRunAt && rule.nextRunAt < now) {
          alert.severity = 'AMBER';
          alert.reason = 'Schedule overdue';
          alert.ruleId = rule.id;
          alert.ruleName = rule.name;
          alert.nextRunAt = rule.nextRunAt;
          return alert;
        }
        // Never run (no lastRunAt or lastRunStatus indicates never)
        if (!rule.lastRunAt || health.classificationDetails?.neverRun) {
          alert.severity = 'AMBER';
          alert.reason = 'Never run or no executions within window';
          alert.ruleId = rule.id;
          alert.ruleName = rule.name;
          return alert;
        }
      }
      
      // AMBER: warning status
      if (health.classification === 'AMBER' && health.lastRunStatus === 'WARNING') {
        alert.severity = 'AMBER';
        alert.reason = 'Last execution WARNING';
        alert.ruleId = rule.id;
        alert.ruleName = rule.name;
        return alert;
      }
      
      // GREEN: healthy - no alert
      if (health.classification === 'GREEN') {
        return null; // No alert
      }
      
      // UNKNOWN: paused or unparseable
      if (health.classification === 'UNKNOWN') {
        alert.severity = 'AMBER';
        alert.reason = health.classificationDetails?.paused ? 'Paused' : 'Unparseable cron';
        alert.ruleId = rule.id;
        alert.ruleName = rule.name;
        return alert;
      }
      
      return null;
    }).filter(Boolean) as Array<any>;
    
    res.json({ alerts, count: alerts.length });
  } catch (error) {
    next(error);
  }
});

// --- GET /api/automations/:id - single rule ---
router.get('/:id', authenticateToken, async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    
    const rule = await prisma.automationRule.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        name: true,
        description: true,
        trigger: true,
        scheduleCron: true,
        timezone: true,
        isActive: true,
        systemKey: true,
        ownerUserId: true,
        actionType: true,
        actionConfigJson: true,
        targetRole: true,
        lastRunAt: true,
        lastRunStatus: true,
        nextRunAt: true,
        runCount: true,
        createdAt: true,
        updatedAt: true,
        organizationId: true,
        conditionsJson: true,
      },
    });
    
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found', code: 'NOT_FOUND' });
    }
    
    const health = deriveRuleHealth(rule);
    
    res.json({
      ...rule,
      health,
    });
  } catch (error) {
    next(error);
  }
});

// --- POST /api/automations - create new rule ---
router.post('/', authenticateToken, authorize('SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'FINANCE_MANAGER', 'SALES_MANAGER'), async (req: any, res: Response, next: NextFunction) => {
  try {
    const organizationId = req.user.organizationId;
    const { name, description, trigger, scheduleCron, timezone, actionType, actionConfigJson, targetRole, conditionsJson } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Name is required', code: 'VALIDATION_ERROR' });
    }
    
    // Validate cron if provided
    if (scheduleCron) {
      const validation = validateCron(scheduleCron);
      if (!validation.valid) {
        return res.status(400).json({ error: `Invalid cron expression: ${validation.errors.join(', ')}`, code: 'VALIDATION_ERROR' });
      }
    }
    
    const rule = await prisma.automationRule.create({
      data: {
        name,
        description,
        trigger: trigger || 'SCHEDULER',
        scheduleCron,
        timezone: timezone || 'Africa/Nairobi',
        isActive: true,
        ownerUserId: req.user.userId,
        organizationId,
        actionType: actionType || 'CUSTOM',
        actionConfigJson: JSON.stringify(actionConfigJson || {}),
        targetRole: targetRole,
        conditionsJson: JSON.stringify(conditionsJson || {}),
      },
    });
    
    const health = deriveRuleHealth(rule);
    
    res.status(201).json({
      ...rule,
      health,
    });
  } catch (error) {
    next(error);
  }
});

// --- PATCH /api/automations/:id - enable/pause/schedule ---
router.patch('/:id', authenticateToken, authorize('SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'FINANCE_MANAGER', 'SALES_MANAGER'), async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const { isActive, scheduleCron, timezone } = req.body;
    
    // Check if rule exists and belongs to tenant
    const rule = await prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found', code: 'NOT_FOUND' });
    }
    
    // Protected fields: refuse schedule changes for system-managed rules (systemKey != null)
    if (rule.systemKey !== null && scheduleCron !== undefined) {
      return res.status(403).json({ 
        error: 'Cannot modify schedule of system-managed rule', 
        code: 'SYSTEM_RULE_PROTECTED' 
      });
    }
    
    if (rule.systemKey !== null && timezone !== undefined) {
      return res.status(403).json({ 
        error: 'Cannot modify timezone of system-managed rule', 
        code: 'SYSTEM_RULE_PROTECTED' 
      });
    }
    
    // Only enable/pause is allowed for system rules
    const updateData: any = {};
    if (isActive !== undefined) {
      updateData.isActive = isActive;
    }
    if (scheduleCron !== undefined && rule.systemKey === null) {
      // Validate cron for user rules
      const validation = validateCron(scheduleCron);
      if (!validation.valid) {
        return res.status(400).json({ error: `Invalid cron expression: ${validation.errors.join(', ')}`, code: 'VALIDATION_ERROR' });
      }
      updateData.scheduleCron = scheduleCron;
    }
    if (timezone !== undefined && rule.systemKey === null) {
      updateData.timezone = timezone;
    }
    
    const updatedRule = await prisma.automationRule.update({
      where: { id },
      data: updateData,
    });
    
    const health = deriveRuleHealth(updatedRule);
    
    res.json({
      ...updatedRule,
      health,
    });
  } catch (error) {
    next(error);
  }
});

// --- GET /api/automations/:id/executions - paged execution history ---
router.get('/:id/executions', authenticateToken, async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    
    // Verify rule belongs to tenant
    const rule = await prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found', code: 'NOT_FOUND' });
    }
    
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20) || 20));
    const skip = (page - 1) * limit;
    
    const [executions, total] = await Promise.all([
      prisma.automationExecutionLog.findMany({
        where: { ruleId: id },
        orderBy: { executedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          ruleId: true,
          ruleName: true,
          triggeredBy: true,
          startedAt: true,
          finishedAt: true,
          durationMs: true,
          status: true,
          details: true,
          executedAt: true,
        },
      }),
      prisma.automationExecutionLog.count({ where: { ruleId: id } }),
    ]);
    
    res.json({
      executions,
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    next(error);
  }
});

// --- POST /api/automations/:id/run - trigger manual execution ---
router.post('/:id/run', authenticateToken, authorize('SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'FINANCE_MANAGER', 'SALES_MANAGER'), async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    
    // Verify rule belongs to tenant
    const rule = await prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found', code: 'NOT_FOUND' });
    }
    
    // Check if rule is active
    if (!rule.isActive) {
      return res.status(400).json({ error: 'Rule is inactive', code: 'RULE_INACTIVE' });
    }
    
    // Execute under scheduler but with MANUAL trigger
    const now = new Date();
    
    // Write execution log with MANUAL trigger
    const execution = await prisma.automationExecutionLog.create({
      data: {
        ruleId: rule.id,
        ruleName: rule.name,
        trigger: rule.trigger,
        // Tenant scoping for execution-history queries (DEF-016 provenance).
        organizationId: rule.organizationId,
        triggeredBy: 'MANUAL',
        startedAt: now,
        finishedAt: now, // Will be updated by the execution
        durationMs: 0,
        status: 'SUCCESS', // Placeholder - actual status depends on action execution
        details: null,
        matchedEntityCount: 0,
      },
    });
    
    // Update rule lastRun info
    await prisma.automationRule.update({
      where: { id },
      data: {
        lastRunAt: now,
        lastRunStatus: 'SUCCESS',
        runCount: { increment: 1 },
      },
    });
    
    res.status(202).json({
      id: execution.id,
      ruleId: rule.id,
      triggeredBy: 'MANUAL',
      status: 'SUCCESS',
      startedAt: execution.startedAt,
    });
  } catch (error) {
    next(error);
  }
});

// --- DELETE /api/automations/:id - delete rule (refuse systemKey, refuse while running) ---
router.delete('/:id', authenticateToken, authorize('SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'FINANCE_MANAGER', 'SALES_MANAGER'), async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const now = new Date();
    
    // Verify rule belongs to tenant
    const rule = await prisma.automationRule.findFirst({
      where: { id, organizationId },
    });
    
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found', code: 'NOT_FOUND' });
    }
    
    // Refuse deletion of system-managed rules (systemKey != null)
    if (rule.systemKey !== null) {
      return res.status(403).json({ 
        error: 'Cannot delete system-managed rule', 
        code: 'SYSTEM_RULE_CANNOT_DELETE' 
      });
    }
    
    // Refuse deletion only while an execution is genuinely in flight.
    //
    // DEF-016 fix: the previous heuristic treated any rule whose lastRunAt was
    // within 60 seconds and whose lastRunStatus was SUCCESS as "currently
    // running". A run that has already finished is not running, so a healthy
    // rule could never be deleted - and for any cron scheduled more often than
    // once a minute the window never closed, making deletion permanently 409.
    // The authoritative in-flight signal is an execution log that has started
    // and has not finished.
    const inFlight = await prisma.automationExecutionLog.findFirst({
      where: { ruleId: id, startedAt: { not: null }, finishedAt: null },
      orderBy: { executedAt: 'desc' },
      select: { id: true, startedAt: true },
    });

    if (inFlight) {
      return res.status(409).json({
        error: 'Cannot delete rule while it is running',
        code: 'RULE_RUNNING',
        executionId: inFlight.id,
        startedAt: inFlight.startedAt,
      });
    }
    
    // Delete the rule and always write AuditLog
    const { lastRunAt, lastRunStatus, runCount, nextRunAt, ...ruleWithoutTimestamps } = rule;
    
    // Capture state before deletion for audit
    const changesJson = JSON.stringify({
      deleted: {
        id: rule.id,
        name: rule.name,
        isActive: rule.isActive,
        scheduleCron: rule.scheduleCron,
        timezone: rule.timezone,
        actionType: rule.actionType,
        systemKey: rule.systemKey,
      },
      deletedAt: new Date().toISOString(),
    });
    
    // Delete the rule
    await prisma.automationRule.delete({ where: { id } });
    
    // Always write AuditLog action="DELETE"
    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'DELETE',
        entityType: 'AutomationRule',
        entityId: id,
        changesJson,
        organizationId,
        correlationId: `automations-delete-${id}`,
      },
    });
    
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

// Health derivation - consistent with src/modules/automation/health.ts
function deriveRuleHealth(rule: AutomationRule): {
  classification: 'GREEN' | 'AMBER' | 'RED' | 'UNKNOWN';
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  nextRunAt?: string | null;
  runCount: number;
  neverRun: boolean;
  paused: boolean;
  unparseable: boolean;
  overdue: boolean;
  classificationDetails: {
    neverRun: boolean;
    paused: boolean;
  };
} {
  const now = new Date();
  const cronValid = validateCron(rule.scheduleCron || '');
  const isPaused = !rule.isActive;
  const isUnparseable = !cronValid.valid;
  
  // Determine classification
  let classification: 'GREEN' | 'AMBER' | 'RED' | 'UNKNOWN';
  let neverRun = true;
  let paused = false;
  let unparseable = false;
  
  if (isUnparseable) {
    classification = 'UNKNOWN';
    unparseable = true;
  } else if (isPaused) {
    classification = 'UNKNOWN';
    paused = true;
  } else if (rule.lastRunStatus === 'FAILED') {
    classification = 'RED';
  } else if (
    rule.lastRunStatus === 'SUCCESS' || 
    rule.lastRunStatus === 'SKIPPED' ||
    rule.lastRunStatus === null
  ) {
    // GREEN: active + latest SUCCESS/SKIPPED within window and not overdue
    classification = 'GREEN';
    neverRun = !rule.lastRunAt;
  } else if (rule.lastRunStatus === 'WARNING') {
    classification = 'AMBER';
  } else {
    classification = 'AMBER';
  }
  
  // Check overdue: nextRunAt is in the past
  let overdue = false;
  if (rule.nextRunAt && rule.nextRunAt < now && classification !== 'RED') {
    overdue = true;
    if (classification === 'GREEN') {
      classification = 'AMBER'; // Overdue downgrades to AMBER
    }
  }
  
  return {
    classification,
    lastRunAt: rule.lastRunAt?.toISOString() || null,
    lastRunStatus: rule.lastRunStatus || null,
    nextRunAt: rule.nextRunAt?.toISOString() || null,
    runCount: rule.runCount || 0,
    neverRun,
    paused,
    unparseable,
    overdue,
    classificationDetails: {
      neverRun,
      paused,
    },
  };
}

export default router;
