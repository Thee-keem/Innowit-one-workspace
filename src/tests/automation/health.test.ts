import { describe, expect, it } from 'vitest';
import { classifyAutomationHealth } from '@/modules/automation/health';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const RECENT = '2026-12-10T09:00:00Z';
const STALE = '2026-12-01T08:00:00Z';

describe('classifyAutomationHealth (DEF-016)', () => {
  it('1. returns GREEN only when active with recent SUCCESS execution', () => {
    const res = classifyAutomationHealth(
      { id: 'r1', isActive: true, executionCount: 3, lastExecutedAt: RECENT },
      [{ ruleId: 'r1', status: 'SUCCESS', executedAt: RECENT }],
      NOW
    );
    expect(res.tone).toBe('GREEN');
    expect(res.label).toBe('Healthy');
  });

  it('2. returns AMBER (Never Run) when enabled with zero executions — never GREEN', () => {
    const res = classifyAutomationHealth(
      { id: 'r2', isActive: true, executionCount: 0, lastExecutedAt: undefined },
      [],
      NOW
    );
    expect(res.tone).toBe('AMBER');
    expect(res.label).toBe('Never Run');
  });

  it('3. returns AMBER (Overdue) when active but last execution is outside schedule window', () => {
    const res = classifyAutomationHealth(
      { id: 'r3', isActive: true, executionCount: 5, lastExecutedAt: STALE },
      [{ ruleId: 'r3', status: 'SUCCESS', executedAt: STALE }],
      NOW
    );
    expect(res.tone).toBe('AMBER');
    expect(res.label).toBe('Overdue');
  });

  it('4. returns AMBER (Degraded) when latest log has WARNING status', () => {
    const res = classifyAutomationHealth(
      { id: 'r4', isActive: true, executionCount: 2, lastExecutedAt: RECENT },
      [{ ruleId: 'r4', status: 'WARNING', executedAt: RECENT }],
      NOW
    );
    expect(res.tone).toBe('AMBER');
    expect(res.label).toBe('Degraded');
  });

  it('5. returns RED (Failed) when latest log has FAILED/ERROR status', () => {
    const res = classifyAutomationHealth(
      { id: 'r5', isActive: true, executionCount: 2, lastExecutedAt: RECENT },
      [{ ruleId: 'r5', status: 'ERROR' as any, executedAt: RECENT }],
      NOW
    );
    expect(res.tone).toBe('RED');
    expect(res.label).toBe('Failed');
  });

  it('6. returns UNKNOWN (Paused) when rule is disabled even if prior logs succeeded', () => {
    const res = classifyAutomationHealth(
      { id: 'r6', isActive: false, executionCount: 10, lastExecutedAt: RECENT },
      [{ ruleId: 'r6', status: 'SUCCESS', executedAt: RECENT }],
      NOW
    );
    expect(res.tone).toBe('UNKNOWN');
    expect(res.label).toBe('Paused');
  });

  it('7. returns UNKNOWN (Unverifiable) when executionCount > 0 but timestamp is invalid', () => {
    const res = classifyAutomationHealth(
      { id: 'r7', isActive: true, executionCount: 1, lastExecutedAt: 'not-a-date' },
      [],
      NOW
    );
    expect(res.tone).toBe('UNKNOWN');
    expect(res.label).toBe('Unverifiable');
  });
});
