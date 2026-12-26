import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { onTestFinished, test } from 'vitest';

import {
  assertCommitPinnedActionUses,
  assertFrescoPublisherContract,
  frescoWorkspaceYaml,
  mirrorCatalogEntries,
  seedMirror,
  vendorSharedVitestConfig,
  withCatalogOverrides,
} from './mirror-app.mjs';
import { parseCatalog } from './resolve-manifest.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'release', 'mirror-app.mjs');

test('Fresco publisher pins every external action to a commit SHA', () => {
  const workflowPath = join(
    REPO_ROOT,
    'apps',
    'fresco',
    '.github',
    'workflows',
    'docker-publish.yml',
  );
  assert.doesNotThrow(() =>
    assertCommitPinnedActionUses(
      workflowPath,
      readFileSync(workflowPath, 'utf8'),
    ),
  );
  assert.throws(
    () =>
      assertCommitPinnedActionUses(
        workflowPath,
        'steps:\n  - uses: docker/login-action@v4\n',
      ),
    /must pin every external action to a full commit SHA.*docker\/login-action@v4/,
  );
});

test('Fresco publisher must already match the mirror target', () => {
  const workflow = '.github/workflows/docker-publish.yml';
  const contents =
    'steps:\n  - uses: docker/login-action@dbcb813823bdd20940b903addbd779551569679f\n';

  assert.doesNotThrow(() =>
    assertFrescoPublisherContract({
      workflow,
      trackedWorkflows: [workflow],
      sourceContents: contents,
      targetContents: contents,
    }),
  );
  assert.throws(
    () =>
      assertFrescoPublisherContract({
        workflow,
        trackedWorkflows: [workflow, '.github/workflows/target-owned.yml'],
        sourceContents: contents,
        targetContents: contents,
      }),
    /must already contain exactly/,
  );
  assert.throws(
    () =>
      assertFrescoPublisherContract({
        workflow,
        trackedWorkflows: [workflow],
        sourceContents: contents,
        targetContents: 'name: Drifted publisher\n',
      }),
    /must already match the monorepo copy/,
  );
});

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

test('Fresco mirror keeps only its matching GHCR publisher workflow', () => {
  const directory = mkdtempSync(join(tmpdir(), 'fresco-mirror-test-'));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));

  const fresco = join(directory, 'fresco');
  const remote = join(directory, 'remote.git');
  const seed = join(directory, 'seed');
  mkdirSync(join(fresco, '.github', 'workflows'), { recursive: true });
  writeFileSync(
    join(fresco, 'package.json'),
    `${JSON.stringify({ name: 'fresco', version: '0.0.0' }, null, 2)}\n`,
  );
  writeFileSync(
    join(fresco, 'tsconfig.json'),
    `${JSON.stringify({ extends: '@codaco/tsconfig/web.json' }, null, 2)}\n`,
  );
  writeFileSync(join(fresco, '.github', 'FUNDING.yml'), 'github: codaco\n');
  const publisherWorkflow =
    'name: Publish container\nsteps:\n  - uses: docker/login-action@dbcb813823bdd20940b903addbd779551569679f\n';
  writeFileSync(
    join(fresco, '.github', 'workflows', 'docker-publish.yml'),
    publisherWorkflow,
  );
  writeFileSync(
    join(fresco, '.github', 'workflows', 'future-action.yaml'),
    'name: Future action\n',
  );
  mkdirSync(join(fresco, 'e2e', 'specs'), { recursive: true });
  writeFileSync(join(fresco, 'e2e', 'specs', 'undo.spec.ts'), 'export {};\n');

  mkdirSync(join(seed, '.github', 'workflows'), { recursive: true });
  git(directory, 'init', '--bare', '--initial-branch=main', remote);
  git(seed, 'init', '--initial-branch=main');
  git(seed, 'config', 'user.email', 'ci@example.com');
  git(seed, 'config', 'user.name', 'ci');
  writeFileSync(join(seed, 'README.md'), 'mirror target\n');
  writeFileSync(
    join(seed, '.github', 'workflows', 'docker-publish.yml'),
    publisherWorkflow,
  );
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'Initialize mirror target');
  git(seed, 'remote', 'add', 'origin', remote);
  git(seed, 'push', '-u', 'origin', 'main');

  execFileSync(
    'node',
    [
      SCRIPT,
      '--app',
      fresco,
      '--repo',
      'unused/local-mirror',
      '--version',
      '0.0.0',
      '--branch',
      'main',
    ],
    {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        GIT_AUTHOR_EMAIL: 'ci@example.com',
        GIT_AUTHOR_NAME: 'ci',
        MIRROR_REPO_URL: remote,
        MONOREPO_SHA: 'test-source-sha',
      },
      stdio: 'pipe',
    },
  );

  const mirroredPaths = git(
    directory,
    `--git-dir=${remote}`,
    'ls-tree',
    '-r',
    '--name-only',
    'main',
  ).split('\n');

  assert.ok(mirroredPaths.includes('.github/FUNDING.yml'));
  assert.ok(!mirroredPaths.some((path) => path.startsWith('e2e/')));
  assert.deepEqual(
    mirroredPaths.filter((path) => path.startsWith('.github/workflows/')),
    ['.github/workflows/docker-publish.yml'],
  );
  assert.equal(
    git(
      directory,
      `--git-dir=${remote}`,
      'show',
      'main:.github/workflows/docker-publish.yml',
    ),
    readFileSync(
      join(fresco, '.github', 'workflows', 'docker-publish.yml'),
      'utf8',
    ).trim(),
  );
});

