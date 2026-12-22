import { defineConfig, devices } from '@playwright/test';

/**
 * E2E-Konfiguration für FocusFlow.
 *
 * Voraussetzung: Ein laufender Server unter E2E_BASE_URL (Standard:
 * http://127.0.0.1:3000). absichtlich kein webServer-Eintrag, damit der Test
 * nicht ungefragt eine Produktionsdatenbank oder einen belegten Port anfasst.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
