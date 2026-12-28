#!/usr/bin/env node
// Post-build assertion: a production PWA build must emit the SW + manifest +
// icons, and every emitted JS chunk must be precached. A missing critical asset
// breaks the offline boot. Architect precaches all of its own JS (its
// `globIgnores` leaves out only the bundled Architect 8 under v8/),
// so any excluded chunk is a real regression. Nothing of the dev-only
// Development protocol may be in the build at all. (Sibling of
// apps/interviewer/scripts/assert-pwa-build.mjs, which instead checks named
// critical chunks.)
import { readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadEnv } from 'vite';

import { assertNoDevelopmentProtocol } from '../../../scripts/buildtime/assert-no-development-protocol.mjs';
import { assertPwaCacheHeaders } from '../../../scripts/buildtime/assert-pwa-cache-headers.mjs';
import {
  assertLegacyAppOutput,
  assertLegacyRedirects,
  assertLegacyRouteExclusions,
  findLegacyPrecacheEntries,
  routeMatcherAt,
} from '../../../scripts/buildtime/legacy-app-assertions.ts';
import {
  legacyApp,
  loadLegacyAppV8,
} from '../../../scripts/buildtime/legacy-app.ts';

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const dist = path.join(appRoot, 'dist');
const legacyArchitect = legacyApp('architect');

const fail = (msg) => {
  console.error(`PWA build assertion failed: ${msg}`);
  process.exit(1);
};

