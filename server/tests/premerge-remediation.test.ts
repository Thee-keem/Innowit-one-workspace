import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiClient, ApiError, UnsupportedOperationError } from '../../src/services/api/apiClient';
import { setAccessToken, clearAuth } from '../../src/utils/auth';

describe('PREMERGE-003 & PREMERGE-004: apiClient remediation contracts', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAccessToken('test-jwt-token');
  });

  afterEach(() => {
    clearAuth();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('PREMERGE-003: toggleWorkflowRule sends PUT /crm/premium/workflows/rules/:id with { isActive }', async () => {
    const mockRule = { id: 'rule-123', isActive: false };
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: mockRule }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const result = await apiClient.toggleWorkflowRule('rule-123', false);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/crm\/premium\/workflows\/rules\/rule-123$/);
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify({ isActive: false }));
    expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer test-jwt-token');
    expect(result).toEqual({ data: mockRule });
  });

  it('PREMERGE-004: matchStatementLine throws explicit UnsupportedOperationError instead of silent null', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    await expect(apiClient.matchStatementLine('stmt-1', { paymentId: 'pay-1' })).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof UnsupportedOperationError &&
        err instanceof ApiError &&
        err.status === 501 &&
        err.code === 'UNSUPPORTED_OPERATION' &&
        err.message.includes('autoMatchReconciliation')
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('PREMERGE-004: unmatchStatementLine throws explicit UnsupportedOperationError instead of silent null', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    await expect(apiClient.unmatchStatementLine('stmt-1')).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof UnsupportedOperationError &&
        err instanceof ApiError &&
        err.status === 501 &&
        err.code === 'UNSUPPORTED_OPERATION' &&
        err.message.toLowerCase().includes('not supported')
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('PREMERGE-004: initiateMpesaStk throws explicit UnsupportedOperationError and never simulates payment', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    await expect(
      apiClient.initiateMpesaStk({ phone: '254712345678', amount: '1000', invoiceId: 'inv-1' })
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof UnsupportedOperationError &&
        err instanceof ApiError &&
        err.status === 501 &&
        err.code === 'UNSUPPORTED_OPERATION' &&
        err.message.toLowerCase().includes('callback')
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
