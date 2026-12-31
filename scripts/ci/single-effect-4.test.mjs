import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { test } from 'vitest';
import { parse } from 'yaml';

// Services are matched by identity, so two copies of Effect 4 do not see each
// other's services. The typecheck reports duplicates, but apps/fresco/tsconfig.json
// allows them for UploadThing's Effect 3, which would hide a second Effect 4.
const assertSingleEffect4 = (lockfile) => {
  const versions = Object.keys(lockfile.packages ?? {})
    .map((key) => /^effect@(4\.[^(]+)$/.exec(key)?.[1])
    .filter((version) => version !== undefined);

  assert.equal(
    versions.length,
    1,
    `pnpm-lock.yaml must contain exactly one version of effect 4, but it contains ${versions.join(' and ') || 'none'}. Run \`pnpm why -r effect\` to find what asks for the others, and move it to the version in the catalog of pnpm-workspace.yaml.`,
  );
};

const readLockfile = () =>
  parse(readFileSync(new URL('../../pnpm-lock.yaml', import.meta.url), 'utf8'));

test('the lockfile contains exactly one version of effect 4', () => {
  assertSingleEffect4(readLockfile());
});

test('a second version of effect 4, or none, is refused', () => {
  const second = readLockfile();
  second.packages['effect@4.0.6'] = {};
  assert.throws(
    () => assertSingleEffect4(second),
    /exactly one version of effect 4, but it contains .*4\.0\.6/,
  );

  const none = readLockfile();
  for (const key of Object.keys(none.packages)) {
    if (key.startsWith('effect@4.')) delete none.packages[key];
  }
  assert.throws(() => assertSingleEffect4(none), /but it contains none/);
});
