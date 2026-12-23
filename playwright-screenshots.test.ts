import { test, expect, chromium } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const EXECUTABLE_PATH = 'C:/Users/thee-keem/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';

const routes = [
  '/accounting/chart-of-accounts',
  '/accounting/journal-entries',
  '/accounting/invoices',
  '/accounting/invoices-api',
  '/accounting/supplier-bills',
  '/accounting/bank-reconciliation',
  '/accounting/fiscal-periods',
  '/accounting/tax-codes',
  '/accounting/fx-rates',
  '/accounting/budgets',
  '/accounting/financial-reports',
  '/accounting/reports',
];

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

const baseURL = 'http://localhost:3003';
const screenshotDir = 'docs/qa-evidence/ui-modernization/OPENCODE-UI-MODERNIZATION-001/screenshots';

// Ensure screenshot directory exists
if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

test.describe('Accounting Module Visual QA', () => {
  for (const route of routes) {
    for (const viewport of viewports) {
      test(`${route} @ ${viewport.name}`, async () => {
        // Launch browser directly with custom executable path
        const browser = await chromium.launch({
          executablePath: EXECUTABLE_PATH,
          headless: true,
        });
        
        try {
          const context = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
          });
          
          const page = await context.newPage();
          
          // Navigate to the route
          const response = await page.goto(`${baseURL}${route}`, { 
            waitUntil: 'networkidle',
            timeout: 30000 
          });
          
          // Check if page loaded successfully
          expect(response?.status()).toBeLessThan(400);
          
          // Wait for any animations/transitions
          await page.waitForTimeout(1000);
          
          // Take screenshot
          const screenshotName = `accounting-${route.replace(/\//g, '-').substring(1)}-${viewport.name}.png`;
          const screenshotPath = path.join(screenshotDir, screenshotName);
          
          await page.screenshot({ 
            path: screenshotPath, 
            fullPage: true,
            animations: 'disabled'
          });
          
          console.log(`✅ Captured: ${screenshotName} (${viewport.width}x${viewport.height})`);
        } finally {
          await browser.close();
        }
      });
    }
  }
});