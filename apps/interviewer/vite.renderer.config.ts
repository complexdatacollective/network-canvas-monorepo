import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, type Plugin, type UserConfig } from 'vite';

import { appI18n } from '@codaco/app-i18n/vite';
import {
  COMMUNITY_FEEDBACK_URL,
  COMMUNITY_FORUM_URL,
} from '@codaco/shared-consts';

import { POSTHOG_HOST } from './src/lib/analytics/config';

const here = dirname(fileURLToPath(import.meta.url));

// The PostHog relay the analytics client connects to at runtime. Derived from
// the same constant the client uses so the CSP can never drift from it.
const POSTHOG_RELAY_ORIGIN = new URL(POSTHOG_HOST).origin;

// The Feedback control asks the community forum whether the user is signed in
// to it, and otherwise posts their feedback through the feedback Worker.
const FORUM_ORIGIN = new URL(COMMUNITY_FORUM_URL).origin;
const FEEDBACK_ORIGIN = new URL(COMMUNITY_FEEDBACK_URL).origin;

const ARRAYBUFFER_QUERY_RE = /(\?|&)arraybuffer(?:&|$)/;

// Resolves `import.meta.glob('...', { query: '?arraybuffer', ... })` entries
// (used to bundle the sample/development protocols' media assets — see
// src/lib/protocol/bundledSampleProtocol.ts) into a module exporting the file's raw
// bytes as a `Uint8Array`, inlined as base64 at transform time. Vite has no
// built-in `?arraybuffer` query (only `?url` and `?raw`); `?url` would require
// a runtime `fetch` to read the bytes, which a bundled/offline install must
// never do. Needed by both the app build (vite.renderer.config.ts) and the
// unit tests (vitest.config.ts), so it's exported for both to share.
export function arrayBufferAssetPlugin(): Plugin {
  return {
    name: 'arraybuffer-asset',
    enforce: 'pre',
    load(id) {
      if (!ARRAYBUFFER_QUERY_RE.test(id)) return null;
      const filePath = id.replace(ARRAYBUFFER_QUERY_RE, '').replace(/\?$/, '');
      const base64 = readFileSync(filePath).toString('base64');
      return `
        const binary = atob(${JSON.stringify(base64)});
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        export default bytes.buffer;
      `;
    },
  };
}

// Inject the app version from package.json at build time. Read here once
// (rather than imported as JSON) so the renderer bundle gets a single
// inlined string and TypeScript doesn't need package.json on its include
// path. Consumed via the ambient `__APP_VERSION__` declared in global.d.ts.
// `@total-typescript/ts-reset` types `JSON.parse` as `unknown` rather than
// `any`, so the version is checked before use.
const pkg: unknown = JSON.parse(
  readFileSync(resolve(here, 'package.json'), 'utf8'),
);
if (
  typeof pkg !== 'object' ||
  pkg === null ||
  !('version' in pkg) ||
  typeof pkg.version !== 'string'
) {
  throw new Error('package.json has no string "version"');
}
export const appVersion = pkg.version;

// Production CSP injected into index.html as a meta tag. Vite HMR needs
// 'unsafe-eval' / inline scripts in dev, so this is build-only.
//
// connect-src must permit the runtime network egress the app actually makes:
// mapbox-gl fetches styles/tiles/glyphs from api.mapbox.com and posts telemetry
// to events.mapbox.com (Geospatial stages), analytics posts to the PostHog
// relay, the app-update indicator fetches release notes from
// api.github.com, and the Feedback control reaches the forum and the feedback
// Worker. Protocol roster assets use blob: object URLs. Everything
// else stays 'self'.
export const CSP_DIRECTIVES = [
  "default-src 'self'",
  // No 'wasm-unsafe-eval': mapbox-gl compiles its right-to-left text shaper
  // (WebAssembly) inside its module worker, a same-origin /assets file that
  // runs under its own response headers rather than this page policy. A
  // header that put this policy on /assets would fail that compile for every
  // map tile with right-to-left text.
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  // Protocol audio/video assets are decrypted to Blobs and played via object
  // URLs, so media needs blob: (default-src 'self' would otherwise block it).
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self' https://api.github.com https://api.mapbox.com https://events.mapbox.com ${POSTHOG_RELAY_ORIGIN} ${FORUM_ORIGIN} ${FEEDBACK_ORIGIN} blob:`,
  "worker-src 'self' blob:",
  // A schema 8 interview runs in Interviewer 8, at /v8/ on this origin,
  // hosted in a frame (src/components/Interviewer8Frame.tsx). Nothing else is
  // framed.
  "frame-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];

function injectCspMeta(): Plugin {
  const policy = CSP_DIRECTIVES.join('; ');
  return {
    name: 'inject-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
      return html.replace(/<head>/i, `<head>\n    ${meta}`);
    },
  };
}

type RendererOptions = {
  outDir: string;
  port?: number;
  emptyOutDir?: boolean;
  // Override the rollup entry. Defaults to Vite's index.html in the project
  // root.
  rollupInput?: string;
};

// Shared renderer-side Vite config, currently consumed by the web build
// (vite.config.ts). Kept as a single function so config additions — e.g.
// updating Swiper / Tailwind plugin / resolve.dedupe — have one place to land.
export function createRendererConfig({
  outDir,
  port,
  emptyOutDir = true,
  rollupInput,
}: RendererOptions): UserConfig {
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    resolve: {
      tsconfigPaths: true,
      // The export runs in a Web Worker (src/lib/export/exportWorker.ts),
      // which has no DOM, and Vite resolves a worker's imports exactly as it
      // resolves the page's. A package's `browser` build may use the DOM as
      // it loads: decode-named-character-reference's does, and the markdown
      // parser that labels exported nodes imports it, so with the default
      // conditions the worker fails before it exports anything. The `worker`
      // condition selects the build a package makes for workers, which also
      // runs in the page.
      conditions: ['worker', ...defaultClientConditions],
      // pnpm can hand prebundled deps (Swiper React) a different React copy
      // than the host app uses, which produces "Invalid hook call". Dedupe
      // both to keep a single React instance across the bundle graph.
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      // Pre-bundle Swiper React together with React so Vite's optimizer
      // resolves both against the same React instance. Without this, a
      // stale dep cache can carry over a separately-bundled copy.
      include: ['swiper', 'swiper/react'],
      // Workspace packages resolve to raw TypeScript source; excluded from
      // pre-bundling so Vite transforms them through its own pipeline rather
      // than attempting to pre-bundle them.
      exclude: [
        '@codaco/app-i18n',
        '@codaco/fresco-ui',
        '@codaco/interview',
        '@codaco/network-exporters',
        '@codaco/protocol-utilities',
        '@codaco/protocol-validation',
        '@codaco/shared-consts',
      ],
    },
    plugins: [
      ...appI18n(),
      // Fresco compiles with the React Compiler too, so every host runs the same
      // code (oxc-transform-react, the compiler's Rust port).
      react({ compiler: true }),
      tailwindcss(),
      injectCspMeta(),
      arrayBufferAssetPlugin(),
    ],
    server:
      port == null
        ? undefined
        : {
            port,
            strictPort: false,
            host: true,
          },
    build: {
      outDir,
      emptyOutDir,
      ...(rollupInput == null ? {} : { rollupOptions: { input: rollupInput } }),
    },
  };
}
