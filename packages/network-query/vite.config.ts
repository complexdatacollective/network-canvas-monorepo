/// <reference types="vitest" />

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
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
