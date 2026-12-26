// Runs the versioning step of the fresco-mirror-build job, as the workflow
// spells it, with the real Changesets CLI on small repositories.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { onTestFinished, test } from 'vitest';

import { getJob, getStep, readWorkflow } from '../ci/workflow-model.mjs';

const step = getStep(
  getJob(readWorkflow('ci-and-release.yml'), 'fresco-mirror-build'),
  { name: 'Give the packages the versions of the next release' },
);

const DOCS = "---\n'@codaco/documentation': minor\n---\n\nDocs.\n";
const LIBRARY = "---\n'@codaco/interview': minor\n---\n\nLibrary.\n";

const manifest = (name) =>
  JSON.stringify({ name, version: '1.0.0', private: true });

function runStep(changesets) {
  const root = mkdtempSync(join(tmpdir(), 'version-next-release-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const write = (file, contents) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), contents);
  };
  write('package.json', manifest('fixture'));
  write('pnpm-workspace.yaml', "packages:\n  - 'packages/*'\n");
  write('pnpm-lock.yaml', "lockfileVersion: '9.0'\n");
  write('packages/interview/package.json', manifest('@codaco/interview'));
  write('packages/docs/package.json', manifest('@codaco/documentation'));
  write('.changeset/README.md', 'readme');
  write(
    '.changeset/config.json',
    JSON.stringify({
      changelog: false,
      commit: false,
      access: 'public',
      baseBranch: 'main',
      privatePackages: { version: true, tag: false },
      ignore: ['@codaco/documentation'],
    }),
  );
  for (const [name, contents] of Object.entries(changesets)) {
    write(`.changeset/${name}.md`, contents);
  }
  symlinkSync(
    fileURLToPath(new URL('..', import.meta.url)),
    join(root, 'scripts'),
  );

  const { status, stdout, stderr } = spawnSync('bash', ['-ec', step.run], {
    cwd: root,
    encoding: 'utf8',
  });
  const version = (directory) =>
    JSON.parse(
      readFileSync(join(root, 'packages', directory, 'package.json'), 'utf8'),
    ).version;
  return {
    status,
    output: `${stdout}${stderr}`,
    versions: [version('interview'), version('docs')],
    left: Object.keys(changesets).filter((name) =>
      existsSync(join(root, '.changeset', `${name}.md`)),
    ),
  };
}

test('a tree without a changeset is versioned already and passes', () => {
  const { status, output, versions } = runStep({});
  assert.equal(status, 0, output);
  assert.deepEqual(versions, ['1.0.0', '1.0.0']);
});

test('changesets of a separately gated product are left alone', () => {
  const { status, output, versions, left } = runStep({ docs: DOCS });
  assert.equal(status, 0, output);
  assert.deepEqual(versions, ['1.0.0', '1.0.0']);
  assert.deepEqual(left, ['docs']);
});

test('a normal-lane changeset gives its package the next version', () => {
  const { status, output, versions, left } = runStep({
    docs: DOCS,
    library: LIBRARY,
  });
  assert.equal(status, 0, output);
  assert.deepEqual(versions, ['1.1.0', '1.0.0']);
  assert.deepEqual(left, ['docs']);
});

test('a failure of `changeset version` fails the step', () => {
  const { status, output } = runStep({
    unknown: "---\n'@codaco/renamed': minor\n---\n\nRenamed.\n",
  });
  assert.notEqual(status, 0, output);
  assert.match(output, /@codaco\/renamed/);
});
