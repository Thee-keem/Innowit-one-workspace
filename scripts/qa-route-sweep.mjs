/**
 * Repeatable Route & Viewport QA Sweep (PREMERGE-002)
 *
 * Exercises all 33 application paths across 3 viewport configurations (99 cases)
 * using playwright-core, capturing real browser API requests/responses,
 * console/page errors, visible UI error states, and Accounting/Finance screenshots.
 *
 * Usage:
 *   node scripts/qa-route-sweep.mjs
 *
 * Environment variables:
 *   DATABASE_URL           Isolated test DB URL (refuses production `innowit_one`)
 *   QA_OUTPUT_DIR          Output directory (default: docs/qa-evidence/round3)
 *   QA_APP_URL             Existing frontend URL (if omitted, spawns vite preview)
 *   QA_API_URL             Existing backend URL (if omitted, spawns server/index.ts)
 *   QA_ADMIN_EMAIL         Login email (default: admin@innowit.ke)
 *   QA_ADMIN_PASSWORD      Login password (default: DemoUser#2026)
 *   QA_CAPTURE_ALL         Set to "1" to capture screenshots for all 33x3 cases
 */

import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const PATH_LABELS = {
  '/collaboration': 'Channels & Chat',
  '/collaboration/notes': 'Notes & Living Docs',
  '/collaboration/files': 'Workspace Files & Vault',
  '/crm/dashboard': 'CRM Dashboard',
  '/crm/customers': 'Customers',
  '/crm/deals': 'Deals Pipeline',
  '/crm/tasks': 'Tasks & Activities',
  '/accounting/chart-of-accounts': 'Chart of Accounts',
  '/accounting/journal-entries': 'Journal Entries',
  '/accounting/invoices': 'Sales Invoices',
  '/accounting/supplier-bills': 'Supplier Bills',
  '/accounting/fiscal-periods': 'Fiscal Periods',
  '/accounting/tax-codes': 'Tax Codes & VAT',
  '/accounting/fx-rates': 'FX Rates',
  '/accounting/budgets': 'Budgets',
  '/accounting/bank-reconciliation': 'Bank Reconciliation',
  '/accounting/reports': 'Financial Reports (Live)',
  '/inventory/products': 'Inventory & Stock',
  '/procurement/purchase-orders': 'Purchase Orders',
  '/sales-fulfillment': 'Sales Fulfillment',
  '/sales-returns': 'Sales Returns',
  '/hr/payroll': 'HR & Payroll',
  '/hr/attendance': 'Attendance',
  '/hr/leave': 'Leave Management',
  '/etims/configuration': 'eTIMS Setup',
  '/etims/queue': 'Submission Queue',
  '/etims/credit-notes': 'Credit Notes',
  '/etims/reconciliation': '3-Way Reconciliation',
  '/bi/executive': 'Executive BI Dashboard',
  '/bi/automations': 'Workflow Automations',
  '/system/audit-logs': 'System Audit Trail',
  '/system/rbac': '12-Role RBAC Matrix',
  '/system/hardening': 'Acceptance & Hardening',
};

export const SWEEP_PATHS = Object.keys(PATH_LABELS);

export const SWEEP_VIEWPORTS = [
  { name: 'max-1920x1080', width: 1920, height: 1080 },
  { name: 'default-1280x800', width: 1280, height: 800 },
  { name: 'small-900x700', width: 900, height: 700 },
];

const ERROR_TEXT_PATTERNS = [
  /too many requests/i,
  /failed to load/i,
  /application error/i,
  /something went wrong/i,
  /network error/i,
  /unauthorized/i,
  /404 not found/i,
  /500 internal server error/i,
];

/**
 * Fail-closed guard: refuses any database URL targeting production `innowit_one`.
 */