// The hotfix lane stages in one job and publishes from another, so the job
// holding the push token never runs code from the branch it releases. The
// staged tree must therefore be enough on its own: `--publish-from` reads the
// app name and the publisher workflow from it, and pushes what `--stage-only`
// left behind.
test('a staged tree can be published later, from a checkout that never staged it', () => {
  const directory = mkdtempSync(join(tmpdir(), 'fresco-two-phase-'));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));

  const fresco = join(directory, 'fresco');
  const remote = join(directory, 'remote.git');
  const seed = join(directory, 'seed');
  const stage = join(directory, 'stage');
  mkdirSync(join(fresco, '.github', 'workflows'), { recursive: true });
  writeFileSync(
    join(fresco, 'package.json'),
    `${JSON.stringify({ name: 'fresco', version: '0.0.0' }, null, 2)}\n`,
  );
  writeFileSync(
    join(fresco, 'tsconfig.json'),
    `${JSON.stringify({ extends: '@codaco/tsconfig/web.json' }, null, 2)}\n`,
  );
  writeFileSync(join(fresco, 'app.ts'), 'export const staged = true;\n');
  // The branch's own publisher is stale: the external repository already
  // tracks a newer one, pre-applied there and on main since this branch's
  // tag. The lane stages main's copy, so the push still matches.
  const stalePublisher =
    'name: Publish container\nsteps:\n  - uses: docker/login-action@0000000000000000000000000000000000000000\n';
  const publisherWorkflow =
    'name: Publish container\nsteps:\n  - uses: docker/login-action@dbcb813823bdd20940b903addbd779551569679f\n';
  writeFileSync(
    join(fresco, '.github', 'workflows', 'docker-publish.yml'),
    stalePublisher,
  );
  const trustedPublisher = join(directory, 'main-docker-publish.yml');
  writeFileSync(trustedPublisher, publisherWorkflow);

  mkdirSync(join(seed, '.github', 'workflows'), { recursive: true });
  git(directory, 'init', '--bare', '--initial-branch=main', remote);
  git(seed, 'init', '--initial-branch=main');
  git(seed, 'config', 'user.email', 'ci@example.com');
  git(seed, 'config', 'user.name', 'ci');
  writeFileSync(join(seed, 'README.md'), 'mirror target\n');
  writeFileSync(
    join(seed, '.github', 'workflows', 'docker-publish.yml'),
    publisherWorkflow,
  );
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'Initialize mirror target');
  git(seed, 'remote', 'add', 'origin', remote);
  git(seed, 'push', '-u', 'origin', 'main');

  const stageArgs = (publisher) => [
    SCRIPT,
    '--app',
    fresco,
    '--repo',
    'unused/local-mirror',
    '--version',
    '0.0.0',
    '--branch',
    'main',
    '--publisher-workflow',
    publisher,
    '--stage-only',
  ];

  // Phase 1: no token. The trusted publisher is checked against the remote
  // now, so a mismatch surfaces here rather than at the push.
  const stagedSha = 'abcdef0123456789abcdef0123456789abcdef01';
  execFileSync('node', stageArgs(trustedPublisher), {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      MIRROR_STAGE_DIR: stage,
      MIRROR_REPO_URL: remote,
      MONOREPO_SHA: stagedSha,
    },
    stdio: 'pipe',
  });
  assert.ok(existsSync(join(stage, 'app.ts')));
  // The image is built without the tree's .git, so the commit it reports is
  // the one recorded here.
  assert.equal(
    readFileSync(join(stage, 'source-commit'), 'utf8'),
    `${stagedSha}\n`,
  );
  assert.equal(
    readFileSync(
      join(stage, '.github', 'workflows', 'docker-publish.yml'),
      'utf8',
    ),
    publisherWorkflow,
  );
  assert.ok(!existsSync(join(stage, '.git')));

  // Staging the branch's stale publisher is refused up front.
  assert.throws(
    () =>
      execFileSync(
        'node',
        stageArgs(join(fresco, '.github', 'workflows', 'docker-publish.yml')),
        {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            MIRROR_STAGE_DIR: join(directory, 'stale-stage'),
            MIRROR_REPO_URL: remote,
          },
          stdio: 'pipe',
        },
      ),
    /must already match the monorepo copy/,
  );

  // Phase 2: only the staged tree and the remote.
  const outputPath = join(directory, 'github-output');
  writeFileSync(outputPath, '');
  const publishArgs = [
    SCRIPT,
    '--publish-from',
    stage,
    '--expect-app',
    'fresco',
    '--repo',
    'unused/local-mirror',
    '--version',
    '0.0.0',
    '--branch',
    'main',
  ];
  const publishEnv = {
    ...process.env,
    GIT_AUTHOR_EMAIL: 'ci@example.com',
    GIT_AUTHOR_NAME: 'ci',
    MIRROR_REPO_URL: remote,
    MONOREPO_SHA: 'hotfix-source-sha',
    GITHUB_OUTPUT: outputPath,
  };

  // A workflow that appeared in the stage after it was checked — the shape
  // a hostile lifecycle script would leave — is refused at the push, whatever
  // the publisher itself says.
  const stray = join(stage, '.github', 'workflows', 'stray.yml');
  writeFileSync(stray, 'name: Stray\n');
  assert.throws(
    () =>
      execFileSync('node', publishArgs, {
        cwd: directory,
        env: publishEnv,
        stdio: 'pipe',
      }),
    /must carry exactly \.github\/workflows\/docker-publish\.yml.*stray\.yml/,
  );
  rmSync(stray);

  // A workflows directory reached through a symlink lists the right file but
  // would be pushed as a link; refused likewise.
  const workflowsDir = join(stage, '.github', 'workflows');
  const realDir = join(directory, 'real-workflows');
  renameSync(workflowsDir, realDir);
  symlinkSync(realDir, workflowsDir);
  assert.throws(
    () =>
      execFileSync('node', publishArgs, {
        cwd: directory,
        env: publishEnv,
        stdio: 'pipe',
      }),
    /\.github\/workflows in the staged tree is a symlink/,
  );
  rmSync(workflowsDir);
  renameSync(realDir, workflowsDir);

  // A staged version that is not the one being released would tag the image
  // differently from the releases; refused before anything is cloned.
  const stagedManifestPath = join(stage, 'package.json');
  const stagedManifest = readFileSync(stagedManifestPath, 'utf8');
  writeFileSync(
    stagedManifestPath,
    stagedManifest.replace('"version": "0.0.0"', '"version": "9.9.9"'),
  );
  assert.throws(
    () =>
      execFileSync('node', publishArgs, {
        cwd: directory,
        env: publishEnv,
        stdio: 'pipe',
      }),
    /is version "9\.9\.9", not the "0\.0\.0"/,
  );
  writeFileSync(stagedManifestPath, stagedManifest);

  // The staged manifest is content the branch could have rewritten; the
  // caller says which app it is publishing, and a stage that disagrees is
  // refused before anything is cloned.
  assert.throws(
    () =>
      execFileSync(
        'node',
        publishArgs.map((arg) => (arg === 'fresco' ? 'not-fresco' : arg)),
        { cwd: directory, env: publishEnv, stdio: 'pipe' },
      ),
    /names package "fresco", not the "not-fresco"/,
  );

  execFileSync('node', publishArgs, {
    cwd: directory,
    env: publishEnv,
    stdio: 'pipe',
  });

  const mirroredPaths = git(
    directory,
    `--git-dir=${remote}`,
    'ls-tree',
    '-r',
    '--name-only',
    'main',
  ).split('\n');
  assert.ok(mirroredPaths.includes('app.ts'));
  assert.ok(!mirroredPaths.includes('README.md'));
  assert.equal(
    git(
      directory,
      `--git-dir=${remote}`,
      'show',
      'main:.github/workflows/docker-publish.yml',
    ),
    publisherWorkflow.trim(),
  );
  assert.equal(
    git(directory, `--git-dir=${remote}`, 'log', '-1', '--format=%s', 'main'),
    'Release v0.0.0 (mirrored from monorepo hotfix-source-sha)',
  );
  const mirrorSha = git(directory, `--git-dir=${remote}`, 'rev-parse', 'main');
  assert.equal(
    readFileSync(outputPath, 'utf8').trim(),
    `mirror_sha=${mirrorSha}`,
  );
});

