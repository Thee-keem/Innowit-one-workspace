// Automation API module - backend-derived health and execution history
// Provides typed fetch wrappers for the /api/automations endpoints

export interface AutomationRuleSummary {
  id: string;
  name: string;
  description?: string;
  trigger?: string;
  scheduleCron?: string;
  timezone: string;
  isActive: boolean;
  systemKey?: string | null;
  ownerUserId?: string | null;
  actionType?: string;
  actionConfigJson?: any;
  targetRole?: string | null;
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  nextRunAt?: string | null;
  runCount: number;
  createdAt: string;
  updatedAt: string;
  health: {
    classification: 'GREEN' | 'AMBER' | 'RED' | 'UNKNOWN';
    lastRunAt?: string | null;
    lastRunStatus?: string | null;
    nextRunAt?: string | null;
    runCount: number;
    neverRun: boolean;
    paused: boolean;
    unparseable: boolean;
    overdue: boolean;
  };
}

export interface AutomationExecutionLog {
  id: string;
  ruleId: string;
  ruleName: string;
  triggeredBy: 'SCHEDULER' | 'MANUAL';
  startedAt: string;
  finishedAt: string;
  durationMs?: number;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED' | 'WARNING';
  details?: string | null;
  executedAt: string;
}

export interface AutomationAlert {
  severity: 'RED' | 'AMBER';
  reason: string;
  ruleId: string;
  ruleName: string;
  nextRunAt?: string | null;
}

export interface AutomationHealth {
  health: AutomationRuleSummary['health'];
  lastRunAt: string | null;
  lastRunStatus: string | null;
  nextRunAt: string | null;
  runCount: number;
}

/**
 * Fetch all automation rules for the authenticated tenant
 */
export async function fetchAutomations(): Promise<AutomationRuleSummary[]> {
  const response = await fetch('/api/automations', {
    headers: {
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch automations');
  }
  
  return response.json();
}

/**
 * Fetch a single automation rule by ID
 */
export async function fetchAutomation(id: string): Promise<AutomationRuleSummary> {
  const response = await fetch(`/api/automations/${id}`, {
    headers: {
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch automation rule');
  }
  
  return response.json();
}

/**
 * Create a new automation rule
 */
export async function createAutomation(data: {
  name: string;
  description?: string;
  trigger?: string;
  scheduleCron?: string;
  timezone?: string;
  actionType?: string;
  actionConfigJson?: any;
  targetRole?: string;
}): Promise<AutomationRuleSummary> {
  const response = await fetch('/api/automations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    throw new Error('Failed to create automation rule');
  }
  
  return response.json();
}

/**
 * Update an automation rule (enable/pause/schedule)
 */
export async function updateAutomation(id: string, data: {
  isActive?: boolean;
  scheduleCron?: string;
  timezone?: string;
}): Promise<AutomationRuleSummary> {
  const response = await fetch(`/api/automations/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
    body: JSON.stringify(data),
  });
  
  if (!response.ok) {
    throw new Error('Failed to update automation rule');
  }
  
  return response.json();
}

/**
 * Fetch execution history for a rule
 */
export async function fetchExecutions(id: string, page = 1, limit = 20): Promise<{
  executions: AutomationExecutionLog[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}> {
  const response = await fetch(`/api/automations/${id}/executions?page=${page}&limit=${limit}`, {
    headers: {
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch executions');
  }
  
  return response.json();
}

/**
 * Trigger manual execution of a rule
 */
export async function runAutomation(id: string): Promise<{ id: string; status: string }> {
  const response = await fetch(`/api/automations/${id}/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to manual run automation');
  }
  
  return response.json();
}

/**
 * Delete an automation rule
 * Returns true if deletion was authorized (systemKey === null)
 * Returns false if deletion was refused (systemKey !== null)
 */
export async function deleteAutomation(id: string): Promise<{ success: boolean; reason?: string }> {
  const response = await fetch(`/api/automations/${id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (response.status === 403) {
    return { success: false, reason: 'System-managed rules cannot be deleted' };
  }
  
  if (response.status === 409) {
    return { success: false, reason: 'Rule is currently running' };
  }
  
  if (!response.ok) {
    throw new Error('Failed to delete automation rule');
  }
  
  return { success: true };
}

/**
 * Fetch automation alerts (failed + overdue rules)
 */
export async function fetchAutomationAlerts(): Promise<AutomationAlert[]> {
  const response = await fetch('/api/automations/alerts', {
    headers: {
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('Failed to fetch automation alerts');
  }
  
  return response.json();
}