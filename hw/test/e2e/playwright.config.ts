import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config · SupportTriage phase D (mock mode)
 *
 * - All tests share one system state (reset · Dispatcher · queue size P), so they
 *   run one at a time: workers 1 · fullyParallel false (TEST-PLAN.md §2).
 * - Every test is recorded (video 960x540) so D07 can turn it into
 *   evidence/gif/TC-<id>.gif. Videos stay in test/e2e/test-results/.
 * - Reporters: list on the console + JSON at test/evidence/run/results.json.
 */
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:3431';
const RESULTS_JSON = process.env.RESULTS_JSON ?? path.resolve(__dirname, '../evidence/run/results.json');

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  // 90 s per test (TEST-PLAN.md §2). Longer tests call test.setTimeout() once.
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: RESULTS_JSON }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    viewport: { width: 960, height: 540 },
    video: { mode: 'on', size: { width: 960, height: 540 } },
    screenshot: 'on',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 960, height: 540 },
      },
    },
  ],
});
