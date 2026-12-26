/// <reference types="vitest" />

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultClientConditions, defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // No `browser` condition: servers import this bundle, and the browser build
  // of the Markdown parser's character-reference decoder reads `document`.
  resolve: {
    conditions: defaultClientConditions.filter(
      (condition) => condition !== 'browser',
    ),
  },
  build: {
    lib: {
      entry: {
        'index': resolve(__dirname, 'src/index.ts'),
        'label-reading': resolve(__dirname, 'src/labelReading.ts'),
      },
      name: 'NetworkQuery',
      fileName: (_format, entryName) => `${entryName}.js`,
      formats: ['es'],
    },
  },
  plugins: [
    dts({
      insertTypesEntry: true,
    }),
  ],
});
