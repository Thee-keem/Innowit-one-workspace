import type { AutomationExecutionLog, AutomationRule } from '@/types';

export type AutomationHealthTone = 'GREEN' | 'AMBER' | 'RED' | 'UNKNOWN';

export interface AutomationHealthResult {
  tone: AutomationHealthTone;
  label: string;
  reason: string;
}

const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24h

function parseTimestampMs(raw?: string): number | null {
  if (!raw || !raw.trim()) return null;
  // Seed timestamps use "YYYY-MM-DD HH:mm:ss"; normalise space to 'T' for UTC/local parsing.
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Evidence-based health classification for workflow automation rules (DEF-016).
 *
 * - Disabled rules are `UNKNOWN` ("Paused / Disabled"), never GREEN.
 * - Enabled rules with no execution history are `AMBER` ("Never Run").
 * - Latest execution failure (`ERROR` / `FAILED`) is `RED`.
 * - Latest execution `WARNING` or stale/overdue execution (> maxAgeMs) is `AMBER`.
 * - Only active rules with a recent `SUCCESS` or `SKIPPED` execution and valid
 *   timestamp compute `GREEN` ("Healthy").
 */
export function classifyAutomationHealth(
  rule: Pick<AutomationRule, 'id' | 'isActive' | 'executionCount' | 'lastExecutedAt'>,
  logs: Array<Pick<AutomationExecutionLog, 'ruleId' | 'status' | 'executedAt'>>,
  nowMs: number = Date.now(),
  maxAgeMs: number = DEFAULT_MAX_AGE_MS
): AutomationHealthResult {
  if (!rule.isActive) {
    return {
      tone: 'UNKNOWN',
      label: 'Paused',
      reason: 'Rule is disabled; automated evaluation is paused.',
    };
  }

  const ruleLogs = logs
    .filter((l) => l.ruleId === rule.id)
    .sort((a, b) => (parseTimestampMs(b.executedAt) ?? 0) - (parseTimestampMs(a.executedAt) ?? 0));

  const latest = ruleLogs[0];
  const lastMs = parseTimestampMs(latest?.executedAt ?? rule.lastExecutedAt);

  if (rule.executionCount === 0 && !latest) {
    return {
      tone: 'AMBER',
      label: 'Never Run',
      reason: 'Rule is enabled but has no recorded execution history.',
    };
  }

  if (lastMs === null) {
    return {
      tone: 'UNKNOWN',
      label: 'Unverifiable',
      reason: 'Execution timestamp is missing or unparseable.',
    };
  }

  const latestStatus = String(latest?.status ?? 'SUCCESS').toUpperCase();
  if (latestStatus === 'ERROR' || latestStatus === 'FAILED') {
    return {
      tone: 'RED',
      label: 'Failed',
      reason: 'Latest execution failed and requires operator review.',
    };
  }

  if (latestStatus === 'WARNING') {
    return {
      tone: 'AMBER',
      label: 'Degraded',
      reason: 'Latest execution completed with warnings.',
    };
  }

  if (nowMs - lastMs > maxAgeMs) {
    return {
      tone: 'AMBER',
      label: 'Overdue',
      reason: 'Last execution exceeded the expected schedule window.',
    };
  }

  return {
    tone: 'GREEN',
    label: 'Healthy',
    reason: 'Recent execution succeeded within schedule window.',
  };
}
