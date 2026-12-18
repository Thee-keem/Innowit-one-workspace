import {
  CustomerRecord,
  CustomerContact,
  DealRecord,
  TaskRecord,
  SalesRepRecord,
  ActivityLogRecord,
} from '@/types';
import {
  SEED_CUSTOMERS,
  SEED_CONTACTS,
  SEED_DEALS,
  SEED_TASKS,
  SEED_SALES_REPS,
  SEED_ACTIVITY_LOGS,
} from '@/data/crmSeed';
import { apiClient } from '@/services/api/apiClient';

// ============================================================================
// STORAGE KEYS — Only for non-authoritative UI preferences
// ============================================================================

const UI_PREFS_KEY = 'innowit_crm_ui_prefs_v1';

export interface CrmUiPrefs {
  activeTab?: string;
  customerFilters?: Record<string, any>;
  dealFilters?: Record<string, any>;
  taskFilters?: Record<string, any>;
  columnLayouts?: Record<string, string[]>;
  lastViewedCustomerId?: string;
  lastViewedDealId?: string;
}

export interface CrmState {
  customers: CustomerRecord[];
  contacts: CustomerContact[];
  deals: DealRecord[];
  tasks: TaskRecord[];
  salesReps: SalesRepRecord[];
  activityLogs: ActivityLogRecord[];
  isServerSynced: boolean;
  // Mutation tracking for optimistic UI with rollback
  pendingMutations: Map<string, { type: string; previousState: any; timestamp: number }>;
}

export function mapServerCustomer(c: any): CustomerRecord {
  return {
    id: c.id,
    customerCode: c.customerCode,
    name: c.name,
    companyName: c.companyName || undefined,
    kraPin: c.kraPin || '',
    email: c.email || '',
    phone: c.phone || '',
    city: c.billingAddress || 'Nairobi',
    billingAddress: c.billingAddress,
    creditLimitKes: Number(c.creditLimit || 0),
    paymentTermsDays: c.paymentTermsDays || 30,
    totalRevenueKes: Number(c.totalRevenueKes || 0),
    outstandingBalanceKes: Number(c.outstandingBalanceKes || 0),
    status: c.lifecycle === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    businessType: c.type || 'CORPORATE',
    lifecycle: c.lifecycle || 'LEAD',
    leadSource: c.leadSource,
    createdAt: c.createdAt ? new Date(c.createdAt).toISOString().slice(0, 10) : undefined,
  };
}

export function mapServerDeal(d: any): DealRecord {
  const isWon = d.closeOutcome === 'WON' || d.stage === 'CLOSED_WON';
  const isLost = d.closeOutcome === 'LOST' || d.stage === 'CLOSED_LOST';
  let stage = d.stage;
  if (d.stage === 'CLOSED') {
    stage = isWon ? 'CLOSED_WON' : 'CLOSED_LOST';
  }

  return {
    id: d.id,
    customerId: d.customerId,
    customerName: d.customer?.name || 'Unknown Client',
    customerPin: d.customer?.kraPin,
    assignedToId: d.assignedToId,
    assignedToName: d.assignedTo?.fullName || 'Assigned Rep',
    assignedToAvatar: '',
    title: d.title,
    value: Number(d.value || 0),
    currency: d.currency || 'KES',
    stage,
    closeOutcome: d.closeOutcome || undefined,
    winProbability: d.winProbability ?? 20,
    expectedCloseDate: d.expectedCloseDate ? d.expectedCloseDate.slice(0, 10) : '',
    lostReason: d.lostReason || undefined,
    lostNotes: d.lostNotes || undefined,
    version: d.version ?? 1,
    createdAt: d.createdAt ? d.createdAt.slice(0, 10) : '',
    updatedAt: d.updatedAt ? d.updatedAt.slice(0, 10) : '',
    notes: d.source || undefined,
  };
}

/**
 * DEF-010: describes whatever the server actually returned so a bad payload
 * produces an actionable message instead of `Cannot read properties of null
 * (reading 'id')`.
 */
