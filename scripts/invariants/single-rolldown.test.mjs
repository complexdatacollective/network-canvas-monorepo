import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';
import { parse } from 'yaml';

// unplugin, @formatjs/unplugin and the packages built on them take rolldown as
// an optional peer, and pnpm resolves such a package once per rolldown version
// it meets. A second rolldown in the tree therefore gives @codaco/app-i18n two
// instances with separate React contexts, and shared UI no longer reads the
// locale that the interview provides. See the `electron-vite>rolldown`
// override in pnpm-workspace.yaml.

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

test('the lockfile resolves a single rolldown version', () => {
  const lockfile = parse(
    readFileSync(path.join(repoRoot, 'pnpm-lock.yaml'), 'utf8'),
  );
  const versions = Object.keys(lockfile.packages ?? {})
    .map((key) => /^rolldown@([^(]+)$/.exec(key)?.[1])
    .filter((version) => version !== undefined);

  assert.equal(
    versions.length,
    1,
    `pnpm-lock.yaml resolves rolldown ${versions.join(', ')}; move the electron-vite>rolldown override in pnpm-workspace.yaml to Vite's rolldown`,
  );
});