// The seed is what keeps a hotfix's unchanged dependencies at the versions
// the release installed: both the lockfile and the generated workspace policy
// come from the mirror at the release, and a ref that lacks either is refused.
test('seeding a stage copies the released lockfile and workspace policy', () => {
  const directory = mkdtempSync(join(tmpdir(), 'fresco-seed-'));
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
  const remote = join(directory, 'remote.git');
  const seed = join(directory, 'seed');
  const stage = join(directory, 'stage');
  mkdirSync(stage);
  mkdirSync(seed);
  git(directory, 'init', '--bare', '--initial-branch=main', remote);
  git(seed, 'init', '--initial-branch=main');
  git(seed, 'config', 'user.email', 'ci@example.com');
  git(seed, 'config', 'user.name', 'ci');
  writeFileSync(join(seed, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n");
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'lock only');
  git(seed, 'tag', 'v1.0.0');
  writeFileSync(
    join(seed, 'pnpm-workspace.yaml'),
    "packages:\n  - '.'\noverrides:\n",
  );
  git(seed, 'add', '.');
  git(seed, 'commit', '-m', 'release');
  git(seed, 'tag', 'v1.0.1');
  git(seed, 'remote', 'add', 'origin', remote);
  git(seed, 'push', '-q', '--tags', 'origin', 'main');

  seedMirror({ staging: stage, cloneUrl: remote, ref: 'v1.0.1' });
  assert.equal(
    readFileSync(join(stage, 'pnpm-lock.yaml'), 'utf8'),
    "lockfileVersion: '9.0'\n",
  );
  assert.equal(
    readFileSync(join(stage, 'pnpm-workspace.yaml'), 'utf8'),
    "packages:\n  - '.'\noverrides:\n",
  );

  assert.throws(
    () => seedMirror({ staging: stage, cloneUrl: remote, ref: 'v1.0.0' }),
    /has no pnpm-workspace\.yaml to seed/,
  );
});

// A released policy's catalog-backed overrides must follow the branch's
// catalog, or a re-pinned direct specifier loses to the release's override;
// keys the release did not carry are not added.
test('seeding brings catalog-backed overrides to the current catalog and adds none', () => {
  const catalog = parseCatalog(
    readFileSync(join(REPO_ROOT, 'pnpm-workspace.yaml'), 'utf8'),
  );
  const released = [
    'overrides:',
    "  'effect@3.17.7': '^0.0.1'",
    "  fast-uri: '^3.1.4'",
    '  # Next pins an exact PostCSS version; this is resolved from the root catalog.',
    "  postcss: '^0.0.1'",
    "  sharp: '^0.35.3'",
    '',
  ].join('\n');
  const current = withCatalogOverrides(released);
  assert.ok(current.includes(`  postcss: '${catalog.postcss}'\n`));
  assert.ok(current.includes("  fast-uri: '^3.1.4'\n"));
  assert.ok(current.includes("  sharp: '^0.35.3'\n"));
  // `effect@3.17.7` is not catalog-backed: it stays exactly as the release
  // left it rather than following the catalog onto Effect 4.
  assert.ok(current.includes("  'effect@3.17.7': '^0.0.1'\n"));

  const older = "overrides:\n  sharp: '^0.35.3'\n";
  assert.equal(withCatalogOverrides(older), older);
});

// The catalog entries the mirror consumes on the app's behalf are read off
// the tree, so a re-pin of any of them is recognised as carried: the two
// override values, ts-reset, and everything the vendored Vitest config names
// through the catalog.
test('the mirror’s own catalog entries include the vendored Vitest config’s', () => {
  const entries = mirrorCatalogEntries();
  for (const expected of [
    'postcss',
    '@total-typescript/ts-reset',
    '@testing-library/dom',
    'motion',
    'vitest',
  ]) {
    assert.ok(
      entries.includes(expected),
      `${expected} missing from ${entries.join(', ')}`,
    );
  }
  // `effect` is deliberately not one of them — see the next test.
  assert.ok(!entries.includes('effect'), 'effect is not catalog-backed');
});

const overrideLine = (yaml) =>
  yaml.match(/^\s+'effect@3\.17\.7':\s*'([^']*)'\s*$/m)?.[1];

