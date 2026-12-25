// `next build` type-checks every source file of the mirrored tree, in the
// container image and in the forks that researchers deploy on Netlify or
// Vercel. A file that imports one that the mirror leaves out stops the build.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob, relative } from 'node:path';

import { afterAll, beforeAll, test } from 'vitest';

const app = 'apps/fresco';

// Not part of the TypeScript program of the app.
const OUTSIDE_THE_BUILD = /^(\.|schema-8\/|vendor\/|lib\/db\/generated\/)/;

let directory;
let stage;
let sources;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'fresco-sources-'));
  stage = join(directory, 'stage');
  execFileSync(
    'node',
    [
      'scripts/release/mirror-app.mjs',
      '--app',
      app,
      '--repo',
      'unused/local-mirror',
      '--version',
      '0.0.0',
      '--stage-only',
    ],
    { env: { ...process.env, MIRROR_STAGE_DIR: stage }, stdio: 'pipe' },
  );
  sources = readdirSync(stage, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
    .map((entry) => relative(stage, join(entry.parentPath, entry.name)))
    .filter((path) => !OUTSIDE_THE_BUILD.test(path));
}, 60_000);

afterAll(() => rmSync(directory, { recursive: true, force: true }));

const resolveIn = (root, from, specifier) => {
  const target = specifier.startsWith('~/')
    ? specifier.slice(2)
    : join(dirname(from), specifier);
  return ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx']
    .map((ending) => join(root, target + ending))
    .find((path) => existsSync(path) && statSync(path).isFile());
};

const missingFrom = (path) =>
  [
    ...readFileSync(join(stage, path), 'utf8').matchAll(
      /(?:from|import|import\()\s*'([^']+)'/g,
    ),
  ]
    .map(([, specifier]) => specifier)
    .filter((specifier) => {
      // The test kit of a workspace package is neither published nor vendored.
      if (/^@codaco\/[^/]+\/testing(\/|$)/.test(specifier)) return true;
      if (!/^(~|\.{1,2})\//.test(specifier)) return false;
      return (
        resolveIn(app, path, specifier) !== undefined &&
        resolveIn(stage, path, specifier) === undefined
      );
    })
    .map((specifier) => `${path} imports ${specifier}`);

test('no source file of the mirrored Fresco imports a file that the mirror leaves out', () => {
  assert.ok(sources.includes('app/layout.tsx'));
  assert.deepEqual(sources.flatMap(missingFrom), []);
});

// The build of the image in CI then covers Netlify and Vercel too: all of them
// type-check the same files.
test('Docker leaves no source file of the mirrored Fresco out of the image build', () => {
  const patterns = readFileSync(join(stage, '.dockerignore'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => ({
      keep: line.startsWith('!'),
      glob: line.replace(/^!/, '').replace(/\/$/, ''),
    }));
  // The last pattern that matches decides.
  const isLeftOut = (path) =>
    patterns.reduce(
      (leftOut, { keep, glob }) =>
        matchesGlob(path, glob) || matchesGlob(path, `${glob}/**`)
          ? !keep
          : leftOut,
      false,
    );
  assert.ok(isLeftOut('node_modules/next/index.js'));
  assert.deepEqual(sources.filter(isLeftOut), []);
});