// Architect 8 is served at /v8/ from this deploy (dist/v8, see
// scripts/buildtime/legacy-app.ts), so its stable entry points and hashed
// assets are held to the same contract as this app's, whether or not this
// build bundles it.
// The script that chooses the light or the dark colors is this app's alone.
const headers = readFileSync(path.join(dist, '_headers'), 'utf8');
try {
  assertPwaCacheHeaders({
    additionalStablePaths: ['/theme.js'],
    text: headers,
  });
  assertPwaCacheHeaders({
    additionalStablePaths: [
      '/preview/',
      '/preview/index.html',
      '/architect-icon.png',
    ],
    nestedBases: ['/v8/'],
    text: headers,
  });
  assertLegacyRedirects(
    legacyArchitect,
    readFileSync(path.join(dist, '_redirects'), 'utf8'),
  );
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

// The Development protocol is offered only in `vite dev` (Home.tsx), so none
// of it — its JSON or its media, a ~24 MB video among them — belongs in a
// production build. An eager asset glob emits its files even when no code path
// reaches them, so this is checked against the output, not the source.
try {
  assertNoDevelopmentProtocol(dist);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

let sw;
try {
  sw = readFileSync(path.join(dist, 'sw.js'), 'utf8');
} catch {
  fail('missing dist/sw.js');
}

const packageJson = JSON.parse(
  readFileSync(path.join(appRoot, 'package.json'), 'utf8'),
);
const expectedPrecachePrefixStart = `architect-${packageJson.version}-`;
const precachePrefix = sw.match(
  /setCacheNameDetails\(\{prefix:"([^"]+)"\}\)/,
)?.[1];
const buildId = precachePrefix?.slice(expectedPrecachePrefixStart.length);
const isTurboBuildId = /^turbo-[a-f\d]{16}$/.test(buildId ?? '');
const isDirectBuildId =
  /^direct-[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(
    buildId ?? '',
  );
if (
  !precachePrefix?.startsWith(expectedPrecachePrefixStart) ||
  (!isTurboBuildId && !isDirectBuildId)
) {
  fail(
    `precache is not isolated to app version ${packageJson.version} and its build artifact`,
  );
}
if (/\.clientsClaim\(\)/.test(sw)) {
  fail('generated worker claims clients loaded by an older app bundle');
}
if (/\.cleanupOutdatedCaches\(\)/.test(sw)) {
  fail('generated worker deletes precaches still needed by older clients');
}
const reclamationFile = `pwa-cache-reclamation-${precachePrefix}.js`;
if (!sw.includes(reclamationFile)) {
  fail('generated worker does not import its build-specific cache reclaimer');
}
let reclamationWorker;
try {
  reclamationWorker = readFileSync(path.join(dist, reclamationFile), 'utf8');
} catch {
  fail(`missing dist/${reclamationFile}`);
}
if (
  !reclamationWorker.includes(`const currentBuildId = "${precachePrefix}"`) ||
  !reclamationWorker.includes('includeUncontrolled: true') ||
  !reclamationWorker.includes('if (!leasedBuildIds) return;') ||
  !reclamationWorker.includes('data.type !== leaseResponseType') ||
  !reclamationWorker.includes('caches.delete(cacheName)')
) {
  fail(
    'cache reclaimer does not require complete build leases before deletion',
  );
}
if (
  [...reclamationWorker.matchAll(/self\.registration\.waiting/g)].length < 2 ||
  [...reclamationWorker.matchAll(/self\.registration\.installing/g)].length <
    2 ||
  [...reclamationWorker.matchAll(/readActiveBuild\(\)/g)].length < 2
) {
  fail('cache reclaimer does not recheck worker ownership and pending updates');
}
const legacyPrecacheEntries = findLegacyPrecacheEntries(sw);
if (legacyPrecacheEntries.length > 0) {
  fail(
    `Architect 8 is in this app's precache: ${legacyPrecacheEntries.join(', ')}`,
  );
}
// The root build shares its origin with Architect 8 at /v8/, whose
// 'architect-v8-' caches also start with 'architect-'. Its reclaimer must leave
// those caches and /v8/ windows alone; the /v8/ build itself hosts no nested app.
const hostsArchitect8 = !precachePrefix.startsWith('architect-v8-');
const expectedForeignCachePrefixes = hostsArchitect8 ? ['architect-v8-'] : [];
const expectedForeignScopePaths = hostsArchitect8 ? ['/v8/'] : [];
if (
  !reclamationWorker.includes(
    `const foreignCachePrefixes = ${JSON.stringify(expectedForeignCachePrefixes)};`,
  ) ||
  !reclamationWorker.includes(
    `const foreignScopePaths = ${JSON.stringify(expectedForeignScopePaths)};`,
  ) ||
  !reclamationWorker.includes('!isForeignCacheName(cacheName)') ||
  !reclamationWorker.includes('!isForeignScopePath(clientUrl.pathname)')
) {
  fail(
    'cache reclaimer does not leave the nested Architect 8 caches and windows alone',
  );
}
for (const f of [
  'manifest.webmanifest',
  'pwa-192x192.png',
  'pwa-512x512.png',
]) {
  try {
    readFileSync(path.join(dist, f));
  } catch {
    fail(`missing dist/${f}`);
  }
}

// generateSW inlines the precache manifest as an array of { url, revision }
// entries; collect every precached critical-asset URL.
const precached = new Set(
  [...sw.matchAll(/["']([^"']+\.(?:js|webp|woff2))["']/g)].map((m) =>
    m[1].replace(/^\/+/, ''),
  ),
);

let assetFiles = [];
try {
  assetFiles = await readdir(path.join(dist, 'assets'));
} catch {
  fail('missing dist/assets');
}
const jsAssets = assetFiles
  .filter((f) => f.endsWith('.js'))
  .map((f) => `assets/${f}`);
if (jsAssets.length === 0) fail('no JS chunks emitted to dist/assets');
// The bundled font faces are precached: the installing page is not controlled
// by the worker, so a runtime cache never sees them before the first offline
// launch, and a face is not even requested until text needs it.
const fontAssets = assetFiles
  .filter((f) => f.endsWith('.woff2'))
  .map((f) => `assets/${f}`);
if (fontAssets.length === 0) {
  fail('no .woff2 fonts emitted to dist/assets');
}
const missingFonts = fontAssets.filter((url) => !precached.has(url));
if (missingFonts.length > 0) {
  fail(
    `font face(s) excluded from precache, so text that needs them falls back to a system font offline: ${missingFonts.join(', ')}`,
  );
}

// Source maps are emitted only to be uploaded to PostHog, and the upload
// deletes them (see vite.config.ts). One surviving here would publish the
// app's full source with the deploy.
const strayMaps = (await readdir(dist, { recursive: true })).filter((f) =>
  f.endsWith('.map'),
);
if (strayMaps.length > 0) {
  fail(`source map(s) left in dist: ${strayMaps.join(', ')}`);
}

// dist/v8 holds exactly the pinned Architect 8 (or nothing), under the cache
// prefix the reclaimer was checked above to leave alone. The recursive
// source-map check above covers it too.
const legacyArchitectV8 = loadLegacyAppV8(
  legacyArchitect,
  appRoot,
  loadEnv('production', appRoot, ''),
);
try {
  assertLegacyAppOutput({
    app: legacyArchitect,
    dist,
    resolution: legacyArchitectV8,
    foreignCachePrefixes: expectedForeignCachePrefixes,
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

const html = readFileSync(path.join(dist, 'index.html'), 'utf8');

// script-src is the backstop that keeps the PostHog relay — or any other
// origin — from ever supplying executable code, so the directive is compared
// whole rather than by prefix: `script-src 'self' https://…` has the prefix too.
const cspMeta = html.match(
  /<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/,
)?.[0];
const cspAttr = cspMeta?.match(/\bcontent="([^"]*)"/)?.[1];
if (cspAttr === undefined) {
  fail('Content-Security-Policy meta tag missing from dist/index.html');
}
// Vite HTML-escapes attribute values, and the entities end in ';', so decode
// before splitting on the directive separator.
const cspContent = cspAttr
  ?.replace(/&#39;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&');
const scriptSrc = cspContent
  ?.split(';')
  .map((directive) => directive.trim())
  .find((directive) => /^script-src(\s|$)/.test(directive));
if (scriptSrc !== "script-src 'self'") {
  fail(
    `script-src must be exactly 'self'; found ${scriptSrc ?? 'no script-src directive'}`,
  );
}

// The entry module (referenced by index.html) boots the app; it must be
// precached for an offline start. Derive it rather than hardcode the hash.
const entry = (html.match(/assets\/[^"']+\.js/) || [])[0];
if (!entry) fail('no entry chunk referenced in dist/index.html');
if (!precached.has(entry)) fail(`entry chunk excluded from precache: ${entry}`);

// The colors have to be chosen before the page is first drawn, also offline: by
// a plain script (a module runs too late), before any stylesheet or content.
const themeScript = html.indexOf('<script src="/theme.js"></script>');
if (themeScript === -1) {
  fail('dist/index.html does not load /theme.js as a blocking script');
}
if (themeScript > html.search(/<link\b[^>]*rel="stylesheet"|<body/)) {
  fail('dist/index.html loads /theme.js after its styles or its content');
}
if (!precached.has('theme.js')) fail('theme.js excluded from precache');
if (
  !readFileSync(path.join(dist, 'preview/index.html'), 'utf8').includes(
    '<script src="/theme.js"></script>',
  )
) {
  fail('dist/preview/index.html does not load /theme.js');
}

if (!/url:"preview\/index\.html"/.test(sw)) {
  fail('preview/index.html missing from precache manifest');
}

const previewRouteIndex = sw.indexOf('pathname.startsWith("/preview/")');
const freshShellMatcher = /![$\w]+\.pathname\.startsWith\("\/preview\/"\)/g;
freshShellMatcher.lastIndex = Math.max(previewRouteIndex, 0);
const freshShellRoute = freshShellMatcher.exec(sw);
if (previewRouteIndex === -1 || freshShellRoute?.index === undefined) {
  fail('missing preview/fresh-shell navigation routes');
}

const assetHandoffRouteIndex = sw.indexOf(
  'pathname.startsWith("/assets/")',
  freshShellRoute.index,
);
const imageRouteIndex = sw.indexOf('cacheName:"architect-images"');
if (imageRouteIndex === -1 || imageRouteIndex < freshShellRoute.index) {
  fail('missing architect image-cache route after navigation routes');
}
if (assetHandoffRouteIndex === -1 || assetHandoffRouteIndex > imageRouteIndex) {
  fail('missing exact-hash asset handoff route after navigation routes');
}

const imageRouteEnd = sw.indexOf(
  'cacheName:"architect-fonts"',
  imageRouteIndex,
);
const imageRouteSource = sw.slice(
  Math.max(freshShellRoute.index, imageRouteIndex - 600),
  imageRouteEnd,
);
if (imageRouteEnd === -1 || !imageRouteSource.includes('&&![')) {
  fail('architect image-cache route does not exclude stable PWA icons');
}
for (const stableIconPath of [
  '/apple-touch-icon-180x180.png',
  '/pwa-64x64.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/maskable-icon-512x512.png',
  '/architect-icon.png',
]) {
  if (!imageRouteSource.includes(`"${stableIconPath}"`)) {
    fail(`architect image-cache route includes stable icon ${stableIconPath}`);
  }
}
try {
  assertLegacyRouteExclusions({
    app: legacyArchitect,
    freshShell: routeMatcherAt(sw, freshShellRoute.index),
    image: routeMatcherAt(sw, imageRouteIndex),
    font: routeMatcherAt(sw, imageRouteEnd),
    // Architect's image route has always matched every origin; only its font
    // route is held to same-origin requests.
    sameOriginRoutes: ['font'],
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

const previewRoute = sw.slice(previewRouteIndex, freshShellRoute.index);
const freshShellRouteSource = sw.slice(
  freshShellRoute.index,
  assetHandoffRouteIndex,
);
const assetHandoffRouteSource = sw.slice(
  assetHandoffRouteIndex,
  imageRouteIndex,
);
const assertCurrentPrecacheFallback = (route, fallbackURL, name) => {
  if (!/\.NetworkOnly\(\{plugins:\[/.test(route)) {
    fail(`${name} navigation does not use the non-caching network strategy`);
  }
  if (!/new AbortController/.test(route) || !/3e3/.test(route)) {
    fail(`${name} navigation lost its three-second offline bound`);
  }
  if (
    !/fetchDidSucceed/.test(route) ||
    !/fetchDidFail/.test(route) ||
    !/clearTimeout/.test(route)
  ) {
    fail(`${name} navigation does not clear its completed request timeout`);
  }
  const fallbackPattern = new RegExp(
    `\\.PrecacheFallbackPlugin\\(\\{fallbackURL:"${fallbackURL.replaceAll('.', '\\.')}"\\}\\)`,
  );
  if (!fallbackPattern.test(route)) {
    fail(`${name} navigation does not use the active worker's precache`);
  }
};

assertCurrentPrecacheFallback(previewRoute, 'preview/index.html', 'preview');
assertCurrentPrecacheFallback(
  freshShellRouteSource,
  'index.html',
  'fresh-shell',
);
if (/\.NetworkFirst\(/.test(previewRoute + freshShellRouteSource)) {
  fail('navigation runtime-caches HTML from a different app bundle');
}
if (
  /caches\.match|Reflect\.get\(globalThis,"caches"\)/.test(
    previewRoute + freshShellRouteSource,
  )
) {
  fail('navigation fallback searches retained precaches globally');
}
if (
  !/\/assets\//.test(assetHandoffRouteSource) ||
  !/js\|css/.test(assetHandoffRouteSource) ||
  !/4x3/.test(assetHandoffRouteSource) ||
  !/webp/.test(assetHandoffRouteSource) ||
  !/caches\.match|Reflect\.get\(globalThis,"caches"\)/.test(
    assetHandoffRouteSource,
  ) ||
  !/fetch\(/.test(assetHandoffRouteSource)
) {
  fail(
    'old-bundle JS/CSS and stage-preview WebPs cannot fall back to retained precaches',
  );
}
if (/index\.html/.test(assetHandoffRouteSource)) {
  fail('exact-hash asset handoff must not search retained HTML shells');
}

// globIgnores covers only v8/, so every chunk in dist/assets should be precached; an excluded one
// exceeded the size limit and would 404 offline.
const excluded = jsAssets.filter((u) => !precached.has(u));
if (excluded.length > 0) {
  fail(
    `JS chunk(s) excluded from precache (over the size limit?): ${excluded.join(', ')}`,
  );
}

console.log(
  `PWA build ok: ${precachePrefix} retained independently; no Development protocol; ${legacyArchitectV8.bundled ? `Architect ${legacyArchitectV8.pin.version} bundled at /v8/ outside the precache` : `no Architect 8 bundled (${legacyArchitectV8.reason})`}, /v8/ left to its own worker; active-precache navigation fallbacks + exact-hash old-bundle JS/CSS and stage-preview handoff; no client claim; lease-gated old-precache cleanup; entry ${entry} + all ${jsAssets.length} JS chunks and ${fontAssets.length} font faces precached`,
);
