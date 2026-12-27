#!/usr/bin/env node
// Requests every page of a running Fresco image and fails if one answers with
// a server error, or if the server's log reports a module that it could not
// load. Next copies into the image only the files that it traced for each
// page, so a module it missed is found when the page is requested, not when
// the image is built.
//
// The routes come from the image's own route manifest, which must contain every
// page of the source, so a new page is checked without being named here. Nobody is signed in: Next loads the
// modules of a page before the page decides to redirect.
//
// Usage: node apps/fresco/release-test/scripts/check-image-pages.mjs <container> <origin>
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROUTE_MANIFEST = '/app/.next/server/app-paths-manifest.json';
const APP_DIR = fileURLToPath(new URL('../../app', import.meta.url));

// The pages in Fresco's `app` directory, as the route manifest names them.
export const sourcePages = (appDir) =>
  readdirSync(appDir, { encoding: 'utf8', recursive: true })
    .map((file) => `/${file}`)
    .filter((file) => file.endsWith('/page.tsx'))
    .map((file) => file.slice(0, -'.tsx'.length))
    .toSorted((a, b) => a.localeCompare(b));

// `/(setup)/interview/[id]/page` is served at `/interview/<id>`.
export function pagePaths(manifest) {
  const paths = Object.keys(manifest)
    .filter(
      (route) => route.endsWith('/page') && route !== '/_global-error/page',
    )
    .map((route) => {
      const segments = route
        .split('/')
        .slice(1, -1)
        .filter((segment) => !/^(?:\(.*\)|@.*)$/.test(segment))
        .map((segment) => (segment.startsWith('[') ? 'ci-check' : segment));
      return `/${segments.join('/')}`;
    });
  if (paths.length === 0) {
    throw new Error('The route manifest of the image has no page.');
  }
  return [...new Set(paths)].toSorted((a, b) => a.localeCompare(b));
}

export const missingModules = (log) =>
  log
    .split('\n')
    .filter((line) =>
      /Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND|Failed to load external module/.test(
        line,
      ),
    )
    .map((line) => line.trim());

export async function waitUntilHealthy({
  origin,
  readLog,
  startTimeoutMs = 180_000,
  pollMs = 1_000,
}) {
  const deadline = Date.now() + startTimeoutMs;
  let last = 'no answer';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/health`, {
        signal: AbortSignal.timeout(5_000),
      });
      await response.arrayBuffer();
      if (response.ok) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error.message;
    }
    await sleep(pollMs);
  }
  throw new Error(
    `The image did not become healthy (${last}). The end of its log:\n${readLog().split('\n').slice(-60).join('\n')}`,
  );
}

export async function checkPages({
  origin,
  manifest,
  expectedPages,
  readLog,
  startTimeoutMs,
  pollMs,
}) {
  const paths = pagePaths(manifest);
  await waitUntilHealthy({ origin, readLog, startTimeoutMs, pollMs });
  const problems = expectedPages
    .filter((page) => !Object.hasOwn(manifest, page))
    .map((page) => `${page}: not in the image`);
  for (const path of paths) {
    try {
      const response = await fetch(`${origin}${path}`, {
        redirect: 'manual',
        signal: AbortSignal.timeout(60_000),
      });
      // The whole page: the part that needs the server is sent last.
      await response.arrayBuffer();
      if (response.status >= 500) {
        problems.push(`${path}: HTTP ${response.status}`);
      }
    } catch (error) {
      problems.push(`${path}: ${error.message}`);
    }
  }
  problems.push(...missingModules(readLog()));
  if (problems.length) {
    throw new Error(
      `The image does not serve every page:\n${problems.map((p) => `  ${p}`).join('\n')}`,
    );
  }
  return paths;
}

function docker(args) {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(' ')} failed: ${result.stderr}`);
  }
  return result;
}

async function main([container, origin]) {
  if (!container || !origin) {
    throw new Error(
      'Usage: node apps/fresco/release-test/scripts/check-image-pages.mjs <container> <origin>',
    );
  }
  const readLog = () => {
    const { stdout, stderr } = docker(['logs', container]);
    return `${stdout}\n${stderr}`;
  };
  let manifest;
  try {
    manifest = JSON.parse(
      docker(['exec', container, 'cat', ROUTE_MANIFEST]).stdout,
    );
  } catch (error) {
    throw new Error(`${error.message}\nIts log:\n${readLog()}`, {
      cause: error,
    });
  }
  const paths = await checkPages({
    origin,
    manifest,
    expectedPages: sourcePages(APP_DIR),
    readLog,
  });
  console.log(`The image serves ${paths.length} pages:\n${paths.join('\n')}`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
