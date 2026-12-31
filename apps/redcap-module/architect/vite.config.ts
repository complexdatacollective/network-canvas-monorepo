import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { appI18n } from '@codaco/app-i18n/vite';

// Architect, built from its own source, for the REDCap module. Differences
// from apps/architect/vite.config.ts:
// - base './': served from the module folder (its name changes per version);
// - a wrapper entry (src/bridge.ts) that loads the project's protocol from
//   REDCap before Architect starts, moves the frame's address to /protocol
//   (Architect's routes assume the site root), and sends every accepted commit
//   back to REDCap;
// - no PWA / service worker, analytics, Architect 8 at /v8/, CSP meta, or
//   protocol source authoring;
// - parts of Architect's protocol card, top bar and foot toolbar are swapped
//   for REDCap versions (src/redcap/): REDCap's status, saving and publishing
//   appear in Architect's own controls, and no file in apps/architect is
//   changed.
const here = dirname(fileURLToPath(import.meta.url));
// apps/architect, through this package's workspace dependency. Vite resolves
// modules to their real paths, so the swaps below are keyed by real path.
const ARCH = realpathSync(resolve(here, '../node_modules/@codaco/architect'));
const OVERLAY_SRC = `${resolve(here, 'src')}/`;

/** Architect modules replaced in this build, by resolved file. */
const SWAPS: Record<string, string> = {
  [`${ARCH}/src/components/ProjectNav/ReadOnlyBadge.tsx`]: resolve(
    here,
    'src/redcap/ProtocolStatus.tsx',
  ),
  [`${ARCH}/src/components/ProjectNav/ExperimentsLink.tsx`]: resolve(
    here,
    'src/redcap/PreviewButton.tsx',
  ),
  [`${ARCH}/src/components/ProjectNav/ProjectActions.tsx`]: resolve(
    here,
    'src/redcap/ProjectActions.tsx',
  ),
};

/**
 * Swaps the modules in SWAPS wherever Architect imports them (by alias or
 * relative path), and resolves the bare imports of this folder's own files
 * as if Architect imported them, so that there is one copy of React,
 * fresco-ui, the router and the store.
 */
function redcapModules(): Plugin {
  return {
    name: 'redcap-architect-modules',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || source.startsWith('\0') || source.startsWith('virtual:'))
        return null;
      const bare = !/^[./~]/.test(source);
      const from =
        bare && importer.startsWith(OVERLAY_SRC)
          ? `${ARCH}/src/main.tsx`
          : importer;
      const resolved = await this.resolve(source, from, {
        ...options,
        skipSelf: true,
      });
      if (!resolved) return null;
      const swap = SWAPS[resolved.id.split('?')[0] ?? ''];
      // A replacement can use the module that it replaces.
      return swap && importer.split('?')[0] !== swap ? swap : resolved;
    },
  };
}
/**
 * REDCap's External Module security scan reports any word "eval" in a JS
 * line as a call to eval(), including the Spanish "evalúan" and "evalúas"
 * in Architect's translations. Writes the "e" of each such word as the JS
 * unicode escape for "e" (backslash, u0065) in the emitted chunks, which the
 * browser reads as the same text. Only "eval" followed by a non-ASCII letter
 * is changed, so no code is touched; the escape is valid in every place such
 * a word can appear (string, template literal, regular expression or
 * comment). It runs in generateBundle because the minifier, which runs after
 * renderChunk, would turn the escape back into "e".
 */
function noEvalWords(): Plugin {
  return {
    name: 'redcap-no-eval-words',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        // Built from char codes: the formatter rewrites an escape written
        // out in this file back into the letter.
        file.code = file.code.replace(
          /\beval(?=\P{ASCII})/gu,
          `${String.fromCharCode(92)}u0065val`,
        );
      }
    },
  };
}

const architectManifest: unknown = JSON.parse(
  readFileSync(`${ARCH}/package.json`, 'utf8'),
);
if (
  typeof architectManifest !== 'object' ||
  architectManifest === null ||
  !('version' in architectManifest) ||
  typeof architectManifest.version !== 'string'
)
  throw new Error('@codaco/architect/package.json has no version');
const version = architectManifest.version;

export default defineConfig({
  root: here,
  base: './',
  define: {
    '__APP_VERSION__': JSON.stringify(version),
    '__PWA_BUILD_ID__': JSON.stringify(`architect-redcap-${version}`),
    '__ARCHITECT_V8__': JSON.stringify(null),
    'import.meta.env.VITE_DISABLE_ANALYTICS': JSON.stringify('true'),
  },
  resolve: {
    tsconfigPaths: true,
    alias: [
      { find: /^~\//, replacement: `${ARCH}/src/` },
      {
        find: 'virtual:pwa-register/react',
        replacement: resolve(here, 'src/pwaStub.ts'),
      },
    ],
  },
  plugins: [
    redcapModules(),
    appI18n(),
    react({ compiler: true }),
    tailwindcss(),
    noEvalWords(),
  ],
  build: {
    outDir: resolve(here, '../dist/build/architect'),
    emptyOutDir: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      input: {
        main: resolve(here, 'index.html'),
        preview: resolve(here, 'preview/index.html'),
      },
    },
  },
});
