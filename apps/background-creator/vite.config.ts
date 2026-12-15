import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { createUnsupportedBrowserPlugin } from '../../scripts/buildtime/unsupported-browser-plugin.ts';

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [createUnsupportedBrowserPlugin(), react(), tailwindcss()],
  server: {
    port: 5185,
  },
});
