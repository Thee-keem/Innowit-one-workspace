/**
 * Installed-application capture for IOU-STARTUP-002.
 *
 * Drives the packaged Innowit One window through the WebView2 DevTools
 * protocol (CDP) so screenshots are taken from the real installed shell, not a
 * browser preview. Requires the app to be launched with:
 *
 *   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
 *
 * Usage:
 *   node scripts/qa-installed-app-capture.mjs
 *
 * Output: docs/qa-evidence/install-open-use/IOU-STARTUP-002/screenshots
 * Every step is logged; a failed step is recorded and the script continues so
 * partial evidence is never presented as a pass.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs/qa-evidence/install-open-use/IOU-STARTUP-002/screenshots');
fs.mkdirSync(OUT, { recursive: true });

const LOG = [];
const log = (msg) => {
  const line = `${new Date().toISOString()} ${msg}`;
  LOG.push(line);
  console.log(line);
};

const shot = async (page, name) => {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  log(`screenshot ${name}`);
  return file;
};

const clickNav = async (page, label) => {
  const target = page.getByText(label, { exact: false }).first();
  await target.click({ timeout: 15000 });
  await page.waitForTimeout(1200);
};

const main = async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 30000 });
  const contexts = browser.contexts();
  const context = contexts[0];
  const pages = context.pages();
  const page = pages[0];
  log(`connected: ${pages.length} page(s)`);

  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForTimeout(3000);

  const bodyText = await page.evaluate(() => document.body.innerText).catch(() => '');
  log(`initial body text (first 400 chars): ${bodyText.slice(0, 400).replace(/\n/g, ' | ')}`);

  const surface = await page.evaluate(() => {
    const hasSignIn = !!document.querySelector('input[type="email"]');
    return { hasSignIn, title: document.title, url: location.href };
  });
  log(`surface: ${JSON.stringify(surface)}`);

  await shot(page, 'def-005-first-run-01-initial.png');

  if (surface.hasSignIn) {
    await page.fill('input[type="email"]', 'super@innowit.ke');
    await page.fill('input[type="password"]', 'DemoUser#2026');
    await shot(page, 'def-005-first-run-02-credentials.png');
    await page.getByRole('button', { name: /sign in|log in|continue/i }).first().click();
    await page.waitForTimeout(6000);
    log(`post-login body text (first 300 chars): ${(await page.evaluate(() => document.body.innerText)).slice(0, 300).replace(/\n/g, ' | ')}`);
    await shot(page, 'def-005-first-run-03-authenticated.png');
  } else {
    log('sign-in form not present; capture continues with authenticated shell if available');
  }

  const navSteps = [
    ['Deals', 'def-009-deals-default.png'],
    ['Tasks', 'def-010-tasks-default.png'],
    ['Collaboration', 'def-011-huddles-default.png'],
  ];

  for (const [label, file] of navSteps) {
    try {
      await clickNav(page, label);
      await shot(page, file);
      const text = await page.evaluate(() => document.body.innerText);
      log(`${label} view text (first 220 chars): ${text.slice(0, 220).replace(/\n/g, ' | ')}`);
    } catch (err) {
      log(`FAILED ${label}: ${err.message}`);
    }
  }

  // Resized window: emulate a smaller content viewport on the same installed page.
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(1500);
    await shot(page, 'def-008-resized-1280x720.png');
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.waitForTimeout(1000);
    await shot(page, 'def-008-default-1400x900.png');
  } catch (err) {
    log(`FAILED resize capture: ${err.message}`);
  }

  await browser.close().catch(() => {});
  fs.writeFileSync(
    path.join(OUT, 'capture-installed-app.log'),
    LOG.join('\n') + '\n',
    'utf8'
  );
};

main().catch((err) => {
  log(`FATAL ${err.stack || err.message}`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'capture-installed-app.log'), LOG.join('\n') + '\n', 'utf8');
  process.exit(1);
});
