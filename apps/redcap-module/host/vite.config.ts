import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { appI18n } from '@codaco/app-i18n/vite';

const here = dirname(fileURLToPath(import.meta.url));

// The version of the @codaco/interview workspace package that this build
// bundles. The module's PHP reads it from build-info.json and stores it on
// every interview (nc_runtime_version).
const interviewManifest: unknown = JSON.parse(
  readFileSync(
    resolve(here, '../node_modules/@codaco/interview/package.json'),
    'utf8',
  ),
);
if (
  typeof interviewManifest !== 'object' ||
  interviewManifest === null ||
  !('version' in interviewManifest) ||
  typeof interviewManifest.version !== 'string'
)
  throw new Error('@codaco/interview/package.json has no version');
const interviewPackage = { version: interviewManifest.version };

// The protocol gallery, served by the dev server only, so the interview can
// run outside REDCap with the standalone adapter
// (http://localhost:4310/?protocol=./SNAAPS_v1.0.netcanvas).
const gallery = resolve(
  here,
  '../../networkcanvas.com/public/protocols/protocol-gallery',
);

// The interview host: a static, relocatable bundle (base './') served from the
// module folder, whose name changes with each version. Workspace packages are
// consumed from source, as in packages/interview/e2e/host.
export default defineConfig(({ command }) => {
  let rosterIdsPatched = false;
  return {
    root: here,
    base: './',
    publicDir: command === 'serve' ? gallery : false,
    plugins: [
      {
        // Longitudinal prototype: a roster row that supplies its own `_uid`
        // keeps it, so a person brought forward from the previous wave has the
        // same Network Canvas ID in both waves. The runtime otherwise gives
        // every roster row a hash of its contents and position. One line of
        // packages/interview/src/utils/loadExternalData.ts, patched at build
        // time so no tracked file changes.
        name: 'nc-roster-ids',
        enforce: 'pre',
        transform(code, id) {
          if (
            !id
              .replaceAll('\\', '/')
              .endsWith('/packages/interview/src/utils/loadExternalData.ts')
          )
            return null;
          const from =
            'const uuid = `${subjectType}_${hash({ node, index })}`;';
          if (!code.includes(from))
            throw new Error(
              'nc-roster-ids: loadExternalData.ts changed; update the patch',
            );
          rosterIdsPatched = true;
          return code.replace(
            from,
            'const supplied = node[entityPrimaryKeyProperty];\n    const uuid = typeof supplied === "string" && supplied !== "" ? supplied : `${subjectType}_${hash({ node, index })}`;',
          );
        },
        generateBundle() {
          // The bundle must contain the patched file: a move or rename of
          // loadExternalData.ts would otherwise drop the patch without a word.
          if (!rosterIdsPatched)
            this.error('nc-roster-ids: loadExternalData.ts was not bundled');
        },
      },
      appI18n(),
      react({ compiler: true }),
      tailwindcss(),
      {
        name: 'nc-build-info',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'build-info.json',
            source: JSON.stringify({
              interviewVersion: interviewPackage.version,
              builtAt: new Date().toISOString(),
            }),
          });
        },
      },
    ],
    server: { port: 4310, strictPort: true },
    preview: { port: 4310, strictPort: true },
    define: {
      __INTERVIEW_VERSION__: JSON.stringify(interviewPackage.version),
    },
    build: {
      outDir: resolve(here, '../dist/build/app'),
      emptyOutDir: true,
      reportCompressedSize: false,
      // The interview runtime is one large chunk by design.
      chunkSizeWarningLimit: 10000,
    },
  };
});
