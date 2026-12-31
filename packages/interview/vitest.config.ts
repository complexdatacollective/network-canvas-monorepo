import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { BROWSER_VIEWPORT } from '@codaco/vitest-config/modern/browser-viewport';
import { disableModernAnimationsSetup } from '@codaco/vitest-config/modern/setup-path';

const dirname =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // The published build and every host in this repository run this package
  // compiled by the React Compiler, so the suites do too (oxc-transform-react,
  // the compiler's Rust port).
  plugins: [react({ compiler: true })],
  test: {
    globals: true,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/e2e/specs/**',
      '**/storybook-static/**',
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'units',
          environment: 'jsdom',
          // This heavy jsdom suite is parallelised alongside the rest of the
          // workspace's tests in the CI quality job; under peak runner load a
          // borderline test (e.g. a WebGL-backed interface interaction) can be
          // starved past the 5s default, so give generous headroom.
          testTimeout: 20_000,
          setupFiles: [
            disableModernAnimationsSetup,
            path.join(dirname, 'vitest.setup.ts'),
          ],
          include: [
            'src/**/*.{test,spec}.{ts,tsx}',
            'src/**/__tests__/**/*.{test,spec}.{ts,tsx}',
            'e2e/host/src/**/*.{test,spec}.{ts,tsx}',
            'e2e/helpers/**/*.{test,spec}.{ts,tsx}',
            'e2e/matrix/**/*.{test,spec}.{ts,tsx}',
          ],
          exclude: ['**/*.stories.{ts,tsx}'],
        },
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(dirname, '.storybook'),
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
        // root, so they need Vite's `<owner> > <dep>` form — and the owner
        // has to be named the whole way down. This package now directly owns
        // app-i18n for its built-in messages and locale negotiation.
        optimizeDeps: {
          include: [
            '@base-ui/react/accordion',
            '@base-ui/react/checkbox',
            // Reached through `Dialog`, which reads the enclosing heading level
            // a `Section` inside it counts down from — so every dialog these
            // stories open now pulls in fresco-ui's `Section` and the
            // Collapsible it is built on.
            '@base-ui/react/collapsible',
            // The navigation's interview language list.
            '@base-ui/react/combobox',
            '@base-ui/react/dialog',
            '@base-ui/react/direction-provider',
            '@base-ui/react/menu',
            '@base-ui/react/popover',
            '@base-ui/react/progress',
            '@base-ui/react/radio',
            '@base-ui/react/slider',
            '@base-ui/react/switch',
            // The navigation's text size choice.
            '@base-ui/react/toggle',
            '@base-ui/react/toggle-group',
            '@base-ui/react/toolbar',
            '@base-ui/react/tooltip',
            '@codaco/app-i18n > @formatjs/icu-messageformat-parser',
            '@codaco/app-i18n > @formatjs/intl-localematcher',
            '@codaco/app-i18n > react-intl',
            '@codaco/app-i18n > react-intl/server',
            '@codaco/fresco-ui > @radix-ui/react-slot',
            '@codaco/fresco-ui > @use-gesture/react',
            '@codaco/fresco-ui > clsx',
            '@codaco/fresco-ui > comlink',
            '@codaco/fresco-ui > cva',
            '@codaco/fresco-ui > cva/config',
            '@codaco/fresco-ui > fuse.js',
            '@codaco/fresco-ui > immer',
            '@codaco/fresco-ui > nanoid',
            '@codaco/fresco-ui > react-best-merge-refs',
            '@codaco/fresco-ui > react-markdown',
            '@codaco/fresco-ui > gemoji',
            '@codaco/fresco-ui > saxes',
            '@codaco/fresco-ui > tailwind-merge',
            '@codaco/fresco-ui > usehooks-ts',
            '@codaco/protocol-utilities > @faker-js/faker',
            // `readRosterCsv` loads it with a dynamic import, which the
            // scanner never follows.
            '@codaco/protocol-validation > csvtojson',
            '@codaco/protocol-validation > jszip',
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
            'd3-force',
            'zod',
            'zod/mini',
            'zustand/middleware/immer',
            'zustand/shallow',
            'zustand/vanilla',
          ],
        },
        test: {
          name: 'storybook',
          testTimeout: 60_000,
          // These stories mount full interview shells (Redux store + search
          // web workers); running files in parallel iframes starves the
          // worker round-trips past any timeout (Navigation / roster filter
          // stories fail on every loaded run) and is slower overall than
          // sequential execution. Keep files sequential.
          fileParallelism: false,
          // Reuse one iframe for every file instead of building a fresh one
          // per file. These 60 files each mount a full interview shell —
          // WebGL canvases, mapbox maps, search workers — and the detached
          // iframes hold their native resources long enough that the
          // renderer dies partway through the run, taking the whole suite
          // with it ("Browser connection was closed while running tests",
          // on a different file each time). Reusing the iframe recycles
          // those resources instead of accumulating 60 sets of them.
          isolate: false,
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
