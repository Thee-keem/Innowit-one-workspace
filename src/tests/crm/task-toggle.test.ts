/**
 * DEF-010 — Tasks & Activities task-status toggle.
 *
 * Covers the three required cases from IOU-STARTUP-002:
 *   1. a valid task toggles successfully through PUT /tasks/:id,
 *   2. a missing/null task identity fails safely (no null-property TypeError),
 *   3. a failed API response rejects so the UI can roll back.
 *
 * DB-free: the API client is mocked, no server is started.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const updateTask = vi.fn();

vi.mock('@/services/api/apiClient', () => ({
  apiClient: {
    updateTask: (...args: unknown[]) => updateTask(...args),
    completeTask: vi.fn(),
    createTask: vi.fn(),
  },
}));

import { toggleTaskOnServer, mapServerTask } from '@/modules/crm/store';

describe('toggleTaskOnServer (DEF-010)', () => {
  beforeEach(() => {
    updateTask.mockReset();
  });

  it('toggles a valid task through updateTask and maps the response', async () => {
    updateTask.mockResolvedValue({
      data: {
        id: 'task_123',
        title: 'Follow up with customer',
        status: 'COMPLETED',
        priority: 'HIGH',
        assignedToId: 'usr_1',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    });

    const result = await toggleTaskOnServer('task_123', 'PENDING');

    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(updateTask).toHaveBeenCalledWith('task_123', { status: 'COMPLETED' });
    expect(result.id).toBe('task_123');
    expect(result.status).toBe('COMPLETED');
  });

  it('rejects a missing task id without calling the API', async () => {
    await expect(toggleTaskOnServer('', 'PENDING')).rejects.toThrow('Task id is required');
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('surfaces a clear error (not a null-property TypeError) for a null payload', async () => {
    updateTask.mockResolvedValue({ data: null });

    const error = await toggleTaskOnServer('task_456', 'PENDING').catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/invalid task payload/i);
    expect((error as Error).message).not.toMatch(/reading 'id'/);
  });

  it('propagates a failed API response so the caller can roll back', async () => {
    updateTask.mockRejectedValue(new Error('Server returned 500'));

    await expect(toggleTaskOnServer('task_789', 'COMPLETED')).rejects.toThrow('Server returned 500');
  });

  it('mapServerTask rejects payloads without an id', () => {
    expect(() => mapServerTask({})).toThrow(/invalid task payload/i);
    expect(() => mapServerTask(null)).toThrow(/invalid task payload/i);
  });
});
