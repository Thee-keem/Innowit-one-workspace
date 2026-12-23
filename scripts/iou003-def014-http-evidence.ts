/**
 * IOU-STARTUP-003 DEF-014 — live HTTP evidence for the ERP / Attendance routes.
 *
 * Requires a server already running on EVIDENCE_BASE_URL backed by the
 * disposable database innowit_one_iou003_def014.
 *
 * The matrix is the exact one recorded in the inherited (Antigravity) DEF-014
 * artifact, so the before/after comparison is like-for-like:
 *
 *   GET /api/inventory/movements?page=1&limit=50      WAS 500  -> must now be 200
 *   GET /api/purchase-orders?page=1&limit=50          WAS 500  -> must now be 200
 *   GET /api/sales/orders?page=1&limit=50             WAS 500  -> must now be 200
 *   GET /api/attendance?startDate=..&endDate=..&limit=1  WAS 200 -> must stay 200
 *   GET /api/products?page=1&limit=100                WAS 200 -> must stay 200
 *   GET /api/warehouses?page=1&limit=50               WAS 200 -> must stay 200
 *   GET /api/inventory/stock-levels?page=1&limit=100   WAS 200 -> must stay 200
 *   GET /api/suppliers?page=1&limit=50                WAS 200 -> must stay 200
 *   GET /api/procurement/grns                         WAS 200 -> must stay 200
 *   GET /api/employees?limit=200                      400  OPEN / DEFERRED (must NOT be "fixed")
 *   GET /api/attendance?status=&page=1&limit=20       400  OPEN / DEFERRED (must NOT be "fixed")
 */
import { readFileSync } from 'fs';

const BASE = process.env.EVIDENCE_BASE_URL ?? 'http://127.0.0.1:3102';
const FIXTURE = JSON.parse(readFileSync(process.env.FIXTURE_IN!, 'utf8')) as { token: string };

let failures = 0;

function check(name: string, ok: boolean, detail: string): void {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

type Probe = {
  label: string;
  path: string;
  expect: number;
  note: string;
};

const probes: Probe[] = [
  { label: 'Inventory movements', path: '/api/inventory/movements?page=1&limit=50', expect: 200, note: 'was 500 (DATABASE_ERROR)' },
  { label: 'Purchase orders', path: '/api/purchase-orders?page=1&limit=50', expect: 200, note: 'was 500 (PurchaseOrder.status missing)' },
  { label: 'Sales orders', path: '/api/sales/orders?page=1&limit=50', expect: 200, note: 'was 500 (SalesOrder.expectedDate missing)' },
  { label: 'Attendance', path: '/api/attendance?startDate=2026-12-13&endDate=2026-12-13&limit=1', expect: 200, note: 'regression guard' },
  { label: 'Products', path: '/api/products?page=1&limit=100', expect: 200, note: 'regression guard' },
  { label: 'Warehouses', path: '/api/warehouses?page=1&limit=50', expect: 200, note: 'regression guard' },
  { label: 'Stock levels', path: '/api/inventory/stock-levels?page=1&limit=100', expect: 200, note: 'regression guard' },
  { label: 'Suppliers', path: '/api/suppliers?page=1&limit=50', expect: 200, note: 'regression guard' },
  { label: 'GRNs', path: '/api/procurement/grns', expect: 200, note: 'regression guard' },
  { label: 'Employees limit=200', path: '/api/employees?limit=200', expect: 400, note: 'OPEN / DEFERRED / NOT WAIVED - must stay 400' },
  { label: 'Attendance empty status', path: '/api/attendance?status=&page=1&limit=20', expect: 400, note: 'OPEN / DEFERRED / NOT WAIVED - must stay 400' },
];

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.status < 500) {
        console.log(`[harness] server ready (${BASE})`);
        return;
      }
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Server at ${BASE} did not become ready within 120s`);
}

async function main(): Promise<void> {
  await waitForServer();

  // Unauthenticated probe first: proves the routes are actually auth-gated and
  // that a 200 below is a real authenticated answer, not an open endpoint.
  const unauth = await fetch(`${BASE}/api/purchase-orders?page=1&limit=50`);
  check('unauthenticated purchase-orders rejected', unauth.status === 401, `status=${unauth.status}`);

  for (const p of probes) {
    const res = await fetch(`${BASE}${p.path}`, {
      headers: { Authorization: `Bearer ${FIXTURE.token}` },
    });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text.slice(0, 200);
    }

    const ok = res.status === p.expect;
    let shape = '';
    if (ok && res.status === 200) {
      const arr = Array.isArray(body) ? body
        : Array.isArray(body?.data) ? body.data
        : Array.isArray(body?.data?.data) ? body.data.data
        : null;
      shape = arr ? `items=${arr.length}` : `keys=${Object.keys(body ?? {}).join(',')}`;
    } else if (!ok) {
      shape = `body=${JSON.stringify(body).slice(0, 300)}`;
    }

    check(
      `${p.label} ${res.status === p.expect ? '==' : '!='} ${p.expect}`,
      ok,
      `status=${res.status} ${shape} | ${p.note}`
    );
  }

  console.log(`[result] ${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
}

main()
  .then(() => process.exit(failures === 0 ? 0 : 1))
  .catch((err) => {
    console.error('[harness] ERROR:', err);
    process.exit(2);
  });
