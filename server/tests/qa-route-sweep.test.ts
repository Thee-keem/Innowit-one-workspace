import { describe, it, expect } from 'vitest';
import {
  SWEEP_PATHS,
  SWEEP_VIEWPORTS,
  isSafeDatabaseUrl,
  validateSweepIntegrity,
} from '../../scripts/qa-route-sweep.mjs';

function makeValidResults() {
  const routes = [];
  for (const vp of SWEEP_VIEWPORTS) {
    for (const p of SWEEP_PATHS) {
      routes.push({
        path: p,
        viewport: vp.name,
        networkInstrumented: true,
        apiCalls: p.startsWith('/accounting/') ? 2 : 1,
        apiFailures: [],
        initialRateLimits: [],
        retries: [],
        consoleErrors: [],
        pageErrors: [],
        errorTextPresent: false,
      });
    }
  }
  return {
    startedAt: '2026-12-06T00:00:00.000Z',
    finishedAt: '2026-12-06T00:01:00.000Z',
    databaseTarget: 'innowit_one_phase5_test',
    routes,
    defects: {},
  };
}

describe('PREMERGE-002: QA route sweep integrity & DB safety', () => {
  it('defines 33 paths x 3 viewports = 99 cases including 10 accounting paths', () => {
    expect(SWEEP_PATHS).toHaveLength(33);
    expect(SWEEP_VIEWPORTS).toHaveLength(3);
    expect(SWEEP_PATHS.filter((p) => p.startsWith('/accounting/'))).toHaveLength(10);
  });

  it('fails closed on production database innowit_one', () => {
    expect(isSafeDatabaseUrl('postgresql://postgres:postgres@localhost:5432/innowit_one?schema=public').safe).toBe(false);
    expect(isSafeDatabaseUrl('postgresql://postgres:postgres@localhost:5432/innowit_one_phase5_test?schema=public')).toEqual({
      safe: true,
      dbName: 'innowit_one_phase5_test',
    });
  });

  it('passes integrity validation when all 99 cases are instrumented with 0 failures', () => {
    const res = validateSweepIntegrity(makeValidResults());
    expect(res.ok).toBe(true);
    expect(res.integrityValid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('fails closed when apiCalls is 0 across all routes or on an accounting route', () => {
    const zeroAll = makeValidResults();
    zeroAll.routes.forEach((r) => { r.apiCalls = 0; });
    const resAll = validateSweepIntegrity(zeroAll);
    expect(resAll.ok).toBe(false);
    expect(resAll.integrityValid).toBe(false);
    expect(resAll.errors.some((e) => e.includes('Accounting route recorded apiCalls=0'))).toBe(true);
  });

  it('fails closed when 429 or API failures are recorded with an empty defects map', () => {
    const hidden429 = makeValidResults();
    hidden429.routes[7].initialRateLimits.push({ url: '/api/accounts', method: 'GET', status: 429 });
    const res = validateSweepIntegrity(hidden429);
    expect(res.ok).toBe(false);
    expect(res.integrityValid).toBe(false);
    expect(res.errors.some((e) => e.includes('defects map is empty'))).toBe(true);
  });

  it('fails closed when route count is incomplete (< 99)', () => {
    const partial = makeValidResults();
    partial.routes.pop();
    const res = validateSweepIntegrity(partial);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('Expected 99 route cases'))).toBe(true);
  });
});
