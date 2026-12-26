import path from 'node:path';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { BROWSER_VIEWPORT } from '@codaco/vitest-config/modern/browser-viewport';
import { disableModernAnimationsSetup } from '@codaco/vitest-config/modern/setup-path';

const dirname = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    globals: true,
    exclude: ['**/node_modules/**'],
    projects: [
      {
        extends: true,
        test: {
          environment: 'jsdom',
          exclude: [
            '**/*.stories.tsx', // Exclude Storybook files from unit tests
            '**/*.stories.ts',
            '**/*.database.test.{ts,tsx}',
            'e2e/**', // Playwright runs these
          ],
          name: 'units',
          // Parallelised with the rest of the workspace's tests in the CI
          // quality job; give jsdom tests headroom under peak runner load, and
          // room for the shared setup's 5s Testing Library wait budget to
          // report first.
          testTimeout: 20_000,
          setupFiles: [disableModernAnimationsSetup, './vitest.setup.ts'],
          server: {
            deps: { inline: ['@codaco/interview'] },
          },
        },
      },
      {
        // Runs against a real PostgreSQL server, whose address is
        // TEST_DATABASE_URL. Each test file has its own database.
        extends: true,
        test: {
          environment: 'node',
          include: ['**/*.database.test.{ts,tsx}'],
          name: 'database',
          globalSetup: ['./lib/db/__tests__/database/globalSetup.ts'],
          setupFiles: ['./lib/db/__tests__/database/setup.ts'],
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(dirname, '.storybook'),
            storybookScript:
              'SKIP_ENV_VALIDATION=true storybook dev -p 6006 --no-open',
          }),
        ],
        // The dependency scan of Vite does not find these. Without them, Vite
        // finds them during the run and reloads the page, and the tests of a
        // cold cache fail with "Failed to fetch dynamically imported module".
        optimizeDeps: {
          include: [
            '@codaco/interview > d3-force',
            '@codaco/protocol-utilities > @faker-js/faker',
            'fresco-schema-8/interview/protocol-schema-version',
            'fresco-schema-8/protocol-validation',
          ],
        },
        test: {
          name: 'storybook',
          testTimeout: 60000,
          browser: {
            provider: playwright(),
            enabled: true,
            instances: [{ browser: 'chromium' }],
            headless: true,
            viewport: BROWSER_VIEWPORT,
          },
          exclude: [
            '**/*.test.ts', // Exclude regular test files from Storybook tests
            '**/*.test.tsx',
          ],
        },
      },
    ],
  },
});