// `@uploadthing/shared@7.1.10` pins `effect: 3.17.7` exactly and is written
// against the Effect 3 API. The root catalog's `effect` entry is on Effect 4,
// so neither generator may resolve that override from it: the workspace's
// generated policy would hand UploadThing a major it cannot run, and the
// hotfix seeding path would rewrite a correct released override back to it.
test('the UploadThing Effect 3 override never takes the catalog’s Effect version', () => {
  const catalog = parseCatalog(
    readFileSync(join(REPO_ROOT, 'pnpm-workspace.yaml'), 'utf8'),
  );
  assert.ok(
    catalog.effect.startsWith('4.'),
    `this test is only meaningful while the catalog is on Effect 4, not ${catalog.effect}`,
  );

  const generated = overrideLine(frescoWorkspaceYaml());
  assert.ok(generated, 'the generated Fresco policy carries the override');
  assert.notEqual(generated, catalog.effect);
  assert.ok(
    generated.startsWith('^3.'),
    `the generated override must stay on Effect 3, got ${generated}`,
  );
  // The two literals are independent of the catalog and so of each other;
  // this is what stops the mirrored tree drifting off the monorepo's value.
  assert.equal(
    generated,
    overrideLine(readFileSync(join(REPO_ROOT, 'pnpm-workspace.yaml'), 'utf8')),
  );

  const seeded = withCatalogOverrides(
    `overrides:\n  'effect@3.17.7': '^3.22.1'\n`,
  );
  assert.equal(overrideLine(seeded), '^3.22.1');
});

