import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.TELEMED_E2E_BASE_URL || 'http://localhost:3002';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 45_000 },
  retries: 0,
  workers: 1,
  reporter: 'line',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
