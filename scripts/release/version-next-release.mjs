#!/usr/bin/env node
// Runs `changeset version` in the working directory if the normal release lane
// has a changeset. `changeset version` fails when `.changeset/` has none, which
// is the usual state of the Version Packages pull request and of `main` after
// a release: the packages already have their next versions.
//
// Usage: node scripts/release/version-next-release.mjs
import { spawnSync } from 'node:child_process';

import { normalLaneChangesets } from './check-version-packages-freshness.mjs';

const pending = normalLaneChangesets(process.cwd());

if (pending.length === 0) {
  console.log(
    'No normal-lane changeset is pending: the packages already have the versions of the next release.',
  );
} else {
  const result = spawnSync('pnpm', ['exec', 'changeset', 'version'], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