function describePayload(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

export function mapServerTask(t: any): TaskRecord {
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || t.id.length === 0) {
    throw new Error(
      `Server returned an invalid task payload (expected an object with a string id, received ${describePayload(t)})`
    );
  }
  return {
    id: t.id,
    title: t.title,
    description: t.description || undefined,
    priority: t.priority || 'MEDIUM',
    status: t.status === 'COMPLETED' ? 'COMPLETED' : (t.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PENDING'),
    dueDate: t.dueAt ? t.dueAt.slice(0, 10) : (t.dueDate ? t.dueDate.slice(0, 10) : ''),
    assignedToId: t.assignedToId,
    assignedToName: t.assignedTo?.fullName || 'Assigned User',
    customerId: t.customerId || undefined,
    customerName: t.customer?.name || undefined,
    dealId: t.dealId || undefined,
    dealTitle: t.deal?.title || undefined,
    completedAt: t.completedAt ? t.completedAt.slice(0, 10) : undefined,
    createdAt: t.createdAt ? t.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
  };
}

// ============================================================================
// UI PREFERENCES (Non-authoritative, safe for localStorage)
// ============================================================================

export function loadUiPrefs(): CrmUiPrefs {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(UI_PREFS_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    }
  } catch (err) {
    console.warn('Failed to load CRM UI prefs from localStorage:', err);
  }
  return {};
}

export function saveUiPrefs(prefs: CrmUiPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.warn('Failed to save CRM UI prefs to localStorage:', err);
  }
}

// ============================================================================
// SERVER SYNC — Authoritative source of truth
// ============================================================================

// DEF-010: every list endpoint caps `limit` at 100 (`server/routes/*.ts`
// listQuerySchema uses `.max(100)`). The CRM used to request `limit: 500`, which
// the server rejected with HTTP 400, so the whole sync threw and the UI silently
// stayed on local seed data (`task_001`, `cust_safaricom`, ...). Mutations then
// targeted those non-UUID seed ids and always failed. Page within the cap instead.
export const SERVER_PAGE_SIZE = 100;
const MAX_SERVER_PAGES = 50;

interface PagedResponse<T> {
  data?: T[];
  pagination?: { page?: number; totalPages?: number; total?: number };
}

function errorDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return message ? `: ${message}` : '';
}

async function fetchAllServerPages<T>(
  fetchPage: (page: number, limit: number) => Promise<PagedResponse<T>>
): Promise<T[]> {
  const items: T[] = [];

  for (let page = 1; page <= MAX_SERVER_PAGES; page += 1) {
    const response = await fetchPage(page, SERVER_PAGE_SIZE);
    const batch = Array.isArray(response?.data) ? (response.data as T[]) : [];
    items.push(...batch);

    const reportedTotalPages = Number(response?.pagination?.totalPages);
    if (Number.isFinite(reportedTotalPages) && reportedTotalPages > 0) {
      if (page >= reportedTotalPages) break;
      continue;
    }

    // No usable pagination metadata: stop on the first short page.
    if (batch.length < SERVER_PAGE_SIZE) break;
  }

  return items;
}

export async function fetchCrmStateFromServer(): Promise<Partial<CrmState>> {
  const result: Partial<CrmState> = {};

  try {
    const customers = await fetchAllServerPages((page, limit) =>
      apiClient.getCustomers({ page, limit })
    );
    result.customers = customers.map(mapServerCustomer);
  } catch (e) {
    console.error('Failed to load customers from server:', e);
    throw new Error(`Failed to load customers from server${errorDetail(e)}`);
  }

  try {
    const deals = await fetchAllServerPages((page, limit) =>
      apiClient.getDeals({ page, limit })
    );
    result.deals = deals.map(mapServerDeal);
  } catch (e) {
    console.error('Failed to load deals from server:', e);
    throw new Error(`Failed to load deals from server${errorDetail(e)}`);
  }

  try {
    const tasks = await fetchAllServerPages((page, limit) =>
      apiClient.getTasks({ page, limit })
    );
    result.tasks = tasks.map(mapServerTask);
  } catch (e) {
    console.error('Failed to load tasks from server:', e);
    throw new Error(`Failed to load tasks from server${errorDetail(e)}`);
  }

  return result;
}

// ============================================================================
// MUTATIONS — Server is authoritative; optimistic updates with rollback
// ============================================================================

