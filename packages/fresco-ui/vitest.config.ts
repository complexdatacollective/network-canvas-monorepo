import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { BROWSER_VIEWPORT } from '@codaco/vitest-config/modern/browser-viewport';
import { disableModernAnimationsSetup } from '@codaco/vitest-config/modern/setup-path';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The stories also run in Firefox, where input handling differs from
 * Chromium. That second pass doubles the suite, so CI runs it on generated
 * release PRs only and sets `STORYBOOK_FIREFOX=false` everywhere else; a
 * local run keeps both engines unless asked not to.
 */
const storybookBrowsers =
  process.env.STORYBOOK_FIREFOX === 'false'
    ? [{ browser: 'chromium' as const }]
    : [{ browser: 'chromium' as const }, { browser: 'firefox' as const }];

export default defineConfig({
  // The published build is compiled too, except for the modules that a server
  // component may render (see vite.config.ts).
  plugins: [react({ compiler: true })],
  // `fuse.js` is imported lazily by the inlined search worker, so Vite's static
  // scanner doesn't see it before the first browser test starts. Pre-bundling it
  // here keeps Playwright's connection from being torn down by a mid-test
  // page reload when Vite re-bundles on demand.
  optimizeDeps: {
    include: ['fuse.js'],
  },
  test: {
    globals: true,
    exclude: ['**/node_modules/**', '**/dist/**'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          // Parallelised with the rest of the workspace's tests in the CI
          // quality job; a borderline jsdom test can be starved past the 5s
          // default under peak runner load, so give generous headroom.
          testTimeout: 20_000,
          setupFiles: [
            disableModernAnimationsSetup,
            resolve(here, 'vitest.setup.ts'),
          ],
          include: [
            'src/**/*.{test,spec}.{ts,tsx}',
            'src/**/__tests__/**/*.{test,spec}.{ts,tsx}',
          ],
          exclude: [
            '**/node_modules/**',
            '**/dist/**',
            '**/*.stories.{ts,tsx}',
          ],
          css: false,
        },
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: resolve(here, '.storybook'),
            storybookScript: 'storybook dev -p 6006 --no-open',
          }),
        ],
        test: {
          name: 'storybook',
          testTimeout: 60000,
          browser: {
            provider: playwright(),
            enabled: true,
            instances: storybookBrowsers,
            headless: true,
            viewport: BROWSER_VIEWPORT,
          },
          exclude: [
            '**/node_modules/**',
            '**/dist/**',
            '**/*.{test,spec}.{ts,tsx}',
          ],
        },
      },
    ],
  },
});
