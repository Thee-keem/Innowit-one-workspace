/**
 * DEF-010 — Tasks & Activities task-status toggle.
 *
 * These assertions are written against the *observable contract* of the toggle
 * path, not against the previous implementation:
 *
 *   1. pending -> completed and completed -> pending both go through
 *      `PUT /tasks/:id` (`apiClient.updateTask`) and never through the
 *      `completeTask` stub that returned `{ data: null }`.
 *   2. the CRM list is fetched within the server's `limit` cap and pages
 *      correctly, so a toggle always targets a real server task id.
 *   3. a bad/absent payload or id produces an actionable message, never
 *      `Cannot read properties of null (reading 'id')`.
 *   4. rapid repeated clicks collapse to one request per task.
 *   5. rejected updates roll back; a task the server reports as deleted is
 *      removed instead of resurrected.
 *   6. reloading from the server reflects the persisted status.
 *
 * Default run: DB-free, the API client is mocked.
 * Live run (real backend + isolated `innowit_one_gate_*` database): set
 *   CRM_TASK_IT=1 CRM_API_BASE=http://127.0.0.1:<port> CRM_API_TOKEN=<jwt>
 *   CRM_TASK_ID=<uuid> CRM_MISSING_TASK_ID=<uuid of a deleted task>
 * and the final `describe` block performs real HTTP calls.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  createTask: vi.fn(),
  getCustomers: vi.fn(),
  getDeals: vi.fn(),
  getTasks: vi.fn(),
}));

vi.mock('@/services/api/apiClient', () => ({ apiClient: mocks }));

import {
  toggleTaskOnServer,
  mapServerTask,
  fetchCrmStateFromServer,
  SERVER_PAGE_SIZE,
  applyTaskStatus,
  reconcileTaskRecord,
  restoreTaskRecord,
  removeTaskRecord,
  createInFlightGuard,
  describeTaskStatusError,
  isDeletedTaskError,
} from '@/modules/crm/store';
import type { TaskRecord } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TASK_A = '11111111-1111-4111-8111-111111111111';
const TASK_B = '22222222-2222-4222-8222-222222222222';
const SEED_TASK_ID = 'task_001';

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

function serverTask(id: string, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    title: 'Follow up with customer',
    description: 'Call back about the quotation',
    status,
    priority: 'HIGH',
    assignedToId: 'usr_1',
    assignedTo: { id: 'usr_1', fullName: 'Rep One' },
    dueAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    completedAt: status === 'COMPLETED' ? '2026-12-09T10:00:00.000Z' : null,
    ...extra,
  };
}

function localTask(overrides: Partial<TaskRecord> = {}): TaskRecord {
  return {
    id: TASK_A,
    title: 'Follow up with customer',
    priority: 'HIGH',
    status: 'PENDING',
    dueDate: '2026-12-01',
    assignedToId: 'usr_1',
    assignedToName: 'Rep One',
    createdAt: '2026-12-01',
    ...overrides,
  };
}

function apiError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}

beforeEach(() => {
  Object.values(mocks).forEach((fn) => fn.mockReset());
});

// ---------------------------------------------------------------------------
// 1. Toggle direction and endpoint
// ---------------------------------------------------------------------------

describe('toggleTaskOnServer (DEF-010)', () => {
  it('toggles pending -> completed through PUT /tasks/:id', async () => {
    mocks.updateTask.mockResolvedValue({ data: serverTask(TASK_A, 'COMPLETED') });

    const result = await toggleTaskOnServer(TASK_A, 'PENDING');

    expect(mocks.updateTask).toHaveBeenCalledTimes(1);
    expect(mocks.updateTask).toHaveBeenCalledWith(TASK_A, { status: 'COMPLETED' });
    expect(result.id).toBe(TASK_A);
    expect(result.status).toBe('COMPLETED');
    expect(result.completedAt).toBe('2026-12-09');
  });

  it('toggles completed -> pending through PUT /tasks/:id', async () => {
    mocks.updateTask.mockResolvedValue({ data: serverTask(TASK_A, 'PENDING') });

    const result = await toggleTaskOnServer(TASK_A, 'COMPLETED');

    expect(mocks.updateTask).toHaveBeenCalledWith(TASK_A, { status: 'PENDING' });
    expect(result.status).toBe('PENDING');
    expect(result.completedAt).toBeUndefined();
  });

  it('never calls the unsupported completeTask stub (its payload is { data: null })', async () => {
    mocks.updateTask.mockResolvedValue({ data: serverTask(TASK_A, 'COMPLETED') });

    await toggleTaskOnServer(TASK_A, 'PENDING');

    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it('propagates a rejected update so the caller can roll back', async () => {
    mocks.updateTask.mockRejectedValue(new Error('Server returned 500'));

    await expect(toggleTaskOnServer(TASK_A, 'PENDING')).rejects.toThrow('Server returned 500');
  });
});

// ---------------------------------------------------------------------------
// 2. Null / missing / invalid identity
// ---------------------------------------------------------------------------

describe('task identity failures (DEF-010)', () => {
  it('rejects an empty task id without calling the API', async () => {
    await expect(toggleTaskOnServer('', 'PENDING')).rejects.toThrow('Task id is required');
    await expect(toggleTaskOnServer('   ', 'PENDING')).rejects.toThrow('Task id is required');
    expect(mocks.updateTask).not.toHaveBeenCalled();
    expect(mocks.completeTask).not.toHaveBeenCalled();
  });

  it('refuses a local seed id instead of sending it to the server', async () => {
    const error = await toggleTaskOnServer(SEED_TASK_ID, 'PENDING').catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/not a server task id/i);
    expect((error as Error).message).toMatch(/placeholder/i);
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it('surfaces a clear error (not a null-property TypeError) for a null payload', async () => {
    mocks.updateTask.mockResolvedValue({ data: null });

    const error = await toggleTaskOnServer(TASK_A, 'PENDING').catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/invalid task payload/i);
    expect((error as Error).message).toMatch(/received null/);
    expect((error as Error).message).not.toMatch(/reading 'id'/);
  });

  it('surfaces a clear error for an undefined payload and for a payload without an id', async () => {
    mocks.updateTask.mockResolvedValue({});

    const undefinedPayload = await toggleTaskOnServer(TASK_A, 'PENDING').catch((e: Error) => e);
    expect((undefinedPayload as Error).message).toMatch(/received undefined/);

    mocks.updateTask.mockResolvedValue({ data: { title: 'no id here' } });
    const missingId = await toggleTaskOnServer(TASK_A, 'PENDING').catch((e: Error) => e);
    expect((missingId as Error).message).toMatch(/invalid task payload/i);
    expect((missingId as Error).message).not.toMatch(/reading 'id'/);
  });

  it('mapServerTask rejects payloads without a string id', () => {
    expect(() => mapServerTask({})).toThrow(/invalid task payload/i);
    expect(() => mapServerTask(null)).toThrow(/invalid task payload/i);
    expect(() => mapServerTask(undefined)).toThrow(/invalid task payload/i);
    expect(() => mapServerTask({ id: 42 })).toThrow(/invalid task payload/i);
  });
});

// ---------------------------------------------------------------------------
// 3. Server error mapping (400 / 403 / 404 / network)
// ---------------------------------------------------------------------------

describe('describeTaskStatusError (DEF-010)', () => {
  it('maps 400 to an invalid-update message and preserves the server text', () => {
    const message = describeTaskStatusError(
      apiError(400, 'VALIDATION_ERROR', 'Params validation failed'),
      SEED_TASK_ID
    );
    expect(message).toMatch(/invalid/i);
    expect(message).toContain('Params validation failed');
    expect(isDeletedTaskError(apiError(400, 'VALIDATION_ERROR', 'x'))).toBe(false);
  });

  it('maps 403 to a permission message', () => {
    const message = describeTaskStatusError(apiError(403, 'FORBIDDEN', 'Access denied'), TASK_A);
    expect(message).toMatch(/permission/i);
    expect(message).toContain('Access denied');
    expect(isDeletedTaskError(apiError(403, 'FORBIDDEN', 'Access denied'))).toBe(false);
  });

  it('maps 404 and TASK_NOT_FOUND to a deleted-task message', () => {
    const byStatus = describeTaskStatusError(apiError(404, 'NOT_FOUND', 'Task not found'), TASK_A);
    const byCode = describeTaskStatusError(
      apiError(500, 'TASK_NOT_FOUND', 'Task not found (it may have been deleted)'),
      TASK_A
    );

    expect(byStatus).toMatch(/no longer exists/i);
    expect(byStatus).toContain(TASK_A);
    expect(byCode).toMatch(/no longer exists/i);
    expect(isDeletedTaskError(apiError(404, 'NOT_FOUND', 'x'))).toBe(true);
    expect(isDeletedTaskError(apiError(500, 'TASK_NOT_FOUND', 'x'))).toBe(true);
  });

  it('maps an unreachable backend to a network message', () => {
    const message = describeTaskStatusError(
      apiError(0, 'NETWORK_UNREACHABLE', 'Failed to fetch /tasks'),
      TASK_A
    );
    expect(message).toMatch(/could not be reached/i);
  });
});

// ---------------------------------------------------------------------------
// 4. Rapid repeat clicks
// ---------------------------------------------------------------------------

describe('createInFlightGuard (DEF-010)', () => {
  it('collapses a rapid double click on the same task to one request', () => {
    const guard = createInFlightGuard();

    expect(guard.acquire(TASK_A)).toBe(true);
    expect(guard.acquire(TASK_A)).toBe(false);
    expect(guard.acquire(TASK_A)).toBe(false);
    expect(guard.size()).toBe(1);

    guard.release(TASK_A);
    expect(guard.acquire(TASK_A)).toBe(true);
    expect(guard.size()).toBe(1);
  });

  it('allows concurrent toggles of different tasks', () => {
    const guard = createInFlightGuard();

    expect(guard.acquire(TASK_A)).toBe(true);
    expect(guard.acquire(TASK_B)).toBe(true);
    expect(guard.size()).toBe(2);
  });

  it('rejects an empty id', () => {
    const guard = createInFlightGuard();
    expect(guard.acquire('')).toBe(false);
    expect(guard.acquire(undefined as unknown as string)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 5. Optimistic update, reconcile, rollback, delete
// ---------------------------------------------------------------------------

describe('task list transitions (DEF-010)', () => {
  it('applies the optimistic status and restores the exact previous record on rollback', () => {
    const tasks = [localTask(), localTask({ id: TASK_B, title: 'Second task' })];

    const optimistic = applyTaskStatus(tasks, TASK_A, 'COMPLETED', '2026-12-10 09:00');
    expect(optimistic[0].status).toBe('COMPLETED');
    expect(optimistic[0].completedAt).toBe('2026-12-10 09:00');
    expect(optimistic[1].status).toBe('PENDING');

    const rolledBack = restoreTaskRecord(optimistic, localTask({ status: 'PENDING' }));
    expect(rolledBack[0].status).toBe('PENDING');
    expect(rolledBack[0].completedAt).toBeUndefined();
    expect(rolledBack[1]).toBe(tasks[1]);
  });

  it('reconciles with the authoritative server record', () => {
    const tasks = applyTaskStatus([localTask()], TASK_A, 'COMPLETED', '2026-12-10 09:00');
    const reconciled = reconcileTaskRecord(
      tasks,
      mapServerTask(serverTask(TASK_A, 'COMPLETED', { title: 'Renamed on server' }))
    );

    expect(reconciled[0].status).toBe('COMPLETED');
    expect(reconciled[0].title).toBe('Renamed on server');
    expect(reconciled[0].completedAt).toBe('2026-12-09');
  });

  it('ignores a malformed server record instead of corrupting the list', () => {
    const tasks = [localTask()];
    const result = reconcileTaskRecord(tasks, { title: 'broken' } as unknown as TaskRecord);
    expect(result).toBe(tasks);
  });

  it('removes a task the server reports as deleted and does not resurrect it', () => {
    const tasks = [localTask(), localTask({ id: TASK_B })];
    const pruned = removeTaskRecord(tasks, TASK_A);

    expect(pruned.map((t) => t.id)).toEqual([TASK_B]);
    expect(restoreTaskRecord(pruned, localTask()).map((t) => t.id)).toEqual([TASK_B]);
  });

  it('skips null entries instead of dereferencing them', () => {
    const tasks = [null as unknown as TaskRecord, localTask()];

    expect(() => applyTaskStatus(tasks, TASK_A, 'COMPLETED')).not.toThrow();
    expect(() => reconcileTaskRecord(tasks, localTask())).not.toThrow();
    expect(() => restoreTaskRecord(tasks, localTask())).not.toThrow();
    expect(removeTaskRecord(tasks, TASK_A)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 6. List retrieval (the sync path that previously blocked every toggle)
// ---------------------------------------------------------------------------

describe('fetchCrmStateFromServer (DEF-010)', () => {
  it('requests pages within the server limit cap and maps every page', async () => {
    expect(SERVER_PAGE_SIZE).toBeLessThanOrEqual(100);

    mocks.getCustomers.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve({
        data: Array.from({ length: page < 3 ? SERVER_PAGE_SIZE : 50 }, (_, i) => ({
          id: uuid(page * 1000 + i),
          name: `Customer ${page}-${i}`,
        })),
        pagination: { page, limit: SERVER_PAGE_SIZE, total: 250, totalPages: 3 },
      })
    );
    mocks.getDeals.mockResolvedValue({ data: [], pagination: { totalPages: 0 } });
    mocks.getTasks.mockResolvedValue({
      data: [serverTask(TASK_A, 'COMPLETED')],
      pagination: { page: 1, totalPages: 1 },
    });

    const state = await fetchCrmStateFromServer();

    expect(mocks.getCustomers).toHaveBeenCalledTimes(3);
    expect(mocks.getCustomers.mock.calls.map((call) => call[0].page)).toEqual([1, 2, 3]);
    for (const [params] of mocks.getCustomers.mock.calls) {
      expect(params.limit).toBeLessThanOrEqual(100);
    }
    expect(state.customers).toHaveLength(250);
    expect(state.tasks?.[0].status).toBe('COMPLETED');
  });

  it('reload reflects the persisted server status (pending -> completed -> reload)', async () => {
    mocks.getCustomers.mockResolvedValue({ data: [], pagination: { totalPages: 0 } });
    mocks.getDeals.mockResolvedValue({ data: [], pagination: { totalPages: 0 } });

    mocks.getTasks.mockResolvedValue({
      data: [serverTask(TASK_A, 'PENDING')],
      pagination: { totalPages: 1 },
    });
    const before = await fetchCrmStateFromServer();
    expect(before.tasks?.[0].status).toBe('PENDING');

    mocks.updateTask.mockResolvedValue({ data: serverTask(TASK_A, 'COMPLETED') });
    await toggleTaskOnServer(TASK_A, before.tasks![0].status);
    expect(mocks.updateTask).toHaveBeenCalledWith(TASK_A, { status: 'COMPLETED' });

    mocks.getTasks.mockResolvedValue({
      data: [serverTask(TASK_A, 'COMPLETED')],
      pagination: { totalPages: 1 },
    });
    const after = await fetchCrmStateFromServer();
    expect(after.tasks?.[0].status).toBe('COMPLETED');

    mocks.updateTask.mockResolvedValue({ data: serverTask(TASK_A, 'PENDING') });
    await toggleTaskOnServer(TASK_A, after.tasks![0].status);
    expect(mocks.updateTask).toHaveBeenLastCalledWith(TASK_A, { status: 'PENDING' });

    mocks.getTasks.mockResolvedValue({
      data: [serverTask(TASK_A, 'PENDING')],
      pagination: { totalPages: 1 },
    });
    const reopened = await fetchCrmStateFromServer();
    expect(reopened.tasks?.[0].status).toBe('PENDING');
  });

  it('reports which list failed, with the underlying cause', async () => {
    mocks.getCustomers.mockRejectedValue(apiError(400, 'VALIDATION_ERROR', 'Query validation failed'));

    await expect(fetchCrmStateFromServer()).rejects.toThrow(
      'Failed to load customers from server: Query validation failed'
    );
  });
});

// ---------------------------------------------------------------------------
// 7. Live integration (opt-in: real backend + isolated innowit_one_gate_* DB)
// ---------------------------------------------------------------------------

const LIVE_BASE = process.env.CRM_TASK_IT === '1' ? process.env.CRM_API_BASE || '' : '';
const LIVE_TOKEN = process.env.CRM_TASK_IT === '1' ? process.env.CRM_API_TOKEN || '' : '';
const LIVE_TASK_ID = process.env.CRM_TASK_ID || '';
const LIVE_MISSING_TASK_ID = process.env.CRM_MISSING_TASK_ID || '';
const describeLive = LIVE_BASE && LIVE_TOKEN ? describe : describe.skip;

describeLive('live backend round-trip (DEF-010)', () => {
  const call = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${LIVE_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${LIVE_TOKEN}`,
        ...(init.headers || {}),
      },
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, body };
  };

  it('rejects the legacy limit=500 list request (the old sync request)', async () => {
    const oversize = await call('/tasks?limit=500');
    expect(oversize.status).toBe(400);
  });

  it('lists tasks within the cap and persists a completed status after reload', async () => {
    const list = await call(`/tasks?limit=${SERVER_PAGE_SIZE}`);
    expect(list.status).toBe(200);

    const completed = await call(`/tasks/${LIVE_TASK_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    expect(completed.status).toBe(200);
    expect(mapServerTask(completed.body.data).status).toBe('COMPLETED');

    const reloaded = await call(`/tasks?limit=${SERVER_PAGE_SIZE}`);
    const persisted = reloaded.body.data.find((t: any) => t.id === LIVE_TASK_ID);
    expect(persisted.status).toBe('COMPLETED');

    const reopened = await call(`/tasks/${LIVE_TASK_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'PENDING' }),
    });
    expect(reopened.status).toBe(200);
    expect(mapServerTask(reopened.body.data).status).toBe('PENDING');
  });

  it('returns 404 (mapped to a deleted-task message) for a task deleted between load and toggle', async () => {
    const response = await call(`/tasks/${LIVE_MISSING_TASK_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });

    expect(response.status).toBe(404);
    expect(isDeletedTaskError(apiError(response.status, response.body?.code, response.body?.error))).toBe(
      true
    );
  });

  it('returns 400 for an invalid task id', async () => {
    const response = await call(`/tasks/${SEED_TASK_ID}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });

    expect(response.status).toBe(400);
    expect(describeTaskStatusError(apiError(400, 'VALIDATION_ERROR', response.body?.error), SEED_TASK_ID)).toMatch(
      /invalid/i
    );
  });
});
