// Stage 2 (PRIVILEGED) of the Dependabot `@effect/*` alignment.
//
// Runs from the DEFAULT branch after the unprivileged compute stage, like
// dependabot-age-apply.mjs. The compute stage moved the `@effect/*` catalog
// entries to `effect`'s version and resolved a lockfile for them. This script
// makes the same catalog edit itself on the Dependabot branch, checks that
// the lockfile it was handed records exactly that edit, and pushes both.
//
// The Dependabot branch is only checked out as data. `alignEffectCatalog` is
// imported before the switch, so it is the default branch's copy that runs.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import { alignEffectCatalog } from '../../scripts/ci/effect-catalog.mjs';

const REQUEST_DIR = 'effect-sync';
const WORKSPACE = 'pnpm-workspace.yaml';
const LOCKFILE = 'pnpm-lock.yaml';

if (
  !existsSync(`${REQUEST_DIR}/pr.json`) ||
  !existsSync(`${REQUEST_DIR}/${LOCKFILE}`)
) {
  console.log('No alignment request artifact — nothing to do.');
  process.exit(0);
}

const { number, headRef } = JSON.parse(
  readFileSync(`${REQUEST_DIR}/pr.json`, 'utf8'),
);
if (!Number.isInteger(number) || !/^dependabot\/[\w./-]+$/.test(headRef)) {
  console.error('Refusing to apply — malformed PR metadata.');
  process.exit(1);
}

const lockfile = readFileSync(`${REQUEST_DIR}/${LOCKFILE}`, 'utf8');
if (!lockfile.startsWith('lockfileVersion:')) {
  console.error('Refusing to apply — the lockfile artifact is not a lockfile.');
  process.exit(1);
}

execFileSync('git', ['fetch', '--no-tags', 'origin', headRef], {
  stdio: 'inherit',
});
execFileSync('git', ['switch', '-C', 'dependabot-effect-apply', 'FETCH_HEAD'], {
  stdio: 'inherit',
});

const { text, version, moved } = alignEffectCatalog(
  readFileSync(WORKSPACE, 'utf8'),
);
if (moved.length === 0) {
  console.log('The branch already pins every @effect/* entry to effect.');
  process.exit(0);
}

// The lockfile must resolve `effect` and every entry this edit moves to the
// version the catalog now names. `@effect/platform-node-shared` is only an
// override, not a catalog dependency, so check the `packages:` keys, which
// every resolved package has.
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const unresolved = ['effect', ...moved.map(({ name }) => name)].filter(
  (name) =>
    !new RegExp(`\\n {2}'?${escape(`${name}@${version}`)}'?:\\n`).test(
      lockfile,
    ),
);
if (unresolved.length > 0) {
  console.error(
    `Refusing to apply — the lockfile does not resolve ${unresolved.join(', ')} to ${version}.`,
  );
  process.exit(1);
}

writeFileSync(WORKSPACE, text);
writeFileSync(LOCKFILE, lockfile);

const list = moved.map(({ name }) => name).join(', ');
execFileSync('git', ['config', 'user.name', 'github-actions[bot]'], {
  stdio: 'inherit',
});
execFileSync(
  'git',
  [
    'config',
    'user.email',
    '41898282+github-actions[bot]@users.noreply.github.com',
  ],
  { stdio: 'inherit' },
);
execFileSync('git', ['add', WORKSPACE, LOCKFILE], { stdio: 'inherit' });
execFileSync(
  'git',
  [
    'commit',
    '-m',
    `chore(deps): move the @effect/* packages to ${version}`,
    '-m',
    `Dependabot moved effect to ${version} without ${list}, which the catalog pins to the same version.`,
  ],
  { stdio: 'inherit' },
);
execFileSync('git', ['push', 'origin', `HEAD:${headRef}`], {
  stdio: 'inherit',
});
console.log(`Pushed the @effect/* alignment to PR #${number}: ${list}.`);
