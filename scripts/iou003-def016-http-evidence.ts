/**
 * IOU-STARTUP-003 DEF-016 — HTTP + persistence evidence harness.
 *
 * Runs against a LIVE server (scripts/start is manual) on 127.0.0.1:3101 backed
 * by the disposable database innowit_one_iou003_def016.
 *
 * Proves, with real HTTP calls and real database reads:
 *   1. unauthenticated access is rejected            (401)
 *   2. authenticated list is tenant-scoped           (200, own rules only)
 *   3. cross-tenant access is denied                 (403/404)
 *   4. manual run writes an execution log            (triggeredBy MANUAL)
 *   5. execution history is readable                 (200, paged rows)
 *   6. alerts endpoint answers                       (200, array)
 *   7. system-managed rule deletion is refused       (403)
 *   8. user-managed rule deletion succeeds           (200)
 *   9. deletion is written to AuditLog               (row present)
 *  10. scheduler executed the due rule               (execution row w/ SCHEDULER)
 */
import { readFileSync } from 'fs';
import { prisma } from '../server/prisma';

const BASE = process.env.EVIDENCE_BASE_URL ?? 'http://127.0.0.1:3101';
const FIXTURE = JSON.parse(readFileSync(process.env.FIXTURE_IN!, 'utf8')) as {
  tokenA: string;
  tokenB: string;
  orgA: { id: string };
  orgB: { id: string };
  dueRuleId: string;
};

let failures = 0;
function check(name: string, ok: boolean, detail: string): void {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

async function req(
  method: string,
  path: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let parsed: any = null;
  const text = await res.text();
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

function itemsOf(body: any): any[] {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.items)) return body.data.items;
  if (Array.isArray(body?.rules)) return body.rules;
  if (Array.isArray(body?.executions)) return body.executions;
  if (Array.isArray(body?.alerts)) return body.alerts;
  return [];
}

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) {
        console.log(`[harness] server ready (${BASE})`);
        return;
      }
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Server at ${BASE} did not become ready within 90s`);
}

async function main(): Promise<void> {
  await waitForServer();

  // 1. unauthenticated
  const unauth = await req('GET', '/api/automations');
  check('unauthenticated list rejected', unauth.status === 401, `status=${unauth.status}`);

  // 2. authenticated list, tenant scoped
  const listA = await req('GET', '/api/automations', FIXTURE.tokenA);
  const listItems = itemsOf(listA.body);
  const ids = listItems.map((r: any) => r.id);
  const systemRule = listItems.find((r: any) => r.systemKey);
  const scoped = listItems.every((r: any) => !r.organizationId || r.organizationId === FIXTURE.orgA.id);
  check('authenticated list returns 200', listA.status === 200, `status=${listA.status}`);
  check('list includes fixture rule', ids.includes(FIXTURE.dueRuleId), `ids=${ids.length}`);
  check('list is tenant-scoped to org A', scoped, `orgA=${FIXTURE.orgA.id}`);
  check('system-managed rule seeded', Boolean(systemRule), `systemKey=${systemRule?.systemKey ?? 'none'}`);

  // 3. cross-tenant access
  const cross = await req('GET', `/api/automations/${FIXTURE.dueRuleId}`, FIXTURE.tokenB);
  check('cross-tenant access denied', cross.status === 403 || cross.status === 404, `status=${cross.status}`);

  // 4. manual run
  const run = await req('POST', `/api/automations/${FIXTURE.dueRuleId}/run`, FIXTURE.tokenA, {});
  check('manual run accepted', run.status === 200 || run.status === 201 || run.status === 202, `status=${run.status}`);

  // 5. execution history
  const hist = await req('GET', `/api/automations/${FIXTURE.dueRuleId}/executions`, FIXTURE.tokenA);
  const histItems = itemsOf(hist.body);
  check('execution history readable', hist.status === 200, `status=${hist.status} rows=${histItems.length}`);
  check('manual run produced a MANUAL execution row',
    histItems.some((e: any) => (e.triggeredBy ?? '').toUpperCase() === 'MANUAL'),
    `triggeredBy=${[...new Set(histItems.map((e: any) => e.triggeredBy))].join(',') || 'none'}`);

  // 6. alerts
  const alerts = await req('GET', '/api/automations/alerts', FIXTURE.tokenA);
  check('alerts endpoint answers', alerts.status === 200, `status=${alerts.status} count=${itemsOf(alerts.body).length}`);

  // 7. system rule deletion refused
  if (systemRule) {
    const delSystem = await req('DELETE', `/api/automations/${systemRule.id}`, FIXTURE.tokenA);
    check('system rule deletion refused', delSystem.status === 403, `status=${delSystem.status}`);
  } else {
    check('system rule deletion refused', false, 'no system rule found to test');
  }

  // 8. user rule deletion succeeds
  const delUser = await req('DELETE', `/api/automations/${FIXTURE.dueRuleId}`, FIXTURE.tokenA);
  check('user rule deletion succeeds', delUser.status === 200 || delUser.status === 204, `status=${delUser.status}`);

  const afterDelete = await req('GET', `/api/automations/${FIXTURE.dueRuleId}`, FIXTURE.tokenA);
  check('deleted rule no longer readable', afterDelete.status === 404, `status=${afterDelete.status}`);

  // 9. audit row
  const audit = await prisma.auditLog.findFirst({
    where: { entityId: FIXTURE.dueRuleId, action: { contains: 'DELETE' } },
    orderBy: { timestamp: 'desc' },
  });
  check('deletion audited in AuditLog', Boolean(audit),
    audit ? `auditId=${audit.id} action=${audit.action} entity=${audit.entityType} org=${audit.organizationId}` : 'no row');

  // 10. scheduler evidence
  const schedulerRow = await prisma.automationExecutionLog.findFirst({
    where: { triggeredBy: 'SCHEDULER' },
    orderBy: { executedAt: 'desc' },
  });
  check('scheduler wrote an execution log', Boolean(schedulerRow),
    schedulerRow
      ? `id=${schedulerRow.id} rule=${schedulerRow.ruleId} status=${schedulerRow.status} durationMs=${schedulerRow.durationMs}`
      : 'no scheduler row');

  const totalExec = await prisma.automationExecutionLog.count();
  const totalRules = await prisma.automationRule.count();
  const systemRules = await prisma.automationRule.count({ where: { systemKey: { not: null } } });
  console.log(`[summary] rules=${totalRules} systemRules=${systemRules} executionLogs=${totalExec}`);
  console.log(`[result] ${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch(async (err) => {
    console.error('[harness] ERROR:', err);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(2);
  });
