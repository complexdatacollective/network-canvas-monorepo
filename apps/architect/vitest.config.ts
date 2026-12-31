/// <reference types="vitest" />

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

import { BROWSER_VIEWPORT } from '@codaco/vitest-config/modern/browser-viewport';
import { disableModernAnimationsSetup } from '@codaco/vitest-config/modern/setup-path';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    // Compiled, as the app is built.
    react({ compiler: true }),
    // Register the virtual service-worker module for unit tests that import
    // AppUpdateProvider. The service worker is not built under Vitest.
    VitePWA({ registerType: 'prompt', injectRegister: false }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  define: {
    __APP_VERSION__: JSON.stringify('0.0.0-test'),
    // No Architect 8 is bundled under test; a test that needs one stubs it.
    __ARCHITECT_V8__: 'null',
  },
  test: {
    globals: true,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/storybook-static/**',
      'e2e/**',
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          // Parallelised with the rest of the workspace's tests in the CI
          // quality job; give jsdom tests headroom under peak runner load.
          testTimeout: 20_000,
          setupFiles: [disableModernAnimationsSetup, './src/test-setup.ts'],
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
          exclude: [
            '**/node_modules/**',
            '**/dist/**',
            '**/*.stories.{ts,tsx}',
          ],
          // Prevent PostHog from initialising against the production host.
          env: {
            VITE_DISABLE_ANALYTICS: 'true',
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'scripts',
          environment: 'node',
          include: ['scripts/**/*.{test,spec}.{ts,tsx}'],
          exclude: ['**/node_modules/**', '**/dist/**'],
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
        // Vite's dependency scanner cannot see these: every one of them is
        // reached only at runtime, behind the virtual project-annotations
        // module that Storybook's setup file imports. Anything left out is
        // discovered while the suite is already running, and the re-optimise
        // that follows changes the `browserv` hash and reloads the page,
        // killing in-flight module fetches — the whole suite then fails with
        // "Failed to fetch dynamically imported module" on a cold cache
        // while passing on a warm one.
        //
        // The list has to stay complete. To rebuild it, delete
        // `node_modules/.cache/storybook/*/*/sb-vitest`, run
        // `pnpm test:storybook`, and add every specifier the
        // "dependencies optimized:" / "dependency optimized:" lines report.
        // Deps owned by a workspace package are not resolvable from this
        // root, so they need Vite's `<owner> > <dep>` form.
        optimizeDeps: {
          include: [
            // Reached as this app → fresco-ui → app-i18n. Vite's
            // `<owner> > <dep>` form has to name the owner the whole way
            // down: a shorter specifier does not resolve from this root,
            // and an entry Vite cannot resolve is ignored in silence.
            '@codaco/fresco-ui > @codaco/app-i18n > @formatjs/icu-messageformat-parser',
            '@codaco/fresco-ui > @codaco/app-i18n > @formatjs/intl-localematcher',
            '@codaco/fresco-ui > @codaco/app-i18n > react-intl',
            '@codaco/fresco-ui > @codaco/app-i18n > react-intl/server',
            '@base-ui/react',
            '@base-ui/react/accordion',
            '@base-ui/react/autocomplete',
            '@base-ui/react/checkbox',
            '@base-ui/react/collapsible',
            '@base-ui/react/combobox',
            '@base-ui/react/dialog',
            '@base-ui/react/drawer',
            '@base-ui/react/menu',
            '@base-ui/react/navigation-menu',
            '@base-ui/react/popover',
            '@base-ui/react/progress',
            '@base-ui/react/radio',
            '@base-ui/react/radio-group',
            '@base-ui/react/select',
            '@base-ui/react/slider',
            '@base-ui/react/switch',
            '@base-ui/react/toast',
            '@base-ui/react/toggle',
            '@base-ui/react/toggle-group',
            '@base-ui/react/toolbar',
            '@base-ui/react/tooltip',
            // The protocol cards draw @codaco/art's blobs.
            '@codaco/art > blobs/v2/animate',
            '@codaco/fresco-ui > @radix-ui/react-slot',
            '@codaco/fresco-ui > @tiptap/core',
            '@codaco/fresco-ui > @tiptap/extension-bullet-list',
            '@codaco/fresco-ui > @tiptap/extension-heading',
            '@codaco/fresco-ui > @tiptap/extension-horizontal-rule',
            '@codaco/fresco-ui > @tiptap/extension-ordered-list',
            '@codaco/fresco-ui > @tiptap/extension-paragraph',
            '@codaco/fresco-ui > @tiptap/extension-placeholder',
            // The rich text editor's checks of which actions can happen at
            // the caret (`richText/allowedHere.ts`).
            '@codaco/fresco-ui > @tiptap/pm/commands',
            // The rich text editor's caret between blocks that contain no
            // text (`richText/gapCaret.ts`).
            '@codaco/fresco-ui > @tiptap/pm/gapcursor',
            '@codaco/fresco-ui > @tiptap/pm/history',
            '@codaco/fresco-ui > @tiptap/pm/model',
            '@codaco/fresco-ui > @tiptap/pm/schema-list',
            '@codaco/fresco-ui > @tiptap/pm/state',
            '@codaco/fresco-ui > @tiptap/pm/transform',
            '@codaco/fresco-ui > @tiptap/pm/view',
            '@codaco/fresco-ui > @tiptap/react',
            '@codaco/fresco-ui > @tiptap/starter-kit',
            '@codaco/fresco-ui > @use-gesture/react',
            '@codaco/fresco-ui > chromatic/isChromatic',
            '@codaco/fresco-ui > comlink',
            '@codaco/fresco-ui > fuse.js',
            '@codaco/fresco-ui > immer',
            '@codaco/fresco-ui > nanoid',
            '@codaco/fresco-ui > react-best-merge-refs',
            '@codaco/fresco-ui > react-markdown',
            '@codaco/fresco-ui > gemoji',
            '@codaco/fresco-ui > remark-gfm',
            '@codaco/fresco-ui > saxes',
            '@codaco/fresco-ui > usehooks-ts',
            '@codaco/fresco-ui > zustand',
            '@codaco/fresco-ui > zustand/middleware',
            '@codaco/fresco-ui > zustand/middleware/immer',
            '@codaco/fresco-ui > zustand/react/shallow',
            '@codaco/fresco-ui > zustand/shallow',
            '@codaco/fresco-ui > zustand/vanilla',
            // `readRosterCsv` loads it with a dynamic import, which the
            // scanner never follows.
            '@codaco/protocol-validation > csvtojson',
            // The markdown parser every reader of stored text uses
            // (`markdownTree`), and what the migration from schema 8 reads
            // legacy text with (`legacyMarkdownAsStandard`).
            '@codaco/protocol-validation > decode-named-character-reference',
            '@codaco/protocol-validation > gemoji',
            '@codaco/protocol-validation > mdast-util-from-markdown',
            '@codaco/protocol-validation > mdast-util-gfm-autolink-literal',
            '@codaco/protocol-validation > mdast-util-to-markdown',
            '@codaco/protocol-validation > micromark-extension-gfm-autolink-literal',
            '@codaco/protocol-validation > micromark-util-decode-numeric-character-reference',
            '@codaco/interview > concaveman',
            '@codaco/interview > html-to-image',
            '@codaco/interview > intl-messageformat',
            '@codaco/interview > ohash',
            '@reduxjs/toolkit > immer',
            '@tanstack/react-table',
            'clsx',
            'cva',
            'cva/config',
            'jszip',
            'motion/react',
            // The app's own analytics entrypoints; @codaco/interview's
            // resolveClient lazily imports the no-external build too.
            'posthog-js/dist/exception-autocapture',
            'posthog-js/dist/module.no-external',
            'redux-logger',
            'tailwind-merge',
            'wouter',
            'zod',
            'zod/mini',
          ],
        },
        test: {
          name: 'storybook',
          testTimeout: 60_000,
          browser: {
            provider: playwright(),
            enabled: true,
            instances: [{ browser: 'chromium' }],
            headless: true,
            viewport: BROWSER_VIEWPORT,
          },
          exclude: ['**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
