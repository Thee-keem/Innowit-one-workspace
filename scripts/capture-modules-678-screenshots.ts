import { chromium } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const EXECUTABLE_PATH = 'C:/Users/thee-keem/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';

const routes = [
  '/accounting/tax-codes',
  '/etims/configuration',
  '/etims/queue',
  '/etims/credit-notes',
  '/etims/reconciliation',
  '/system/audit-logs',
  '/system/rbac',
  '/system/hardening',
];

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

const baseURL = 'http://localhost:3003';
const screenshotDir = 'docs/qa-evidence/ui-modernization/screenshots-modules-6-7-8';

if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

async function main() {
  const browser = await chromium.launch({
    executablePath: EXECUTABLE_PATH,
    headless: true,
  });

  for (const route of routes) {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      const page = await context.newPage();
      try {
        const response = await page.goto(`${baseURL}${route}`, {
          waitUntil: 'networkidle',
          timeout: 30000,
        });
        if (!response || response.status() >= 400) {
          console.log(`❌ ${route} @ ${viewport.name}: HTTP ${response?.status()}`);
          continue;
        }
        await page.waitForTimeout(1000);
        const safeRoute = route.replace(/\//g, '-').substring(1);
        const screenshotName = `modules678-${safeRoute}-${viewport.name}.png`;
        const screenshotPath = path.join(screenshotDir, screenshotName);
        await page.screenshot({
          path: screenshotPath,
          fullPage: true,
          animations: 'disabled',
        });
        console.log(`✅ Captured: ${screenshotName} (${viewport.width}x${viewport.height})`);
      } catch (err: any) {
        console.log(`❌ ${route} @ ${viewport.name}: ${err?.message || err}`);
      } finally {
        await context.close();
      }
    }
  }
  await browser.close();
  console.log('\nScreenshot capture complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
