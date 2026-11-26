import { defineConfig } from '@playwright/test';

const apiCommand =
  process.env.E2E_API_COMMAND ??
  'cd .. && .venv/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 12_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8000',
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: apiCommand,
        url: 'http://127.0.0.1:8000/api/health',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
