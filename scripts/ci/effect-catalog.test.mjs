import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

import {
  ageExemptions,
  alignEffectCatalog,
  withAgeExemptions,
} from './effect-catalog.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const workspace = (catalog) =>
  [
    'packages:',
    '  - apps/*',
    '',
    'catalog:',
    ...catalog,
    '',
    'overrides:',
    "  '@effect/platform-node-shared': 'catalog:'",
    '',
  ].join('\n');

test('the committed catalog pins every @effect/* package to effect', () => {
  const { version, moved } = alignEffectCatalog(
    readFileSync(join(REPO_ROOT, 'pnpm-workspace.yaml'), 'utf8'),
  );
  assert.deepEqual(
    moved,
    [],
    `run \`node scripts/ci/effect-catalog.mjs write\` to move them to ${version}, then \`pnpm install\``,
  );
});

test('moves the entries Dependabot left behind, and keeps comments and quoting', () => {
  const before = workspace([
    "  '@base-ui/react': ~1.9.0",
    '  # A comment between entries stays.',
    "  '@effect/sql-pg': 4.1.5",
    "  '@effect/vitest': 4.1.5 # trailing",
    '  effect: 4.1.6',
    '  electron: ^45.0.0',
  ]);
  const { text, version, moved } = alignEffectCatalog(before);

  assert.equal(version, '4.1.6');
  assert.deepEqual(moved, [
    { name: '@effect/sql-pg', from: '4.1.5' },
    { name: '@effect/vitest', from: '4.1.5' },
  ]);
  assert.equal(
    text,
    workspace([
      "  '@base-ui/react': ~1.9.0",
      '  # A comment between entries stays.',
      "  '@effect/sql-pg': 4.1.6",
      "  '@effect/vitest': 4.1.6 # trailing",
      '  effect: 4.1.6',
      '  electron: ^45.0.0',
    ]),
  );
});

test('changes nothing outside the default catalog', () => {
  const before = workspace(["  '@effect/sql-pg': 4.1.6", '  effect: 4.1.6']);
  assert.equal(alignEffectCatalog(before).text, before);
});

test('refuses a catalog without an exact effect version', () => {
  assert.throws(
    () => alignEffectCatalog(workspace(["  '@effect/sql-pg': 4.1.5"])),
    /no `effect` entry/,
  );
  assert.throws(
    () => alignEffectCatalog(workspace(['  effect: ^4.1.6'])),
    /exact version/,
  );
});

test('adds age exemptions after the existing ones, once each', () => {
  const before = [
    'minimumReleaseAge: 1440',
    'minimumReleaseAgeExclude:',
    "  - '@next/env@16.3.8'",
    '  - effect@4.0.6',
    '',
  ].join('\n');
  const after = withAgeExemptions(before, [
    'effect@4.0.6',
    '@effect/sql-pg@4.1.6',
    '@effect/sql-pg@4.1.6',
  ]);
  assert.deepEqual(ageExemptions(after), [
    '@next/env@16.3.8',
    'effect@4.0.6',
    '@effect/sql-pg@4.1.6',
  ]);
  assert.equal(after.split('\n').at(-2), "  - '@effect/sql-pg@4.1.6'");
});

test('reads the entries pnpm writes for several versions of a package', () => {
  const text = [
    'minimumReleaseAgeExclude:',
    "  - '@effect/platform-node@4.0.6 || 4.1.6'",
    '  - effect@4.0.6 || 4.1.6',
    "  - '@effect/sql-pg@4.1.6'",
    'trustPolicy: no-downgrade',
  ].join('\n');
  assert.deepEqual(ageExemptions(text), [
    '@effect/platform-node@4.0.6',
    '@effect/platform-node@4.1.6',
    'effect@4.0.6',
    'effect@4.1.6',
    '@effect/sql-pg@4.1.6',
  ]);
  assert.equal(withAgeExemptions(text, ['effect@4.1.6']), text);
});