export async function createCustomerOnServer(newCust: CustomerRecord): Promise<CustomerRecord> {
  const payload = {
    customerCode: newCust.customerCode || `CUST-${Date.now().toString().slice(-4)}`,
    name: newCust.name,
    companyName: newCust.companyName,
    kraPin: newCust.kraPin || undefined,
    email: newCust.email || undefined,
    phone: newCust.phone || undefined,
    billingAddress: newCust.billingAddress || newCust.city,
    creditLimit: newCust.creditLimitKes || 0,
    paymentTermsDays: newCust.paymentTermsDays || 30,
    lifecycle: newCust.lifecycle || 'LEAD',
    type: newCust.businessType || 'CORPORATE',
    leadSource: newCust.leadSource,
  };

  const res = await apiClient.createCustomer(payload);
  return mapServerCustomer(res.data);
}

export async function createDealOnServer(newDeal: DealRecord): Promise<DealRecord> {
  let serverStage: any = newDeal.stage;
  let closeOutcome: 'WON' | 'LOST' | undefined = undefined;
  if (newDeal.stage === 'CLOSED_WON') {
    serverStage = 'CLOSED';
    closeOutcome = 'WON';
  } else if (newDeal.stage === 'CLOSED_LOST') {
    serverStage = 'CLOSED';
    closeOutcome = 'LOST';
  }

  const payload = {
    customerId: newDeal.customerId,
    assignedToId: newDeal.assignedToId,
    title: newDeal.title,
    value: newDeal.value,
    currency: newDeal.currency,
    stage: serverStage,
    closeOutcome,
    winProbability: newDeal.winProbability,
    expectedCloseDate: newDeal.expectedCloseDate ? `${newDeal.expectedCloseDate}T00:00:00.000Z` : undefined,
    source: newDeal.notes,
  };

  const res = await apiClient.createDeal(payload);
  return mapServerDeal(res.data);
}

export async function updateDealStageOnServer(
  dealId: string,
  newStage: string,
  lostReason?: string,
  lostNotes?: string,
  version?: number
): Promise<DealRecord> {
  let stage = newStage;
  let closeOutcome: 'WON' | 'LOST' | undefined = undefined;
  if (newStage === 'CLOSED_WON') {
    stage = 'CLOSED';
    closeOutcome = 'WON';
  } else if (newStage === 'CLOSED_LOST') {
    stage = 'CLOSED';
    closeOutcome = 'LOST';
  }

  const res = await apiClient.moveDealStage(dealId, {
    stage,
    closeOutcome,
    lostReason,
    lostNotes,
    version,
  });

  return mapServerDeal(res.data);
}

export async function createTaskOnServer(newTask: TaskRecord): Promise<TaskRecord> {
  const payload = {
    title: newTask.title,
    description: newTask.description,
    priority: newTask.priority,
    dueAt: newTask.dueDate ? `${newTask.dueDate}T00:00:00.000Z` : undefined,
    assignedToId: newTask.assignedToId,
    customerId: newTask.customerId,
    dealId: newTask.dealId,
  };

  const res = await apiClient.createTask(payload);
  return mapServerTask(res?.data);
}

// ============================================================================
// TASK STATUS TOGGLE (DEF-010)
// ============================================================================

/** Server task ids are UUIDs (`Task.id @default(uuid())`, `z.string().uuid()`). */
const SERVER_TASK_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isServerTaskId(taskId: unknown): taskId is string {
  return typeof taskId === 'string' && SERVER_TASK_ID_PATTERN.test(taskId);
}

/**
 * Maps a failed `updateTask` call onto a message the user can act on. The raw
 * server message is preserved, never hidden.
 */
export function describeTaskStatusError(error: unknown, taskId: string): string {
  const status = Number((error as any)?.status);
  const code = String((error as any)?.code || '');
  const raw =
    error instanceof Error && error.message
      ? error.message
      : typeof error === 'string' && error
      ? error
      : 'Unknown server error';

  if (status === 404 || code === 'NOT_FOUND' || code === 'TASK_NOT_FOUND') {
    return `task ${taskId} no longer exists on the server (it may have been deleted elsewhere). It was removed from this list.`;
  }
  if (status === 403 || code === 'FORBIDDEN') {
    return `you do not have permission to change task ${taskId}. Server said: ${raw}`;
  }
  if (status === 400 || code === 'VALIDATION_ERROR') {
    return `the server rejected the update for task ${taskId} as invalid: ${raw}`;
  }
  if (code === 'NETWORK_UNREACHABLE') {
    return `the server could not be reached while updating task ${taskId}: ${raw}`;
  }
  return raw;
}

