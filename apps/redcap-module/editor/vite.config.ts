import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { appI18n } from '@codaco/app-i18n/vite';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: here,
  base: './',
  plugins: [appI18n(), react({ compiler: true }), tailwindcss()],
  build: {
    outDir: resolve(here, '../dist/build/editor'),
    emptyOutDir: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 10000,
  },
});
