import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 667 },
];

const accountingRoutes = [
  { path: '/accounting/chart-of-accounts', name: 'chart-of-accounts' },
  { path: '/accounting/journal-entries', name: 'journal-entries' },
  { path: '/accounting/invoices', name: 'invoices' },
  { path: '/accounting/invoices-api', name: 'invoices-api' },
  { path: '/accounting/supplier-bills', name: 'supplier-bills' },
  { path: '/accounting/bank-reconciliation', name: 'bank-reconciliation' },
  { path: '/accounting/fiscal-periods', name: 'fiscal-periods' },
  { path: '/accounting/tax-codes', name: 'tax-codes' },
  { path: '/accounting/fx-rates', name: 'fx-rates' },
  { path: '/accounting/budgets', name: 'budgets' },
  { path: '/accounting/financial-reports', name: 'financial-reports' },
  { path: '/accounting/accounting-reports', name: 'accounting-reports' },
];

test.describe('Accounting Views Screenshots', () => {
  for (const viewport of viewports) {
    for (const route of accountingRoutes) {
      test(`Accounting ${route.name} - ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        
        // Navigate to the route
        await page.goto(`http://localhost:3002${route.path}`, { 
          waitUntil: 'networkidle',
          timeout: 30000 
        });
        
        // Wait for any loading to complete
        await page.waitForTimeout(2000);
        
        // Take screenshot
        await page.screenshot({ 
          path: `docs/qa-evidence/ui-modernization/OPENCODE-UI-MODERNIZATION-001/screenshots/accounting-${route.name}-${viewport.name}.png`,
          fullPage: true 
        });
      });
    }
  }
});