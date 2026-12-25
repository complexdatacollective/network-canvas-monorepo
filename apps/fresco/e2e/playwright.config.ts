import { env } from 'node:process';

import { defineConfig, devices } from 'playwright/test';

// The browsers of the pinned Playwright image, which `global-setup.ts` starts
// for `scripts/run.sh`: the workers read this file after it. Otherwise the tests
// use the browsers that are installed on this computer.
const connectOptions = env.E2E_BROWSER_SERVER
  ? { wsEndpoint: env.E2E_BROWSER_SERVER, exposeNetwork: '<loopback>' }
  : undefined;

export default defineConfig({
  testDir: './specs',
  outputDir: './test-results',
  snapshotDir: './visual-snapshots',
  snapshotPathTemplate: '{snapshotDir}/{projectName}/{arg}{ext}',
  globalSetup: './global-setup.ts',

  fullyParallel: true,
  workers: 3,
  forbidOnly: !!env.CI,
  retries: env.CI ? 2 : 0,
  timeout: 240_000,

  reporter: [
    ['line'],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
    ['json', { outputFile: './test-results/results.json' }],
  ],

  expect: {
    timeout: 30_000,
    toHaveScreenshot: { animations: 'disabled', maxDiffPixels: 250 },
  },

  use: {
    connectOptions,
    locale: 'en-US',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    // Leaving a page with unsaved work depends on how each browser keeps its
    // history and asks before a page is unloaded.
    {
      name: 'firefox',
      testMatch: 'leave.spec.ts',
      use: devices['Desktop Firefox'],
    },
    {
      name: 'webkit',
      testMatch: 'leave.spec.ts',
      use: devices['Desktop Safari'],
    },
  ],
});