/** A deleted task disappears from the list instead of being resurrected by a rollback. */
export function isDeletedTaskError(error: unknown): boolean {
  const status = Number((error as any)?.status);
  const code = String((error as any)?.code || '');
  return status === 404 || code === 'NOT_FOUND' || code === 'TASK_NOT_FOUND';
}

/**
 * De-duplicates rapid clicks per task id. `acquire` returns false while a
 * request for the same task is still in flight, so a double click can never
 * produce two racing updates with contradictory statuses.
 */
export interface InFlightGuard {
  acquire(taskId: string): boolean;
  release(taskId: string): void;
  isBusy(taskId: string): boolean;
  size(): number;
}

export function createInFlightGuard(): InFlightGuard {
  const active = new Set<string>();
  return {
    acquire(taskId: string): boolean {
      if (!taskId || active.has(taskId)) return false;
      active.add(taskId);
      return true;
    },
    release(taskId: string): void {
      active.delete(taskId);
    },
    isBusy(taskId: string): boolean {
      return active.has(taskId);
    },
    size(): number {
      return active.size;
    },
  };
}

/** Optimistic list update. Null entries are skipped instead of dereferenced. */
export function applyTaskStatus(
  tasks: TaskRecord[],
  taskId: string,
  status: TaskRecord['status'],
  completedAt?: string
): TaskRecord[] {
  return tasks.map((task) => {
    if (!task || task.id !== taskId) return task;
    return {
      ...task,
      status,
      completedAt: status === 'COMPLETED' ? completedAt ?? task.completedAt : undefined,
    };
  });
}

/** Reconcile a task with the authoritative server record. */
export function reconcileTaskRecord(tasks: TaskRecord[], updated: TaskRecord): TaskRecord[] {
  if (!updated || !isServerTaskId(updated.id)) return tasks;
  return tasks.map((task) => (task && task.id === updated.id ? { ...task, ...updated } : task));
}

/** Restore the pre-toggle snapshot after a rejected update. */
export function restoreTaskRecord(tasks: TaskRecord[], previous: TaskRecord): TaskRecord[] {
  if (!previous || !previous.id) return tasks;
  return tasks.map((task) => (task && task.id === previous.id ? previous : task));
}

/** Drop a task the server reports as gone. */
export function removeTaskRecord(tasks: TaskRecord[], taskId: string): TaskRecord[] {
  return tasks.filter((task) => !!task && task.id !== taskId);
}

export async function toggleTaskOnServer(taskId: string, currentStatus: string): Promise<TaskRecord> {
  if (typeof taskId !== 'string' || taskId.trim().length === 0) {
    throw new Error('Task id is required');
  }
  if (!isServerTaskId(taskId)) {
    throw new Error(
      `Task id "${taskId}" is not a server task id. The task list is still showing local placeholder data; reload once the CRM server sync succeeds.`
    );
  }
  // The server has no /tasks/:id/complete endpoint; a status change is a
  // normal update. This keeps a single code path for both directions.
  const nextStatus = currentStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
  const res = await apiClient.updateTask(taskId, { status: nextStatus });
  return mapServerTask(res?.data);
}

export async function updateCustomerOnServer(customerId: string, updates: Partial<CustomerRecord>): Promise<CustomerRecord> {
  const payload = {
    name: updates.name,
    companyName: updates.companyName,
    kraPin: updates.kraPin,
    email: updates.email,
    phone: updates.phone,
    billingAddress: updates.billingAddress,
    creditLimit: updates.creditLimitKes,
    paymentTermsDays: updates.paymentTermsDays,
    lifecycle: updates.lifecycle,
    type: updates.businessType,
    leadSource: updates.leadSource,
  };

  const res = await apiClient.updateCustomer(customerId, payload);
  return mapServerCustomer(res.data);
}

export async function archiveCustomerOnServer(customerId: string): Promise<void> {
  await apiClient.archiveCustomer(customerId);
}

export async function createContactOnServer(contact: CustomerContact): Promise<CustomerContact> {
  const res = await apiClient.createContact(contact.customerId, contact);
  return res.data;
}

export async function updateContactOnServer(customerId: string, contactId: string, updates: Partial<CustomerContact>): Promise<CustomerContact> {
  const res = await apiClient.updateContact(customerId, contactId, updates);
  return res.data;
}