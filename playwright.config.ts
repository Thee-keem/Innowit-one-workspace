import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['playwright-screenshots.test.ts', 'scripts/capture-accounting-screenshots.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:3002',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { 
        ...devices['Desktop Chrome'],
        executablePath: 'C:/Users/thee-keem/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe',
      },
    },
  ],
});