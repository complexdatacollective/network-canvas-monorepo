import ChildProcess from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { withPostHogConfig } from '@posthog/nextjs-config';
import type { NextConfig } from 'next';

import './env.js';
import { POSTHOG_APP_NAME, POSTHOG_APP_VERSION } from './fresco.config';
import pkg from './package.json' with { type: 'json' };

/**
 * Source files the FormatJS transform in `@codaco/app-i18n/next-loader` can
 * change: it rewrites only calls to `formatMessage`, `$t`, `$formatMessage`,
 * `defineMessage(s)` and `<FormattedMessage>`, matched by name, so a file
 * that never spells one of them comes back unchanged. Every file the loader
 * sees is a round trip through one of Turbopack's Node.js loader processes,
 * and each module context keeps its own pool of them, so sending only these
 * files keeps the build within Netlify's memory (see netlify.toml).
 */
const I18N_SOURCE = /formatMessage|defineMessage|FormattedMessage|\$t\b/;

/**
 * The commit this build came from. A checkout answers through git; the
 * released image is built from the mirrored tree, which the Docker build sees
 * without its .git, so scripts/release/mirror-app.mjs records the monorepo
 * commit in `source-commit` instead.
 */
function readCommitHash() {
  try {
    return ChildProcess.execSync('git log --pretty=format:"%h" -n1', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    // Not a git checkout; fall through to the recorded commit.
  }
  try {
    const recorded = readFileSync(
      join(process.cwd(), 'source-commit'),
      'utf8',
    ).trim();
    if (/^[0-9a-f]{7,40}$/i.test(recorded)) return recorded.slice(0, 10);
  } catch {
    // Not a mirrored tree either.
  }
  return 'Unknown commit hash';
}

const commitHash = readCommitHash();

const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  // Next.js otherwise writes an AGENTS.md beside this file when `next dev`
  // detects a coding agent. The repository's own agent guidance is CLAUDE.md.
  agentRules: false,
  reactCompiler: true,
  cacheComponents: true,
  typedRoutes: true,
  turbopack: {
    rules: {
      '*.{js,jsx,ts,tsx}': {
        condition: { all: [{ not: 'foreign' }, { content: I18N_SOURCE }] },
        loaders: ['@codaco/app-i18n/next-loader'],
      },
      '**/src/locales/*.json': {
        condition: { not: 'foreign' },
        loaders: ['@codaco/app-i18n/next-loader'],
        as: '*.js',
      },
    },
  },
  // The server reads these files when a protocol is created from a template, so
  // nothing imports them.
  outputFileTracingIncludes: {
    '/dashboard/**': [
      './node_modules/@codaco/protocols/sample/assets/**',
      './node_modules/@codaco/protocols/templates/*/assets/**',
    ],
  },
  transpilePackages: ['@codaco/shared-consts'],
  experimental: {
    // `next dev` otherwise reports every page whose navigation waits for the
    // server. All pages and their titles do, because the session of the request
    // decides the language and who may see the page, so none can be prerendered.
    instantInsights: { validationLevel: 'manual-warning' },
    optimizePackageImports: ['lucide-react', 'es-toolkit'],
  },
  serverExternalPackages: [
    'posthog-node',
    'archiver',
    '@xmldom/xmldom',
    'csvtojson',
    'sharp',
  ],
  env: {
    APP_VERSION: `v${pkg.version}`,
    COMMIT_HASH: commitHash,
  },
  headers() {
    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      // `strict-origin-when-cross-origin` applies to the participant routes
      // (`/interview/*`, `/onboard/*`) as well, on purpose. Their URLs carry the
      // interview id, which is the unauthenticated participant access
      // capability, and this policy never sends the path cross-origin: a
      // third-party sub-resource sees only the scheme and host, and nothing at
      // all on an HTTPS→HTTP downgrade. Sending the origin is what lets a
      // Geospatial stage work with a URL-restricted Mapbox token, which Mapbox
      // evaluates from the Referer header and rejects with 403 when it is
      // absent. Do not tighten these routes to `no-referrer` again: it strips
      // the origin too and breaks every restricted token, while protecting
      // nothing this policy already withholds.
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains',
      },
    ];

    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

// eslint-disable-next-line no-process-env
const posthogPersonalApiKey = process.env.POSTHOG_PERSONAL_API_KEY;
// eslint-disable-next-line no-process-env
const posthogProjectId = process.env.POSTHOG_PROJECT_ID;

/**
 * posthog requires personalApiKey and projectId to be set at build time, but
 * we don't want to require them for local development or CI. If they're not
 * set, we provide dummy values and the posthog client will be a no-op.
 *
 * The credentials alone decide whether a build emits and uploads source maps,
 * matching apps/documentation and apps/networkcanvas.com. They must not be
 * qualified by `CI`: Fresco's production bundle is built by `apps/fresco/
 * Dockerfile` in the mirror repository, which sets no `CI`, so a `CI` test
 * would refuse to upload maps for the only build whose chunk IDs the deployed
 * image actually carries. Every build that lacks the credentials — local, PR,
 * Netlify preview — still emits no maps at all, and `deleteAfterUpload` keeps
 * an uploading build from leaving maps in the output it serves.
 *
 * Both variables are declared in turbo.json's `fresco#build` `env` so an
 * uploading build can never reuse a non-uploading cache entry.
 *
 * `releaseVersion` must be given explicitly. Without it posthog-cli derives
 * the release from git, and the Dockerfile build has no `.git` (it is in
 * `.dockerignore`), so `release resolve` fails and takes `next build` with it.
 * It matches the version the client reports (`fresco.config.ts`), so uploaded
 * maps and captured errors share one release.
 *
 * `releaseMode: 'symbol-set'` makes the plugin run `sourcemap process`
 * (inject chunk IDs, then upload). The default 'event' mode relies on
 * Turbopack's native debug IDs and runs a bare `upload`, which fails on chunks
 * built from the published `@codaco/*` dist ("Chunk ID not found").
 */
export default withPostHogConfig(config, {
  personalApiKey: posthogPersonalApiKey ?? 'none',
  projectId: posthogProjectId ?? 'none',
  sourcemaps: {
    enabled: !!posthogPersonalApiKey && !!posthogProjectId,
    releaseName: POSTHOG_APP_NAME,
    releaseVersion: POSTHOG_APP_VERSION,
    releaseMode: 'symbol-set',
    deleteAfterUpload: true,
  },
});