export function isSafeDatabaseUrl(dbUrl) {
  if (!dbUrl || typeof dbUrl !== 'string') {
    return { safe: false, reason: 'DATABASE_URL is missing' };
  }
  try {
    const parsed = new URL(dbUrl);
    const dbName = parsed.pathname.replace(/^\//, '').split('?')[0];
    if (!dbName) {
      return { safe: false, reason: 'DATABASE_URL has no database name' };
    }
    if (dbName === 'innowit_one') {
      return { safe: false, reason: 'Refusing to run QA sweep against production database "innowit_one"' };
    }
    return { safe: true, dbName };
  } catch {
    return { safe: false, reason: 'DATABASE_URL is not a valid URL' };
  }
}

/**
 * Validates completeness, network instrumentation, and defect-reporting integrity.
 * Fails closed if instrumentation is missing (`apiCalls === 0`), cases are incomplete,
 * or errors are concealed in an empty defects map.
 */
export function validateSweepIntegrity(results) {
  const errors = [];
  const expectedCount = SWEEP_PATHS.length * SWEEP_VIEWPORTS.length;
  const routes = Array.isArray(results?.routes) ? results.routes : [];

  if (routes.length !== expectedCount) {
    errors.push(`Expected ${expectedCount} route cases (${SWEEP_PATHS.length} paths x ${SWEEP_VIEWPORTS.length} viewports), got ${routes.length}`);
  }

  const seenKeys = new Set();
  let casesWithFailures = 0;
  let totalApiCalls = 0;

  for (const entry of routes) {
    const key = `${entry.viewport}::${entry.path}`;
    if (seenKeys.has(key)) {
      errors.push(`Duplicate sweep entry: ${key}`);
    }
    seenKeys.add(key);

    if (entry.networkInstrumented !== true || typeof entry.apiCalls !== 'number') {
      errors.push(`Missing network instrumentation for ${key}`);
    } else {
      totalApiCalls += entry.apiCalls;
      if (entry.path.startsWith('/accounting/') && entry.apiCalls <= 0) {
        errors.push(`Accounting route recorded apiCalls=${entry.apiCalls} for ${key}`);
      }
    }

    const hasFailure =
      (Array.isArray(entry.apiFailures) && entry.apiFailures.length > 0) ||
      (Array.isArray(entry.initialRateLimits) && entry.initialRateLimits.length > 0) ||
      (Array.isArray(entry.consoleErrors) && entry.consoleErrors.length > 0) ||
      (Array.isArray(entry.pageErrors) && entry.pageErrors.length > 0) ||
      entry.errorTextPresent === true;

    if (hasFailure) {
      casesWithFailures += 1;
    }
  }

  if (routes.length > 0 && totalApiCalls === 0) {
    errors.push('Sweep recorded 0 total API calls across all routes (missing instrumentation)');
  }

  const defectCount = results?.defects ? Object.keys(results.defects).length : 0;
  if (casesWithFailures > 0 && defectCount === 0) {
    errors.push(`Integrity failure: ${casesWithFailures} case(s) recorded failures, but defects map is empty`);
  }

  return {
    ok: errors.length === 0 && casesWithFailures === 0,
    integrityValid: errors.length === 0,
    casesWithFailures,
    errors,
  };
}

export function buildSweepSummary(results, integrity) {
  const routes = results.routes || [];
  const totalApiCalls = routes.reduce((sum, r) => sum + (r.apiCalls || 0), 0);
  const total429s = routes.reduce((sum, r) => sum + (r.initialRateLimits?.length || 0), 0);
  const totalApiFailures = routes.reduce((sum, r) => sum + (r.apiFailures?.length || 0), 0);
  const totalConsoleErrors = routes.reduce((sum, r) => sum + (r.consoleErrors?.length || 0), 0);
  const accountingRoutes = routes.filter((r) => r.path.startsWith('/accounting/'));

  const lines = [
    '# QA Route & Viewport Sweep Summary',
    '',
    `- **Started:** ${results.startedAt}`,
    `- **Finished:** ${results.finishedAt}`,
    `- **Database Target:** ${results.databaseTarget}`,
    `- **Paths x Viewports:** ${SWEEP_PATHS.length} x ${SWEEP_VIEWPORTS.length} = ${routes.length} cases`,
    `- **Total Browser API Calls Recorded:** ${totalApiCalls}`,
    `- **Initial HTTP 429 Responses:** ${total429s}`,
    `- **API Failures (status >= 400 or network fail):** ${totalApiFailures}`,
    `- **Console Errors:** ${totalConsoleErrors}`,
    `- **Accounting Cases Covered:** ${accountingRoutes.length} (${accountingRoutes.filter((r) => (r.apiFailures?.length || 0) === 0 && !r.errorTextPresent).length}/${accountingRoutes.length} clean)`,
    `- **Integrity Valid:** ${integrity.integrityValid ? 'YES' : 'NO'}`,
    `- **Overall Verdict:** ${integrity.ok ? 'PASS' : 'FAIL'}`,
    '',
  ];

  if (integrity.errors.length > 0) {
    lines.push('## Integrity / Failure Details', '');
    for (const err of integrity.errors) {
      lines.push(`- ${err}`);
    }
    lines.push('');
  }

  if (Object.keys(results.defects || {}).length > 0) {
    lines.push('## Recorded Defects', '');
    for (const [id, detail] of Object.entries(results.defects)) {
      lines.push(`- **${id}:** ${JSON.stringify(detail)}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function findBrowserExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  const pwDir = path.join(localAppData, 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const entries = fs.readdirSync(pwDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const entry of entries) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) {
        const candidate = path.join(pwDir, entry, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  const systemCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const candidate of systemCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function waitForHttpReady(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until deadline
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function loginToApi(apiUrl, email, password) {
  const res = await fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.accessToken) {
    throw new Error(`API login failed (${res.status}): ${JSON.stringify(body)}`);
  }
  return body.accessToken;
}

function spawnNodeScript(scriptRelPath, args, env) {
  const scriptAbsPath = path.resolve(ROOT_DIR, scriptRelPath);
  return spawn(process.execPath, [scriptAbsPath, ...args], {
    cwd: ROOT_DIR,
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
}

async function main() {
  const dbUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/innowit_one_phase5_test?schema=public';
  const dbCheck = isSafeDatabaseUrl(dbUrl);
  if (!dbCheck.safe) {
    console.error(`[FAIL-CLOSED] ${dbCheck.reason}`);
    process.exit(1);
  }

  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    console.error('[FAIL-CLOSED] No Chromium/Chrome/Edge executable found.');
    process.exit(1);
  }

  const outputDir = path.resolve(ROOT_DIR, process.env.QA_OUTPUT_DIR || 'docs/qa-evidence/round3');
  const screenshotsDir = path.join(outputDir, 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const apiPort = process.env.QA_API_PORT || '3105';
  const appPort = process.env.QA_APP_PORT || '4175';
  const apiUrl = process.env.QA_API_URL || `http://127.0.0.1:${apiPort}`;
  const appUrl = process.env.QA_APP_URL || `http://127.0.0.1:${appPort}`;

  const spawnedChildren = [];

  try {
    if (!process.env.QA_API_URL) {
      const serverProc = spawnNodeScript(
        'node_modules/tsx/dist/cli.mjs',
        ['server/index.ts'],
        {
          ...process.env,
          DATABASE_URL: dbUrl,
          PORT: apiPort,
          HOST: '127.0.0.1',
          FRONTEND_URL: appUrl,
          NODE_ENV: 'development',
          RATE_LIMIT_MAX_REQUESTS: process.env.RATE_LIMIT_MAX_REQUESTS || '2000',
        }
      );
      serverProc.stderr?.on('data', (d) => process.stderr.write(`[API-STDERR] ${d}`));
      spawnedChildren.push(serverProc);
      await waitForHttpReady(`${apiUrl}/ready`, 60000);
    }

    if (!process.env.QA_APP_URL) {
      const viteProc = spawnNodeScript(
        'node_modules/vite/bin/vite.js',
        ['--port', appPort, '--host', '127.0.0.1', '--strictPort'],
        {
          ...process.env,
          VITE_API_URL: `${apiUrl}/api`,
        }
      );
      viteProc.stderr?.resume();
      spawnedChildren.push(viteProc);
      await waitForHttpReady(appUrl, 60000);
    }

    const email = process.env.QA_ADMIN_EMAIL || 'admin@innowit.ke';
    const password = process.env.QA_ADMIN_PASSWORD || 'DemoUser#2026';
    const token = await loginToApi(apiUrl, email, password);

    const browser = await chromium.launch({ executablePath, headless: true });
    const startedAt = new Date().toISOString();
    const routes = [];
    const defects = {};

    const context = await browser.newContext({
      viewport: { width: SWEEP_VIEWPORTS[0].width, height: SWEEP_VIEWPORTS[0].height },
    });
    await context.route(`${apiUrl}/**`, async (route) => {
      const headers = {
        ...route.request().headers(),
        authorization: `Bearer ${token}`,
      };
      await route.continue({ headers });
    });
    const page = await context.newPage();

    let initialLoaded = false;

    try {
      for (const vp of SWEEP_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });

        for (const routePath of SWEEP_PATHS) {
          const apiRequests = [];
          const apiFailures = [];
          const initialRateLimits = [];
          const consoleErrors = [];
          const pageErrors = [];
          const retries = [];
          let inFlightApi = 0;
          const label = PATH_LABELS[routePath];

          const onRequest = (req) => {
            if (req.url().includes('/api/')) inFlightApi += 1;
          };

          const onResponse = async (res) => {
            const url = res.url();
            if (!url.includes('/api/')) return;
            inFlightApi = Math.max(0, inFlightApi - 1);
            const status = res.status();
            const method = res.request().method();
            apiRequests.push({ url, method, status });

            if (status === 429) {
              const retryAfter = res.headers()['retry-after'] || null;
              initialRateLimits.push({ url, method, status, retryAfter });
            } else if (status >= 400) {
              apiFailures.push({ url, method, status });
            }
          };

          const onRequestFailed = (req) => {
            const url = req.url();
            if (!url.includes('/api/')) return;
            inFlightApi = Math.max(0, inFlightApi - 1);
            apiRequests.push({ url, method: req.method(), status: 0, error: req.failure()?.errorText || 'failed' });
            apiFailures.push({ url, method: req.method(), status: 0, error: req.failure()?.errorText || 'failed' });
          };

          const onConsole = (msg) => {
            if (msg.type() === 'error') {
              consoleErrors.push(msg.text());
            }
          };

          const onPageError = (err) => {
            pageErrors.push(err.message);
          };

          page.on('request', onRequest);
          page.on('response', onResponse);
          page.on('requestfailed', onRequestFailed);
          page.on('console', onConsole);
          page.on('pageerror', onPageError);

          if (!initialLoaded) {
            await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
            await page.locator('aside button').first().waitFor({ state: 'visible', timeout: 20000 });
            await page.waitForTimeout(800);
            initialLoaded = true;
          }

          const navBtn = page.locator(`aside button:has-text("${label}"), aside button[title^="${label}"]`).first();
          if (await navBtn.count()) {
            await navBtn.click();
            const settleDeadline = Date.now() + 5000;
            await page.waitForTimeout(250);
            while (inFlightApi > 0 && Date.now() < settleDeadline) {
              await page.waitForTimeout(100);
            }
            await page.waitForTimeout(250);
          } else {
            pageErrors.push(`Sidebar navigation button not found for ${routePath} (${label})`);
          }

          // Bounded Retry-After recovery for idempotent GET navigation only (never conceals initial 429)
          if (initialRateLimits.length > 0) {
            const retryAfterSec = parseInt(initialRateLimits[0].retryAfter || '2', 10);
            const waitMs = Math.min(Math.max(retryAfterSec, 1), 5) * 1000;
            retries.push({ reason: 'HTTP_429', waitMs, timestamp: new Date().toISOString() });
            await page.waitForTimeout(waitMs);
            await page.reload({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
            await page.waitForTimeout(400);
          }

          const bodyText = await page.evaluate(() => document.body?.innerText || '');
          const matchedErrorPatterns = ERROR_TEXT_PATTERNS
            .filter((re) => re.test(bodyText))
            .map((re) => re.source);
          const errorTextPresent = matchedErrorPatterns.length > 0;

          let screenshotPath = null;
          const shouldCapture =
            process.env.QA_CAPTURE_ALL === '1' ||
            (routePath.startsWith('/accounting/') && vp.name === 'default-1280x800') ||
            (routePath === '/accounting/chart-of-accounts' && vp.name === 'max-1920x1080');

          if (shouldCapture) {
            const safeSlug = routePath.replace(/^\//, '').replace(/\//g, '_');
            const fileName = `${vp.name}__${safeSlug}.png`;
            const fullPath = path.join(screenshotsDir, fileName);
            await page.screenshot({ path: fullPath, fullPage: false });
            screenshotPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
          }

          page.off('request', onRequest);
          page.off('response', onResponse);
          page.off('requestfailed', onRequestFailed);
          page.off('console', onConsole);
          page.off('pageerror', onPageError);

          const entry = {
            path: routePath,
            viewport: vp.name,
            networkInstrumented: true,
            apiCalls: apiRequests.length,
            apiStatuses: apiRequests.reduce((acc, r) => {
              const key = String(r.status);
              acc[key] = (acc[key] || 0) + 1;
              return acc;
            }, {}),
            apiFailures,
            initialRateLimits,
            retries,
            consoleErrors,
            pageErrors,
            errorTextPresent,
            matchedErrorPatterns,
            screenshot: screenshotPath,
          };

          routes.push(entry);
          console.log(`[${vp.name}] ${routePath} apiCalls=${entry.apiCalls} failures=${apiFailures.length} rateLimits=${initialRateLimits.length} consoleErr=${consoleErrors.length}`);

          if (
            apiFailures.length > 0 ||
            initialRateLimits.length > 0 ||
            consoleErrors.length > 0 ||
            pageErrors.length > 0 ||
            errorTextPresent ||
            (routePath.startsWith('/accounting/') && apiRequests.length === 0)
          ) {
            defects[`${vp.name}::${routePath}`] = {
              apiCalls: apiRequests.length,
              apiFailures,
              initialRateLimits,
              consoleErrors,
              pageErrors,
              matchedErrorPatterns,
            };
          }
        }

      }
    } finally {
      await context.close();
      await browser.close();
    }

    const results = {
      startedAt,
      finishedAt: new Date().toISOString(),
      databaseTarget: dbCheck.dbName,
      appUrl,
      apiUrl,
      routes,
      defects,
    };

    const integrity = validateSweepIntegrity(results);
    const summaryMd = buildSweepSummary(results, integrity);

    fs.writeFileSync(path.join(outputDir, 'results.json'), JSON.stringify(results, null, 2), 'utf8');
    fs.writeFileSync(path.join(outputDir, 'SUMMARY.md'), summaryMd, 'utf8');

    console.log(summaryMd);
    if (!integrity.ok) {
      process.exitCode = 1;
    }
  } finally {
    for (const proc of spawnedChildren) {
      try {
        if (process.platform === 'win32' && proc.pid) {
          spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          proc.kill('SIGTERM');
        }
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch((err) => {
    console.error('[QA-SWEEP-FATAL]', err);
    process.exit(1);
  });
}
