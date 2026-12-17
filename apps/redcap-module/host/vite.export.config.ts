import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));

// The module's Network Canvas export page: one ES module (app/export.js) on an
// ordinary REDCap page. It runs Interviewer's own export runner
// (apps/interviewer/src/lib/export/exportPipelineRunner.ts) on networks
// rebuilt from REDCap records with the same storage design as the interview.
export default defineConfig({
  root: here,
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: resolve(here, '../dist/build/export'),
    emptyOutDir: true,
    reportCompressedSize: false,
    lib: {
      entry: resolve(here, 'src/exportPage/main.ts'),
      formats: ['es'],
      fileName: () => 'export.js',
    },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
