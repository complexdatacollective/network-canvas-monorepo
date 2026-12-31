import { readFileSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { globSync } from 'tinyglobby';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

import { appI18n } from '@codaco/app-i18n/vite';

import { BUILD_GLOB_PATTERNS } from './scripts/exportsMap.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = resolve(here, 'src');

// Build a regex array of every dep + peerDep so rolldown leaves them external.
// Inline (vs. vite-plugin-externalize-deps) because the plugin returns a
// function-form `external`, which Storybook's rolldown integration rejects
// when it merges its own externals array (`external.1 Function-type` error).
const pkg: {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
} = createRequire(import.meta.url)('./package.json');
const externalPackages = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
];
const externalRegex = new RegExp(
  `^(?:${externalPackages.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:/.+)?$`,
);

// Tailwind v4 source CSS uses `@import "tailwindcss"`, `@theme`, `@plugin`,
// `@source` directives intended for the consumer's Tailwind to compile.
// Copy the files verbatim instead of routing them through Vite's PostCSS pipe.
const cssCopyPlugin = () => ({
  name: 'fresco-ui-css-copy',
  async closeBundle() {
    const files = globSync(['src/**/*.css'], { cwd: here });
    for (const rel of files) {
      const out = rel.replace(/^src\//, 'dist/');
      const absOut = resolve(here, out);
      await mkdir(dirname(absOut), { recursive: true });
      await copyFile(resolve(here, rel), absOut);
    }
  },
});

// Source constructs workers the portable way (`new Worker(new URL(...))`) so
// non-Vite bundlers can consume this package's source. That form is wrong for
// the published dist, where a library-mode worker chunk emits an absolute
// `/assets/<hash>.js` URL consumers cannot resolve — so for the library build
// only, redirect the factory module to its `?worker&inline` twin, which bakes
// the worker into a blob URL. Storybook and Vitest load this config too and
// resolve source directly, so the swap is scoped to `vite build`.
const inlineWorkerPlugin = () => ({
  name: 'fresco-ui-inline-worker',
  apply: 'build' as const,
  enforce: 'pre' as const,
  resolveId(source: string, importer: string | undefined) {
    if (!importer || !source.endsWith('createSearchWorker.ts')) return null;
    return resolve(
      srcRoot,
      'collection/filtering/createSearchWorker.inline.ts',
    );
  },
});

const buildSources = globSync(BUILD_GLOB_PATTERNS, {
  cwd: here,
  absolute: true,
});

// A server component may render a module that does not declare 'use client',
// and the compiler's runtime throws there: it reads React's client internals.
// So the published build compiles only the modules that declare it.
const USE_CLIENT =
  /^(?:\s|\/\/.*\n|\/\*(?:[^*]|\*(?!\/))*\*\/)*(['"])use client\1/;
const clientSources = buildSources.filter((path) =>
  USE_CLIENT.test(readFileSync(path, 'utf8')),
);

export default defineConfig({
  oxc: {
    jsx: { runtime: 'automatic' },
  },
  build: {
    lib: {
      // Single nominal entry to satisfy Vite's lib-mode requirement.
      // The real entry set is provided via rolldownOptions.input below;
      // preserveModules walks the dep graph from there.
      entry: resolve(here, 'src/Alert.tsx'),
      formats: ['es'],
    },
    rolldownOptions: {
      // Map each source file to an explicit output name (its path under src/,
      // posix-normalized, sans extension) instead of relying on
      // `preserveModules` + `preserveModulesRoot`. rolldown@1.0.3's
      // preserveModulesRoot stripping is separator-sensitive and silently fails
      // on Windows — it emits every file under `dist/packages/fresco-ui/src/…`
      // instead of `dist/…`, so every subpath export
      // (`@codaco/fresco-ui/ThemedRegion`, …) 404s for Windows consumers. With
      // an explicit input MAP, each entry's output path is the key we compute
      // here, so output is byte-for-byte identical on every OS. Each src file is
      // still its own entry, so the 1:1 `dist/<path>.js` layout the package
      // exports map points at is preserved.
      input: Object.fromEntries(
        // Story-only helpers (e.g. sliderTestHelpers) import `storybook/test`,
        // which isn't externalized, so shipping them as entries inlines the
        // whole test runtime (~874 kB) into dist. They're never imported from
        // dist — only by *.stories.tsx, which resolve them from src.
        buildSources.map((abs) => [
          relative(srcRoot, abs)
            .replace(/\\/g, '/')
            .replace(/\.[jt]sx?$/, ''),
          abs,
        ]),
      ),
      external: [externalRegex, /^node:/],
      output: {
        format: 'esm',
        entryFileNames: '[name].js',
      },
    },
    sourcemap: true,
    minify: false,
    emptyOutDir: true,
  },
  plugins: [
    // Pre-parse this package's own messages — descriptor defaults and the
    // locale catalogs alike — into the published output.
    //
    // An npm consumer running app-i18n's recommended production integration
    // compiles its OWN sources and its OWN catalogs, and cannot reach these:
    // the FormatJS source transform excludes node_modules, and the catalog
    // compiler only ever matches `.json` module ids, by which point this
    // package's catalogs are JavaScript. Compiling here ships them as AST, so
    // the consumer neither parses them at run time nor depends on its own
    // bundler configuration to format them.
    //
    // Gated the way dts is, because only the published artifact needs it:
    // Storybook and Vitest load this config too and resolve this package from
    // source, where readable ICU strings and parse errors are the point.
    !process.env.STORYBOOK && !process.env.VITEST && appI18n(),
    // Consumers do not compile this package themselves: Next.js, for one, skips
    // everything in node_modules. The tests compile it in vitest.config.ts.
    !process.env.STORYBOOK &&
      !process.env.VITEST &&
      react({ compiler: true, include: clientSources }),
    // Skip dts emission when this config is loaded by Storybook (preview
    // build) or Vitest. Storybook's CLI sets STORYBOOK=true; Vitest sets
    // VITEST=true.
    !process.env.STORYBOOK &&
      !process.env.VITEST &&
      dts({
        include: 'src',
        exclude: [
          '**/*.stories.tsx',
          '**/*.test.*',
          '**/*.spec.*',
          '**/*TestHelpers.*',
          '**/__tests__/**',
        ],
        // Strip the `src/` prefix so dts outputs land alongside the JS in `dist/`.
        entryRoot: 'src',
      }),
    cssCopyPlugin(),
    inlineWorkerPlugin(),
  ],
});