// A hotfix branch cut from an older release has a Dockerfile that does not
// copy vendor/ itself.
test('the vendored Vitest config reaches the install whichever Dockerfile is staged', () => {
  const staging = mkdtempSync(join(tmpdir(), 'fresco-vitest-config-'));
  onTestFinished(() => rmSync(staging, { recursive: true, force: true }));
  const dependencyFiles =
    'COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml prisma.config.ts env.js ./';
  const vendorCopies = (dockerfile) => {
    writeFileSync(join(staging, 'Dockerfile'), dockerfile);
    vendorSharedVitestConfig(staging, { name: 'fresco' }, [
      '@codaco/vitest-config',
    ]);
    return readFileSync(join(staging, 'Dockerfile'), 'utf8').match(
      /^COPY vendor.*$/gm,
    );
  };
  assert.deepEqual(vendorCopies(`${dependencyFiles}\n`), [
    'COPY vendor/vitest-config ./vendor/vitest-config',
  ]);
  assert.deepEqual(vendorCopies(`${dependencyFiles}\nCOPY vendor ./vendor\n`), [
    'COPY vendor ./vendor',
  ]);
});

test('the staged Fresco carries the private packages it runs as workspace members', () => {
  const root = mkdtempSync(join(tmpdir(), 'fresco-members-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, contents) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(
      join(root, path),
      typeof contents === 'string' ? contents : JSON.stringify(contents),
    );
  };
  write(
    'pnpm-workspace.yaml',
    "packages:\n  - 'packages/*'\ncatalog:\n  postcss: ^8.5.0\n  '@total-typescript/ts-reset': ^0.6.0\n",
  );
  write('package.json', { packageManager: 'pnpm@11.0.0' });
  write('tooling/typescript/base.json', '{}');
  write('tooling/typescript/web.json', '{}');
  write('apps/fresco/package.json', {
    name: 'fresco',
    version: '5.0.0',
    dependencies: { '@x/editor': 'workspace:^' },
  });
  write(
    'apps/fresco/tsconfig.json',
    '{ "extends": "@codaco/tsconfig/web.json" }',
  );
  write(
    'apps/fresco/.github/workflows/docker-publish.yml',
    'name: Publish container\n',
  );
  write('packages/editor/package.json', {
    name: '@x/editor',
    version: '0.1.0',
    private: true,
    dependencies: { '@x/core': 'workspace:^' },
  });
  write('packages/editor/src/index.ts', 'export {};\n');
  write('packages/core/package.json', {
    name: '@x/core',
    version: '0.1.0',
    private: true,
  });
  write('packages/core/src/index.ts', 'export {};\n');

  const stage = join(root, 'stage');
  execFileSync(
    'node',
    [
      SCRIPT,
      '--app',
      'apps/fresco',
      '--repo',
      'unused/local-mirror',
      '--version',
      '5.0.0',
      '--branch',
      'main',
      '--stage-only',
    ],
    {
      cwd: root,
      env: { ...process.env, MIRROR_STAGE_DIR: stage, MONOREPO_SHA: 'sha' },
      stdio: 'pipe',
    },
  );

  const staged = JSON.parse(readFileSync(join(stage, 'package.json'), 'utf8'));
  assert.deepEqual(staged.dependencies, { '@x/editor': 'workspace:^' });
  assert.ok(existsSync(join(stage, 'vendor/editor/src/index.ts')));
  assert.ok(existsSync(join(stage, 'vendor/core/src/index.ts')));
  assert.match(
    readFileSync(join(stage, 'pnpm-workspace.yaml'), 'utf8'),
    /^packages:\n  - '\.'\n  - 'vendor\/core'\n  - 'vendor\/editor'\n\n/m,
  );
});
