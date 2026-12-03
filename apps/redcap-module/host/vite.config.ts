import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { appI18n } from '@codaco/app-i18n/vite';

import { ncRosterIds } from './rosterIds.ts';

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
  return {
    root: here,
    base: './',
    publicDir: command === 'serve' ? gallery : false,
    plugins: [
      // A person brought forward from the previous wave keeps their ID
      // (rosterIds.ts).
      ncRosterIds(),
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
