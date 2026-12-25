// The image build type-checks every source file that `.dockerignore` lets
// through, so a file that imports one of those left out stops the release.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, matchesGlob } from 'node:path';

import { test } from 'vitest';

const app = 'apps/fresco';

// Not part of the TypeScript program of the app, or not mirrored at all.
const OUTSIDE_THE_BUILD = /^(\.storybook|schema-8|release-test)\//;

const patterns = readFileSync(join(app, '.dockerignore'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => ({
    keep: line.startsWith('!'),
    glob: line.replace(/^!/, '').replace(/\/$/, ''),
  }));

/** Whether Docker leaves the file out: the last pattern that matches decides. */
const isLeftOut = (path) =>
  patterns.reduce(
    (leftOut, { keep, glob }) =>
      matchesGlob(path, glob) || matchesGlob(path, `${glob}/**`)
        ? !keep
        : leftOut,
    false,
  );

const files = execFileSync('git', ['ls-files', '.'], {
  cwd: app,
  encoding: 'utf8',
})
  .split('\n')
  .filter((path) => path !== '' && !OUTSIDE_THE_BUILD.test(path));
const known = new Set(files);

const resolveInApp = (from, specifier) => {
  const target = specifier.startsWith('~/')
    ? specifier.slice(2)
    : join(dirname(from), specifier);
  return ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx']
    .map((ending) => target + ending)
    .find((path) => known.has(path));
};

const missingFrom = (path) =>
  [
    ...readFileSync(join(app, path), 'utf8').matchAll(
      /(?:from|import|import\()\s*'([^']+)'/g,
    ),
  ]
    .map(([, specifier]) => specifier)
    .filter((specifier) => {
      // The test kit of a workspace package is neither published nor vendored.
      if (/^@codaco\/[^/]+\/testing(\/|$)/.test(specifier)) return true;
      if (!/^(~|\.{1,2})\//.test(specifier)) return false;
      const target = resolveInApp(path, specifier);
      return target !== undefined && isLeftOut(target);
    })
    .map((specifier) => `${path} imports ${specifier}`);

test('no file in the Fresco image build imports a file that is left out of it', () => {
  const sources = files.filter(
    (path) => /\.[cm]?[jt]sx?$/.test(path) && !isLeftOut(path),
  );
  assert.ok(sources.includes('app/layout.tsx'));
  assert.ok(isLeftOut('lib/protocol/__tests__/lineage.test.ts'));
  assert.deepEqual(sources.flatMap(missingFrom), []);
});
