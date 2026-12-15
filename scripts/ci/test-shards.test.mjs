import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

import {
  assertShardCoverage,
  shardedPackages,
  shardFilters,
  splitSuites,
  STORYBOOK_SHARDS,
  TEST_SHARDS,
  workspaceTestPackages,
} from './test-shards.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(scriptDir, 'test-shards.mjs');
const REPO_ROOT = resolve(scriptDir, '..', '..');

test('every workspace test suite belongs to exactly one shard', () => {
  // The whole point of the guard: a package that gains a `test` script but no
  // bucket is negated by every shard, so no shard runs it and CI stays green
  // while the suite silently stops executing.
  assert.doesNotThrow(() => assertShardCoverage());
});

test('a shard negates every test package it does not own, and none it does', () => {
  const all = workspaceTestPackages(REPO_ROOT);
  for (const { shard, packages } of TEST_SHARDS) {
    const owned = new Set(packages.map((p) => p.name));
    const filters = shardFilters(shard, all);
    assert.deepEqual(
      filters,
      all.filter((name) => !owned.has(name)).map((name) => `--filter=!${name}`),
      `shard ${shard} negates exactly its complement`,
    );
    for (const name of owned) {
      assert.ok(
        !filters.includes(`--filter=!${name}`),
        `shard ${shard} does not negate ${name}, which it owns`,
      );
    }
  }
});

test('the shards partition the workspace suites with no overlap or gap', () => {
  const assigned = shardedPackages();
  assert.equal(
    assigned.length,
    new Set(assigned).size,
    'no package is assigned twice',
  );
  const all = workspaceTestPackages(REPO_ROOT);
  assert.deepEqual(
    assigned.toSorted(),
    all.toSorted(),
    'the buckets cover every workspace test suite',
  );
});

test('an unassigned test package fails the coverage check', () => {
  assert.throws(
    () =>
      assertShardCoverage([
        ...workspaceTestPackages(REPO_ROOT),
        '@codaco/newcomer',
      ]),
    /belong to no test shard/,
  );
});

test('an unknown shard number is refused rather than running everything', () => {
  assert.throws(() => shardFilters(9999), /unknown test shard/);
});

test('the CLI prints one filter per line and fails closed on a bad shard', () => {
  const ok = spawnSync(process.execPath, [SCRIPT, 'filters', '1'], {
    encoding: 'utf8',
  });
  assert.equal(ok.status, 0, ok.stderr);
  const lines = ok.stdout.trim().split('\n');
  assert.deepEqual(lines, shardFilters(1));
  for (const line of lines) {
    assert.match(line, /^--filter=!\S+$/);
  }

  const bad = spawnSync(process.execPath, [SCRIPT, 'filters', 'nope'], {
    encoding: 'utf8',
  });
  assert.notEqual(bad.status, 0, 'a non-numeric shard exits non-zero');
  assert.equal(bad.stdout.trim(), '', 'and prints no filters to consume');
});

test('the workspace scan reads pnpm-workspace.yaml rather than a fixed list', () => {
  const root = mkdtempSync(join(tmpdir(), 'test-shards-'));
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - libs/*\n');
  mkdirSync(join(root, 'libs', 'tested'), { recursive: true });
  mkdirSync(join(root, 'libs', 'untested'), { recursive: true });
  writeFileSync(
    join(root, 'libs', 'tested', 'package.json'),
    JSON.stringify({ name: '@x/tested', scripts: { test: 'vitest run' } }),
  );
  writeFileSync(
    join(root, 'libs', 'untested', 'package.json'),
    JSON.stringify({ name: '@x/untested', scripts: { build: 'tsc' } }),
  );

  assert.deepEqual(workspaceTestPackages(root), ['@x/tested']);
});

test('every storybook suite belongs to exactly one leg, and each leg negates its complement', () => {
  assert.doesNotThrow(() => assertShardCoverage(undefined, 'storybook'));
  const all = workspaceTestPackages(REPO_ROOT, 'test:storybook');
  assert.deepEqual(
    shardedPackages('storybook').toSorted(),
    all.toSorted(),
    'the legs cover every storybook suite',
  );
  for (const { shard, packages } of STORYBOOK_SHARDS) {
    const owned = new Set(packages.map((p) => p.name));
    assert.deepEqual(
      shardFilters(shard, all, 'storybook'),
      all.filter((name) => !owned.has(name)).map((name) => `--filter=!${name}`),
      `storybook leg ${shard} negates exactly its complement`,
    );
  }
});

test('a storybook suite with no leg fails the coverage check', () => {
  assert.throws(
    () =>
      assertShardCoverage(
        [...workspaceTestPackages(REPO_ROOT, 'test:storybook'), '@x/stories'],
        'storybook',
      ),
    /"test:storybook" script but belong to no storybook shard/,
  );
});

test('a split bucket must own exactly one package', () => {
  // The part argument is passed through turbo to every suite in the run, so a
  // second package in a split bucket would be split as well, silently.
  const split = TEST_SHARDS.find((s) => s.parts !== undefined);
  assert.ok(split, 'one bucket is split');
  // A package in no other bucket, so the duplicate check does not fire first.
  split.packages.push({ name: '@codaco/not-a-workspace-package', seconds: 10 });
  try {
    assert.throws(() => assertShardCoverage(), /must own exactly one package/);
  } finally {
    split.packages.pop();
  }
  assert.doesNotThrow(() => assertShardCoverage());
});

test('the split CLI lists each split suite with its part count', () => {
  const out = spawnSync(process.execPath, [SCRIPT, 'split'], {
    encoding: 'utf8',
  });
  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(out.stdout.trim().split('\n'), splitSuites());
  assert.deepEqual(splitSuites(), ['@codaco/protocol-builder 3']);
});
