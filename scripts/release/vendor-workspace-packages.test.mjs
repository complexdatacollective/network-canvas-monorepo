import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { test } from 'vitest';

import {
  assertBranchResolutionsCarried,
  assertMembersShareInstances,
  assertSpecifierDrivenChanges,
  assertVendoredLockfile,
  collectClosure,
  keptVersions,
  schema8StackEdges,
  lockfileEdges,
  onVendoredLine,
  overrideSelector,
  packagesChangedSince,
  patchDockerfileForVendor,
  previouslyVendoredPackages,
  tarballName,
  withDependents,
} from './vendor-workspace-packages.mjs';

function git(cwd, ...args) {
  execFileSync('git', args, { cwd, stdio: 'pipe' });
}

// A throwaway workspace: an app depending on `ui` and `runtime`, where
// `runtime` depends on `ui`, and a private tooling package the app also uses.
// Committed and tagged as a release, so `packagesChangedSince` has a ref.
function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'vendor-'));
  const write = (rel, json) => {
    mkdirSync(join(root, rel), { recursive: true });
    writeFileSync(
      join(root, rel, 'package.json'),
      `${JSON.stringify(json, null, 2)}\n`,
    );
  };
  writeFileSync(
    join(root, 'pnpm-workspace.yaml'),
    "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.0.0\n  lodash: 4.0.0\n",
  );
  write('packages/ui', {
    name: '@x/ui',
    version: '1.0.0',
    devDependencies: { '@x/config': 'workspace:^' },
  });
  write('packages/runtime', {
    name: '@x/runtime',
    version: '2.0.0',
    dependencies: { '@x/ui': 'workspace:^', 'redux': 'catalog:' },
  });
  write('packages/exporters', { name: '@x/exporters', version: '3.0.0' });
  write('tooling/config', {
    name: '@x/config',
    version: '0.0.1',
    private: true,
  });
  write('apps/app', {
    name: 'app',
    version: '4.0.0',
    dependencies: {
      '@x/runtime': 'workspace:^',
      '@x/exporters': 'workspace:^',
    },
    devDependencies: { '@x/config': 'workspace:^' },
  });
  writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n");
  git(root, 'init', '-q');
  git(root, 'config', 'user.email', 'ci@example.com');
  git(root, 'config', 'user.name', 'ci');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'release');
  git(root, 'tag', 'app@4.0.0');
  return root;
}

const wsPackages = {
  '@x/ui': { version: '1.0.0', private: false, dir: 'packages/ui' },
  '@x/runtime': { version: '2.0.0', private: false, dir: 'packages/runtime' },
  '@x/exporters': {
    version: '3.0.0',
    private: false,
    dir: 'packages/exporters',
  },
  '@x/config': { version: '0.0.1', private: true, dir: 'tooling/config' },
};

// The module reads the repository from the working directory, so each test
// runs inside its own throwaway workspace.
function inWorkspace(fn) {
  const root = workspace();
  const previous = process.cwd();
  process.chdir(root);
  try {
    return fn(root);
  } finally {
    process.chdir(previous);
  }
}

test('the closure follows published fields only and drops the app’s private deps', () => {
  inWorkspace(() => {
    assert.deepEqual(collectClosure(wsPackages, 'apps/app'), [
      '@x/exporters',
      '@x/runtime',
      '@x/ui',
    ]);
  });
});

// The image installs the app's optionalDependencies too (resolveManifest
// keeps the field), so a workspace package reached only that way is in the
// closure.
test('the closure seeds from the app’s optional dependencies as well', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'apps/app/package.json'),
      `${JSON.stringify(
        {
          name: 'app',
          version: '4.0.0',
          dependencies: { '@x/runtime': 'workspace:^' },
          optionalDependencies: { '@x/exporters': 'workspace:^' },
        },
        null,
        2,
      )}\n`,
    );
    assert.deepEqual(collectClosure(wsPackages, 'apps/app'), [
      '@x/exporters',
      '@x/runtime',
      '@x/ui',
    ]);
  });
});

// The workspace with a private editor that the app runs. The editor runs a
// nested private package, and only that one uses the public @x/icons.
const withMembers = {
  ...wsPackages,
  '@x/editor': { version: '0.1.0', private: true, dir: 'packages/editor' },
  '@x/core': { version: '0.1.0', private: true, dir: 'packages/core' },
  '@x/icons': { version: '6.0.0', private: false, dir: 'packages/icons' },
};

function writeMembers(root) {
  const write = (dir, manifest) => {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify(manifest));
  };
  write('packages/icons', { name: '@x/icons', version: '6.0.0' });
  write('packages/core', {
    name: '@x/core',
    version: '0.1.0',
    private: true,
    peerDependencies: { '@x/icons': 'workspace:^' },
    dependencies: { left: '^1.0.0' },
    devDependencies: { tool: '^1.0.0' },
  });
  write('packages/editor', {
    name: '@x/editor',
    version: '0.1.0',
    private: true,
    dependencies: { '@x/core': 'workspace:^' },
    devDependencies: { '@x/config': 'workspace:^' },
  });
  write('apps/app', {
    name: 'app',
    version: '4.0.0',
    dependencies: { '@x/editor': 'workspace:^', '@x/exporters': 'workspace:^' },
    devDependencies: { '@x/config': 'workspace:^' },
  });
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'use the editor');
  git(root, 'tag', '-f', 'app@4.0.0');
}

test('the closure includes the public packages that only a member uses', () => {
  inWorkspace((root) => {
    writeMembers(root);
    const expected = ['@x/exporters', '@x/icons'];
    assert.deepEqual(collectClosure(withMembers, 'apps/app'), expected);
    assert.deepEqual(
      collectClosure(withMembers, join(root, 'apps/app')),
      expected,
    );
  });
});

test('a public package that depends on a private one is still refused', () => {
  inWorkspace((root) => {
    writeMembers(root);
    writeFileSync(
      join(root, 'packages/icons/package.json'),
      JSON.stringify({
        name: '@x/icons',
        version: '6.0.0',
        dependencies: { '@x/core': 'workspace:^' },
      }),
    );
    assert.throws(
      () => collectClosure(withMembers, 'apps/app'),
      /@x\/icons has a runtime workspace dependency on private package @x\/core/,
    );
  });
});

test('a changed member counts as a change', () => {
  inWorkspace((root) => {
    writeMembers(root);
    const members = ['@x/core', '@x/editor'];
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', members, withMembers),
      [],
    );
    writeFileSync(join(root, 'packages/core/fix.ts'), 'export {};\n');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'fix');
    assert.deepEqual(packagesChangedSince('app@4.0.0', members, withMembers), [
      '@x/core',
    ]);
  });
});

const repinInCore = (field, range) =>
  inWorkspace((root) => {
    writeMembers(root);
    const path = join(root, 'packages/core/package.json');
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    Object.assign(manifest[field], range);
    writeFileSync(path, JSON.stringify(manifest));
    writeFileSync(join(root, 'pnpm-lock.yaml'), '# re-pin\n');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 're-pin');
    assertSpecifierDrivenChanges(
      'app@4.0.0',
      'apps/app',
      collectClosure(withMembers, 'apps/app'),
      withMembers,
      { members: ['@x/core', '@x/editor'] },
    );
  });

// A member's source is in the image and its devDependencies are not, unlike a
// closure package's, which shape the tarball that is packed from it.
test('a lockfile change is explained by what a member runs, not by its tools', () => {
  repinInCore('dependencies', { left: '^1.0.1' });
  assert.throws(
    () => repinInCore('devDependencies', { tool: '^1.0.1' }),
    /cannot reach the image/,
  );
});

test('nothing has changed right after the release', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages),
      [],
    );
  });
});

test('a committed change under a package directory marks that package', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'packages/ui/fix.ts'),
      'export const fixed = true;\n',
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'fix');
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(packagesChangedSince('app@4.0.0', closure, wsPackages), [
      '@x/ui',
    ]);
  });
});

test('an uncommitted change does not count — the lane releases commits', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'packages/ui/fix.ts'),
      'export const fixed = true;\n',
    );
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages),
      [],
    );
  });
});

test('re-pinning a catalog entry a package consumes marks that package', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.1.0\n  lodash: 4.0.0\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump redux');
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(packagesChangedSince('app@4.0.0', closure, wsPackages), [
      '@x/runtime',
    ]);
  });
});

// A build dependency that changed only through the catalog — nothing in its
// directory moved — still rebuilds whatever is built with it: the consumer's
// verified artifact was made with the re-pinned plugin, the published one was
// not.
test('a build dependency rebuilt for a catalog re-pin rebuilds the packages built with it', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'packages/exporters/package.json'),
      `${JSON.stringify(
        {
          name: '@x/exporters',
          version: '3.0.0',
          devDependencies: { '@x/runtime': 'workspace:^' },
        },
        null,
        2,
      )}\n`,
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'build exporters with runtime');
    git(root, 'tag', '-f', 'app@4.0.0');
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.1.0\n  lodash: 4.0.0\n",
    );
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(packagesChangedSince('app@4.0.0', closure, wsPackages), [
      '@x/exporters',
      '@x/runtime',
    ]);
  });
});

test('re-pinning a catalog entry nothing in the closure consumes marks nothing', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.0.0\n  lodash: 4.1.0\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump lodash');
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages),
      [],
    );
  });
});

test('a change to a private package a closure package is built with marks that package', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'tooling/config/base.json'),
      '{ "strict": true }\n',
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'tighten the shared tsconfig');
    const closure = collectClosure(wsPackages, 'apps/app');
    // ui is built with @x/config; runtime only depends on ui at runtime, so
    // the dependents rule, not this one, is what pulls runtime in.
    assert.deepEqual(packagesChangedSince('app@4.0.0', closure, wsPackages), [
      '@x/ui',
    ]);
  });
});

test('an unknown ref is an error, never "nothing changed"', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.throws(
      () => packagesChangedSince('app@9.9.9', closure, wsPackages),
      /git diff --quiet app@9\.9\.9/,
    );
  });
});

test('dependents of a changed package are vendored with it', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(withDependents(['@x/ui'], closure, wsPackages), [
      '@x/runtime',
      '@x/ui',
    ]);
    // A leaf drags nothing else in.
    assert.deepEqual(withDependents(['@x/exporters'], closure, wsPackages), [
      '@x/exporters',
    ]);
  });
});

test('tarball names follow pnpm pack’s scoped form', () => {
  assert.equal(
    tarballName('@codaco/fresco-ui', '6.4.0'),
    'codaco-fresco-ui-6.4.0.tgz',
  );
});

test('the lockfile guard fails on a registry resolution of a vendored package', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  const manifest = {
    vendored: { '@x/ui': 'x-ui-1.0.0.tgz' },
    registry: ['@x/exporters'],
  };
  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "importers:\n  .:\n    dependencies:\n      '@x/ui':\n        specifier: file:vendor/x-ui-1.0.0.tgz\n        version: file:vendor/x-ui-1.0.0.tgz\npackages:\n  '@x/exporters@3.0.0': {}\n",
  );
  assert.match(
    assertVendoredLockfile(stage, manifest),
    /1 vendored, 1 from registry \(@x\/exporters\)/,
  );

  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "packages:\n  '@x/ui@1.0.0': {}\n  '@x/ui@file:vendor/x-ui-1.0.0.tgz': {}\n",
  );
  assert.throws(
    () => assertVendoredLockfile(stage, manifest),
    /also resolved from the registry/,
  );

  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "packages:\n  '@x/exporters@3.0.0': {}\n",
  );
  assert.throws(
    () => assertVendoredLockfile(stage, manifest),
    /no file:vendor\/x-ui-1\.0\.0\.tgz resolution/,
  );
});

test('the lockfile guard leaves an older release line to the bundled schema 8 interview', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  const manifest = {
    vendored: { '@x/ui': 'x-ui-2.1.0.tgz', '@x/i18n': 'x-i18n-0.4.0.tgz' },
    registry: [],
  };
  // The schema 8 interview's own copies, on older lines.
  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "packages:\n  '@x/ui@1.9.0': {}\n  '@x/ui@file:vendor/x-ui-2.1.0.tgz': {}\n  '@x/i18n@0.3.0': {}\n  '@x/i18n@file:vendor/x-i18n-0.4.0.tgz': {}\n",
  );
  assert.match(assertVendoredLockfile(stage, manifest), /2 vendored/);

  // A registry copy on the vendored line, or a later one, is still refused.
  for (const stray of ["'@x/ui@2.0.0'", "'@x/ui@3.0.0'", "'@x/i18n@0.4.1'"]) {
    writeFileSync(
      join(stage, 'pnpm-lock.yaml'),
      `packages:\n  ${stray}: {}\n  '@x/ui@file:vendor/x-ui-2.1.0.tgz': {}\n  '@x/i18n@file:vendor/x-i18n-0.4.0.tgz': {}\n`,
    );
    assert.throws(
      () => assertVendoredLockfile(stage, manifest),
      /also resolved from the registry/,
      stray,
    );
  }
});

test('an override reaches the vendored release line and later ones, never older ones', () => {
  assert.equal(
    overrideSelector('@codaco/interview', '11.2.0'),
    '@codaco/interview@>=11.0.0-0',
  );
  assert.equal(
    overrideSelector('@codaco/app-i18n', '0.4.1'),
    '@codaco/app-i18n@>=0.4.0-0',
  );
  assert.equal(onVendoredLine('10.0.0', '11.2.0'), false);
  assert.equal(onVendoredLine('11.0.0', '11.2.0'), true);
  assert.equal(onVendoredLine('0.3.0', '0.4.1'), false);
  assert.equal(onVendoredLine('1.0.0', '0.4.1'), true);
});

test('an override leaves the exact release the schema 8 interview pins on the vendored line', () => {
  // A minor release keeps fresco-ui on the 8 line the schema 8 interview pins.
  assert.equal(
    overrideSelector('@codaco/fresco-ui', '8.1.0', '8.0.0'),
    '@codaco/fresco-ui@>8.0.0',
  );
  // A pin on an older line is already out of reach.
  assert.equal(
    overrideSelector('@codaco/interview', '11.0.0', '10.0.0'),
    '@codaco/interview@>=11.0.0-0',
  );
  // Pending code whose bump is not applied yet carries the pin's number; the
  // key still leaves the pin's exact edge alone.
  assert.equal(
    overrideSelector('@codaco/fresco-ui', '8.0.0', '8.0.0'),
    '@codaco/fresco-ui@>8.0.0',
  );
});

test('the schema 8 pins are read from the staged tree', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  assert.deepEqual(keptVersions(stage), {});
  mkdirSync(join(stage, 'schema-8'));
  writeFileSync(
    join(stage, 'schema-8', 'package.json'),
    JSON.stringify({
      dependencies: { '@x/ui': '8.0.0', '@x/i18n': '^0.3.0' },
    }),
  );
  // Only exact pins: a range is not a release the interview keeps.
  assert.deepEqual(keptVersions(stage), { '@x/ui': '8.0.0' });
});

test("the schema 8 interview's own edges between its releases are found by name", () => {
  const lockfile = [
    'lockfileVersion: 9.0',
    '',
    'snapshots:',
    '',
    "  '@codaco/interview@10.0.0(abc)':",
    '    dependencies:',
    "      '@codaco/network-query': 1.2.6(@codaco/app-i18n@0.3.0)",
    "      '@codaco/protocol-validation': 15.0.0(@codaco/app-i18n@0.3.0)",
    '      immer: 11.1.8',
    '',
    "  '@codaco/network-query@1.2.6(@codaco/app-i18n@0.3.0)':",
    '    dependencies:',
    "      '@codaco/protocol-validation': 15.0.0(@codaco/app-i18n@0.3.0)",
    '',
    "  '@codaco/protocol-validation@15.0.0(@codaco/app-i18n@0.3.0)':",
    '    dependencies:',
    "      '@codaco/app-i18n': 0.3.0",
    '',
    "  '@codaco/app-i18n@0.3.0': {}",
    '',
    '  fresco-schema-8@file:apps/fresco/schema-8(def):',
    '    dependencies:',
    "      '@codaco/interview': 10.0.0(abc)",
    "      '@codaco/protocol-validation': 15.0.0(@codaco/app-i18n@0.3.0)",
    '',
    // The app's own copy, outside the stack, is not held.
    "  '@codaco/network-exporters@5.0.0':",
    '    dependencies:',
    "      '@codaco/network-query': link:../network-query",
    '',
  ].join('\n');

  assert.deepEqual(
    schema8StackEdges(lockfile).toSorted((a, b) =>
      `${a.parent}>${a.dep}`.localeCompare(`${b.parent}>${b.dep}`),
    ),
    [
      {
        parent: '@codaco/interview@10.0.0',
        dep: '@codaco/network-query',
        version: '1.2.6',
      },
      {
        parent: '@codaco/interview@10.0.0',
        dep: '@codaco/protocol-validation',
        version: '15.0.0',
      },
      {
        parent: '@codaco/network-query@1.2.6',
        dep: '@codaco/protocol-validation',
        version: '15.0.0',
      },
      {
        parent: '@codaco/protocol-validation@15.0.0',
        dep: '@codaco/app-i18n',
        version: '0.3.0',
      },
    ],
  );
  assert.deepEqual(schema8StackEdges('lockfileVersion: 9.0\n'), []);
});

test('the lockfile guard leaves the exact release the schema 8 interview pins', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  const manifest = {
    vendored: { '@x/ui': 'x-ui-8.1.0.tgz' },
    registry: [],
    kept: { '@x/ui': '8.0.0' },
  };
  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "packages:\n  '@x/ui@8.0.0': {}\n  '@x/ui@file:vendor/x-ui-8.1.0.tgz': {}\n",
  );
  assert.match(assertVendoredLockfile(stage, manifest), /1 vendored/);

  // Any other registry release on that line is still refused.
  writeFileSync(
    join(stage, 'pnpm-lock.yaml'),
    "packages:\n  '@x/ui@8.0.1': {}\n  '@x/ui@file:vendor/x-ui-8.1.0.tgz': {}\n",
  );
  assert.throws(
    () => assertVendoredLockfile(stage, manifest),
    /also resolved from the registry/,
  );
});

// The lines the patches anchor on, in order, as a Dockerfile from a Fresco 4
// release has them.
const DOCKERFILE = [
  'COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml prisma.config.ts env.js ./',
  'COPY --from=builder /app/pnpm-lock.yaml /tmp/pnpm-lock.yaml',
  '      "@codaco/protocol-validation@$(LV @codaco/protocol-validation)"; \\',
  '    npm pack --silent --pack-destination /tmp "@codaco/interview@$(LV @codaco/interview)"; \\',
  '    cd /app && rm -rf /tmp/runtime /root/.cache /tmp/package.json \\',
  '      /tmp/pnpm-lock.yaml',
].join('\n');

const FRESCO_DOCKERFILE = readFileSync(
  new URL('../../apps/fresco/Dockerfile', import.meta.url),
  'utf8',
);

const depsStage = (dockerfile) =>
  dockerfile.slice(
    dockerfile.indexOf(' AS deps'),
    dockerfile.indexOf(' AS builder'),
  );

test('the image installs the vendored packages before it builds', () => {
  const patched = patchDockerfileForVendor(FRESCO_DOCKERFILE, {
    '@codaco/protocol-validation': 'codaco-protocol-validation-16.0.0.tgz',
  });
  for (const dockerfile of [FRESCO_DOCKERFILE, patched]) {
    const deps = depsStage(dockerfile);
    assert.deepEqual(deps.match(/^COPY vendor.*$/gm), ['COPY vendor ./vendor']);
    assert.ok(deps.indexOf('COPY vendor') < deps.indexOf('pnpm i '));
    // The links that the install made in each member have to be there too.
    const links = dockerfile.indexOf('COPY --from=deps /app/vendor ./vendor');
    assert.ok(links !== -1 && links < dockerfile.indexOf('\nCOPY . .'));
  }
});

const runnerVendorLines = (dockerfile) =>
  dockerfile
    .slice(dockerfile.indexOf('AS runner'))
    .split('\n')
    .filter((line) => /vendor/.test(line) && !line.startsWith('#'));

test('the runner stage takes only tarballs from vendor, and removes them', () => {
  assert.deepEqual(runnerVendorLines(FRESCO_DOCKERFILE), []);
  assert.deepEqual(
    runnerVendorLines(
      patchDockerfileForVendor(FRESCO_DOCKERFILE, {
        '@codaco/fresco-ui': 'codaco-fresco-ui-9.0.0.tgz',
      }),
    ),
    [
      'COPY --from=builder /app/vendor/*.tgz /tmp/vendor/',
      '    cd /app && rm -rf /tmp/vendor /tmp/runtime /root/.cache /tmp/package.json \\',
    ],
  );
});

test('a vendored protocol-validation pins shared-consts to the lock when it is not vendored', () => {
  const patched = patchDockerfileForVendor(DOCKERFILE, {
    '@codaco/protocol-validation': 'codaco-protocol-validation-13.0.1.tgz',
  });
  assert.match(
    patched,
    /"\/tmp\/vendor\/codaco-protocol-validation-13\.0\.1\.tgz" \\\n\s+"@codaco\/shared-consts@\$\(LV @codaco\/shared-consts\)"; \\/,
  );
  // The interview line is untouched: it is not vendored here.
  assert.match(
    patched,
    /npm pack --silent .*@codaco\/interview@\$\(LV @codaco\/interview\)/,
  );
});

test('vendored shared-consts installs from its tarball beside a registry protocol-validation', () => {
  const patched = patchDockerfileForVendor(DOCKERFILE, {
    '@codaco/shared-consts': 'codaco-shared-consts-6.0.0.tgz',
  });
  assert.match(
    patched,
    /"@codaco\/protocol-validation@\$\(LV @codaco\/protocol-validation\)" \\\n\s+"\/tmp\/vendor\/codaco-shared-consts-6\.0\.0\.tgz"; \\/,
  );
});

test('a runner stage that installs no interview needs no interview patch', () => {
  const fresco5 = DOCKERFILE.split('\n')
    .filter((line) => !line.includes('npm pack'))
    .join('\n');
  const patched = patchDockerfileForVendor(fresco5, {
    '@codaco/interview': 'codaco-interview-11.0.0.tgz',
  });
  assert.doesNotMatch(patched, /codaco-interview/);
});

test('packages outside the runner stage leave its install lines alone', () => {
  const patched = patchDockerfileForVendor(DOCKERFILE, {
    '@codaco/fresco-ui': 'codaco-fresco-ui-6.4.0.tgz',
    '@codaco/interview': 'codaco-interview-9.0.1.tgz',
  });
  assert.match(
    patched,
    /"@codaco\/protocol-validation@\$\(LV @codaco\/protocol-validation\)"; \\/,
  );
  assert.doesNotMatch(patched, /shared-consts/);
  assert.match(
    patched,
    /cp \/tmp\/vendor\/codaco-interview-9\.0\.1\.tgz \/tmp\/codaco-interview-vendored\.tgz; \\/,
  );
  assert.match(patched, /^COPY vendor \.\/vendor$/m);
  assert.match(
    patched,
    /^COPY --from=builder \/app\/vendor\/\*\.tgz \/tmp\/vendor\/$/m,
  );
});

test('a Dockerfile without the expected anchor fails loudly', () => {
  assert.throws(
    () =>
      patchDockerfileForVendor('FROM scratch\n', {
        '@codaco/interview': 'x.tgz',
      }),
    /deps-stage dependency COPY anchor/,
  );
});

test('a lockfile-only change since the release is refused', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# transitive patch\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump a transitive');
    assert.throws(
      () =>
        assertSpecifierDrivenChanges(
          'app@4.0.0',
          'apps/app',
          collectClosure(wsPackages, 'apps/app'),
          wsPackages,
        ),
      /cannot reach the image, whose resolution starts from the released mirror/,
    );
  });
});

test('a lockfile change explained by a specifier change passes', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# re-pin\n",
    );
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.1.0\n  lodash: 4.0.0\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump redux');
    assertSpecifierDrivenChanges(
      'app@4.0.0',
      'apps/app',
      collectClosure(wsPackages, 'apps/app'),
      wsPackages,
    );
  });
});

test('an unchanged lockfile needs no explanation', () => {
  inWorkspace(() => {
    assertSpecifierDrivenChanges(
      'app@4.0.0',
      'apps/app',
      collectClosure(wsPackages, 'apps/app'),
      wsPackages,
    );
  });
});

// Every hotfix bumps the app's version, so a whole-file comparison of the
// manifest would call every hotfix a specifier change and never refuse.
test('a lockfile change beside only a version bump is still lockfile-only', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# transitive patch\n",
    );
    writeFileSync(
      join(root, 'apps/app/package.json'),
      `${JSON.stringify(
        {
          name: 'app',
          version: '4.0.1',
          dependencies: {
            '@x/runtime': 'workspace:^',
            '@x/exporters': 'workspace:^',
          },
          devDependencies: { '@x/config': 'workspace:^' },
        },
        null,
        2,
      )}\n`,
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump the app and a transitive');
    assert.throws(
      () =>
        assertSpecifierDrivenChanges(
          'app@4.0.0',
          'apps/app',
          collectClosure(wsPackages, 'apps/app'),
          wsPackages,
        ),
      /cannot reach the image, whose resolution starts from the released mirror/,
    );
  });
});

test('a lockfile change beside a dependency change in a manifest passes', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# re-pin\n",
    );
    writeFileSync(
      join(root, 'packages/exporters/package.json'),
      `${JSON.stringify(
        {
          name: '@x/exporters',
          version: '3.0.0',
          dependencies: { left: '1.0.1' },
        },
        null,
        2,
      )}\n`,
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'pin left');
    assertSpecifierDrivenChanges(
      'app@4.0.0',
      'apps/app',
      collectClosure(wsPackages, 'apps/app'),
      wsPackages,
    );
  });
});

test('a seeded policy names the previous hotfix’s tarballs, and gives them up', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  writeFileSync(
    join(stage, 'pnpm-workspace.yaml'),
    [
      'packages:',
      "  - '.'",
      'overrides:',
      '  # Packages changed since fresco@4.1.4 (and their dependents), bundled by the hotfix lane (local tarballs).',
      "  '@codaco/fresco-ui': 'file:vendor/codaco-fresco-ui-6.4.0.tgz'",
      "  '@codaco/interview@>=9.0.0-0': 'file:vendor/codaco-interview-9.0.1.tgz'",
      "  'effect@3.17.7': '3.17.7'",
      '',
    ].join('\n'),
  );
  assert.deepEqual(previouslyVendoredPackages(stage), [
    '@codaco/fresco-ui',
    '@codaco/interview',
  ]);
  const remaining = readFileSync(join(stage, 'pnpm-workspace.yaml'), 'utf8');
  assert.doesNotMatch(remaining, /file:vendor/);
  assert.match(remaining, /^overrides:$/m);
  assert.match(remaining, /'effect@3\.17\.7': '3\.17\.7'/);
  // Idempotent, and quiet on a policy that vendored nothing.
  assert.deepEqual(previouslyVendoredPackages(stage), []);
});

// The mirror's workspace policy is seeded from the released mirror, so a root
// override — the usual way to patch a transitive — never reaches the image.
test('a lockfile change explained only by a root override is refused', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# forced transitive\n",
    );
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.0.0\n  lodash: 4.0.0\noverrides:\n  left: 1.0.1\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'override left');
    assert.throws(
      () =>
        assertSpecifierDrivenChanges(
          'app@4.0.0',
          'apps/app',
          collectClosure(wsPackages, 'apps/app'),
          wsPackages,
        ),
      /root pnpm-workspace\.yaml override or policy change does not reach the image/,
    );
  });
});

test('a lockfile change beside a re-pin nothing consumes is refused', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# re-pin\n",
    );
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.0.0\n  lodash: 4.1.0\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump lodash, which nothing uses');
    assert.throws(
      () =>
        assertSpecifierDrivenChanges(
          'app@4.0.0',
          'apps/app',
          collectClosure(wsPackages, 'apps/app'),
          wsPackages,
        ),
      /cannot reach the image, whose resolution starts from the released mirror/,
    );
  });
});

// Only what the mirror carries can explain a lockfile change: a dependency
// edit in a private build input — or any other manifest outside the app and
// its closure — resolves nothing in the image.
test('a lockfile change explained only by a manifest outside the closure is refused', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# transitive patch\n",
    );
    writeFileSync(
      join(root, 'tooling/config/package.json'),
      `${JSON.stringify(
        {
          name: '@x/config',
          version: '0.0.1',
          private: true,
          dependencies: { left: '1.0.1' },
        },
        null,
        2,
      )}\n`,
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'pin left in a build input');
    assert.throws(
      () =>
        assertSpecifierDrivenChanges(
          'app@4.0.0',
          'apps/app',
          collectClosure(wsPackages, 'apps/app'),
          wsPackages,
        ),
      /outside the app and its closure/,
    );
  });
});

// A pnpm v9 lockfile from importer and snapshot edge lists.
const lock = ({ importers = {}, devImporters = {}, snapshots = {} }) => {
  const out = ["lockfileVersion: '9.0'", '', 'importers:'];
  const paths = new Set([
    ...Object.keys(importers),
    ...Object.keys(devImporters),
  ]);
  for (const path of paths) {
    const all = { ...importers[path], ...devImporters[path] };
    if (Object.keys(all).length === 0) {
      out.push(`  ${path}: {}`);
      continue;
    }
    out.push(`  ${path}:`);
    for (const [field, source] of Object.entries({
      dependencies: importers,
      devDependencies: devImporters,
    })) {
      const deps = source[path];
      if (!deps) continue;
      out.push(`    ${field}:`);
      for (const [dep, version] of Object.entries(deps)) {
        out.push(
          `      ${dep}:`,
          `        specifier: ^1`,
          `        version: ${version}`,
        );
      }
    }
  }
  out.push('', 'packages:', '', 'snapshots:');
  for (const [key, deps] of Object.entries(snapshots)) {
    if (Object.keys(deps).length === 0) {
      out.push(`  ${key}: {}`);
      continue;
    }
    out.push(`  ${key}:`, '    dependencies:');
    for (const [dep, version] of Object.entries(deps)) {
      out.push(`      ${dep}: ${version}`);
    }
  }
  return `${out.join('\n')}\n`;
};

const graphArgs = {
  appImporter: 'apps/app',
  closureImporters: { 'packages/ui': '@x/ui' },
  workspaceNames: new Set(['@x/ui', '@x/runtime', '@x/exporters', '@x/config']),
};

test('lockfile edges parse importers and snapshots, dropping peer suffixes', () => {
  const { importers, snapshots } = lockfileEdges(
    lock({
      importers: {
        'apps/app': {
          'next': '15.5.0(react@19.2.8)',
          "'@x/ui'": 'link:../../packages/ui',
        },
      },
      snapshots: {
        "'@adobe/css-tools@4.5.0'": {},
        'next@15.5.0(react@19.2.8)': {
          "'@next/env'": '15.5.0',
          'react': '19.2.8',
        },
      },
    }),
  );
  // Values keep their peer suffix too: a move to another peer context is a
  // different resolution.
  assert.equal(importers.get('apps/app').get('next'), '15.5.0(react@19.2.8)');
  assert.equal(
    importers.get('apps/app').get('@x/ui'),
    'link:../../packages/ui',
  );
  // Snapshot identity keeps the peer context as well.
  assert.equal(
    snapshots.get('next@15.5.0(react@19.2.8)').get('@next/env'),
    '15.5.0',
  );
  assert.ok(!snapshots.has('next@15.5.0'));
  assert.ok(snapshots.has('@adobe/css-tools@4.5.0'));
});

// A manifest edit for one dependency must not mask a lockfile-only patch to
// another: the seeded resolution would leave the second at its released
// version, so the check compares what the branch changed with what arrived.
test('an app edge the branch changed but the mirror kept is refused', () => {
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock: lock({ importers: { 'apps/app': { left: '1.0.0' } } }),
        headLock: lock({ importers: { 'apps/app': { left: '1.0.1' } } }),
        mirrorLock: lock({ importers: { '.': { left: '1.0.0' } } }),
      }),
    /apps\/app → left: the branch resolves 1\.0\.1; the image would keep 1\.0\.0/,
  );
});

const fooDependingOnBar = (bar) => ({ 'foo@1.0.0': { bar } });

test('a transitive edge the branch changed under an unchanged parent is refused', () => {
  const snapshots = fooDependingOnBar;
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock: lock({ snapshots: snapshots('1.0.0') }),
        headLock: lock({ snapshots: snapshots('1.0.1') }),
        mirrorLock: lock({ snapshots: snapshots('1.0.0') }),
      }),
    /foo@1\.0\.0 → bar: the branch resolves 1\.0\.1; the image would keep 1\.0\.0/,
  );
  // The image does not install foo: nothing to check.
  assertBranchResolutionsCarried({
    ...graphArgs,
    refLock: lock({ snapshots: snapshots('1.0.0') }),
    headLock: lock({ snapshots: snapshots('1.0.1') }),
    mirrorLock: lock({ snapshots: { 'other@1.0.0': {} } }),
  });
});

// The case a flat set of versions misses: ui moves foo@1 → foo@2 while another
// workspace already used foo@2 at the release, so no version is new globally,
// but ui's edge is — and the vendored ui in the mirror must carry it.
test('a closure package edge moving to a version another workspace already had is still checked', () => {
  const refLock = lock({
    importers: {
      'packages/ui': { foo: '1.0.0' },
      'apps/other': { foo: '2.0.0' },
    },
  });
  const headLock = lock({
    importers: {
      'packages/ui': { foo: '2.0.0' },
      'apps/other': { foo: '2.0.0' },
    },
  });
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock,
        headLock,
        mirrorLock: lock({
          snapshots: { "'@x/ui@file:vendor/x-ui-1.0.0.tgz'": { foo: '1.0.0' } },
        }),
      }),
    /@x\/ui@file:vendor\/x-ui-1\.0\.0\.tgz → foo: the branch resolves 2\.0\.0; the image would keep 1\.0\.0/,
  );
  assertBranchResolutionsCarried({
    ...graphArgs,
    refLock,
    headLock,
    mirrorLock: lock({
      snapshots: { "'@x/ui@file:vendor/x-ui-1.0.0.tgz'": { foo: '2.0.0' } },
    }),
  });
});

test('edges to workspace packages and edges the mirror carries pass', () => {
  assertBranchResolutionsCarried({
    ...graphArgs,
    refLock: lock({
      importers: {
        'apps/app': { "'@x/ui'": 'link:../../packages/ui', 'left': '1.0.0' },
      },
    }),
    headLock: lock({
      importers: { 'apps/app': { "'@x/ui'": 'link:../ui', 'left': '1.0.1' } },
    }),
    mirrorLock: lock({
      importers: {
        '.': { "'@x/ui'": 'file:vendor/x-ui-1.0.0.tgz', 'left': '1.0.1' },
      },
    }),
  });
});

// One version resolved in two peer contexts is two graphs. A branch edge
// changed in the context the image uses must be carried there; an edge that
// changed only in another context must neither satisfy nor fail the check.
test('peer contexts are compared one to one, never merged', () => {
  const react19 = 'foo@1.0.0(react@19.2.8)';
  const react16 = 'foo@1.0.0(react@16.14.0)';
  // Both contexts move bar in the branch; the image (React 19) kept the old one.
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock: lock({
          snapshots: {
            [react16]: { bar: '1.0.0' },
            [react19]: { bar: '1.0.0' },
          },
        }),
        headLock: lock({
          snapshots: {
            [react16]: { bar: '1.0.1' },
            [react19]: { bar: '1.0.1' },
          },
        }),
        mirrorLock: lock({ snapshots: { [react19]: { bar: '1.0.0' } } }),
      }),
    /foo@1\.0\.0\(react@19\.2\.8\) → bar: the branch resolves 1\.0\.1; the image would keep 1\.0\.0/,
  );
  // Only the other context moved: the image's context is unchanged, so the
  // edge it carries is still the branch's — whichever order the contexts
  // appear in.
  for (const order of [
    [react16, react19],
    [react19, react16],
  ]) {
    const snaps = (a, b) =>
      Object.fromEntries([
        [order[0], a],
        [order[1], b],
      ]);
    assertBranchResolutionsCarried({
      ...graphArgs,
      refLock: lock({ snapshots: snaps({ bar: '1.0.0' }, { bar: '1.0.0' }) }),
      headLock: lock({ snapshots: snaps({ bar: '1.0.1' }, { bar: '1.0.0' }) }),
      mirrorLock: lock({ snapshots: { [order[1]]: { bar: '1.0.0' } } }),
    });
  }
});

test('a closure package is checked in every peer context the mirror holds it in', () => {
  const refLock = lock({ importers: { 'packages/ui': { foo: '1.0.0' } } });
  const headLock = lock({ importers: { 'packages/ui': { foo: '1.0.1' } } });
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock,
        headLock,
        mirrorLock: lock({
          snapshots: {
            "'@x/ui@file:vendor/x-ui-1.0.0.tgz(react@19.2.8)'": {
              foo: '1.0.1',
            },
            "'@x/ui@file:vendor/x-ui-1.0.0.tgz(react@16.14.0)'": {
              foo: '1.0.0',
            },
          },
        }),
      }),
    /@x\/ui@file:vendor\/x-ui-1\.0\.0\.tgz\(react@16\.14\.0\) → foo/,
  );
});

test('an edge that moved only to another peer context is still a change to carry', () => {
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock: lock({
          importers: { 'apps/app': { foo: '1.0.0(peer@1.0.0)' } },
        }),
        headLock: lock({
          importers: { 'apps/app': { foo: '1.0.0(peer@2.0.0)' } },
        }),
        mirrorLock: lock({ importers: { '.': { foo: '1.0.0(peer@1.0.0)' } } }),
      }),
    /apps\/app → foo: the branch resolves 1\.0\.0\(peer@2\.0\.0\); the image would keep 1\.0\.0\(peer@1\.0\.0\)/,
  );
});

// The mirror reads a few catalog entries on the app's behalf; a re-pin of one
// of those is carried although no workspace manifest names it.
test('a re-pin of a catalog entry the mirror itself consumes explains a lockfile change', () => {
  inWorkspace((root) => {
    writeFileSync(
      join(root, 'pnpm-lock.yaml'),
      "lockfileVersion: '9.0'\n# re-pin\n",
    );
    writeFileSync(
      join(root, 'pnpm-workspace.yaml'),
      "packages:\n  - 'packages/*'\ncatalog:\n  redux: 2.0.0\n  lodash: 4.1.0\n",
    );
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'bump lodash, which only the mirror uses');
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.throws(() =>
      assertSpecifierDrivenChanges(
        'app@4.0.0',
        'apps/app',
        closure,
        wsPackages,
      ),
    );
    assertSpecifierDrivenChanges('app@4.0.0', 'apps/app', closure, wsPackages, {
      mirrorCatalogEntries: ['lodash'],
    });
  });
});

// A packed package's snapshot carries only its published dependencies; a
// closure package's changed devDependency (a compiler, a build plugin) is
// already in the rebuilt tarball and must not be reported as missing.
test('a closure package’s devDependency edge is not compared against its snapshot', () => {
  const mirrorLock = lock({
    snapshots: { "'@x/ui@file:vendor/x-ui-1.0.0.tgz'": { foo: '1.0.0' } },
  });
  assertBranchResolutionsCarried({
    ...graphArgs,
    refLock: lock({
      importers: { 'packages/ui': { foo: '1.0.0' } },
      devImporters: { 'packages/ui': { esbuild: '0.20.0' } },
    }),
    headLock: lock({
      importers: { 'packages/ui': { foo: '1.0.0' } },
      devImporters: { 'packages/ui': { esbuild: '0.21.0' } },
    }),
    mirrorLock,
  });
  // The app's devDependencies are installed by the image build, so the
  // root importer comparison still covers them.
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...graphArgs,
        refLock: lock({ devImporters: { 'apps/app': { vitest: '3.0.0' } } }),
        headLock: lock({ devImporters: { 'apps/app': { vitest: '3.0.1' } } }),
        mirrorLock: lock({ devImporters: { '.': { vitest: '3.0.0' } } }),
      }),
    /apps\/app → vitest: the branch resolves 3\.0\.1; the image would keep 3\.0\.0/,
  );
});

// A closure package whose build tool moved only in the root lockfile — no
// manifest or catalog edit — was built with the old tool when published, so
// it is rebuilt and vendored like any other changed package.
test('a package whose importer resolved a build input differently is vendored again', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    const refLock = lock({
      devImporters: { 'packages/ui': { esbuild: '0.20.0' } },
    });
    const headLock = lock({
      devImporters: { 'packages/ui': { esbuild: '0.21.0' } },
    });
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock,
        headLock,
      }),
      ['@x/ui'],
    );
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock,
        headLock: refLock,
      }),
      [],
    );
  });
});

// The build input is the graph beneath the tool, not the tool's own edge: a
// dependency of the compiler moved in the root lockfile while the compiler's
// version — the importer's direct edge — stayed put, and the published
// artifact was still made with the old one.
test('a build input that moved beneath an unchanged direct edge is vendored again', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    const graph = (unpluginVersion) =>
      lock({
        devImporters: { 'packages/ui': { 'vite-plugin-dts': '4.0.0' } },
        snapshots: {
          'vite-plugin-dts@4.0.0': { 'unplugin-dts': unpluginVersion },
          [`unplugin-dts@${unpluginVersion}`]: {},
        },
      });
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: graph('1.0.0'),
        headLock: graph('1.0.1'),
      }),
      ['@x/ui'],
    );
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: graph('1.0.0'),
        headLock: graph('1.0.0'),
      }),
      [],
    );
    // Another importer's graph moving is not this package's build input.
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: graph('1.0.0'),
        headLock: lock({
          devImporters: {
            'packages/ui': { 'vite-plugin-dts': '4.0.0' },
            'apps/app': { esbuild: '0.21.0' },
          },
          snapshots: {
            'vite-plugin-dts@4.0.0': { 'unplugin-dts': '1.0.0' },
            'unplugin-dts@1.0.0': {},
            'esbuild@0.21.0': {},
          },
        }),
      }),
      [],
    );
  });
});

const movedEdgeGraph = (toolHelper, otherHelper) =>
  lock({
    devImporters: { 'packages/ui': { tool: '1.0.0', other: '1.0.0' } },
    snapshots: {
      'tool@1.0.0': { helper: toolHelper },
      'other@1.0.0': { helper: otherHelper },
      'helper@1.0.0': {},
      'helper@1.0.1': {},
    },
  });

const aliasGraph = (oldVersion) =>
  lock({
    devImporters: {
      'packages/ui': { typescript: '@typescript/typescript6@6.0.2' },
    },
    snapshots: {
      "'@typescript/typescript6@6.0.2'": {
        "'@typescript/old'": `typescript@${oldVersion}`,
      },
      [`typescript@${oldVersion}`]: {},
    },
  });

// An npm alias records the real package in the edge's value — the compiler
// is reached as `typescript: '@typescript/typescript6@6.0.2'`, and its own
// `'@typescript/old': typescript@6.0.3` — so the walk must continue under the
// real name, or everything beneath an alias is invisible to it.
// A tool's edge moving between two helper versions that are both reachable
// either way changes no snapshot, only an edge — and the package was built
// with a different graph all the same.
test('an edge moving between two snapshots that stay reachable is a change', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: movedEdgeGraph('1.0.0', '1.0.1'),
        headLock: movedEdgeGraph('1.0.1', '1.0.0'),
      }),
      ['@x/ui'],
    );
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: movedEdgeGraph('1.0.0', '1.0.1'),
        headLock: movedEdgeGraph('1.0.0', '1.0.1'),
      }),
      [],
    );
  });
});

test('the walk follows npm aliases to the snapshot they name', () => {
  inWorkspace(() => {
    const closure = collectClosure(wsPackages, 'apps/app');
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: aliasGraph('6.0.3'),
        headLock: aliasGraph('6.0.4'),
      }),
      ['@x/ui'],
    );
    assert.deepEqual(
      packagesChangedSince('app@4.0.0', closure, wsPackages, {
        refLock: aliasGraph('6.0.3'),
        headLock: aliasGraph('6.0.3'),
      }),
      [],
    );
  });
});

test('a member’s importer in the mirror must carry what the branch resolved for it', () => {
  const branch = (left, tool) =>
    lock({
      importers: { 'packages/core': { left } },
      devImporters: { 'packages/core': { tool } },
    });
  const args = {
    ...graphArgs,
    memberImporters: { 'packages/core': 'vendor/core' },
    refLock: branch('1.0.0', '1.0.0'),
    headLock: branch('1.0.1', '1.0.1'),
  };
  assert.throws(
    () =>
      assertBranchResolutionsCarried({
        ...args,
        mirrorLock: lock({
          importers: { 'vendor/core': { left: '1.0.0', tool: '1.0.0' } },
        }),
      }),
    (error) =>
      /vendor\/core → left: the branch resolves 1\.0\.1; the image would keep 1\.0\.0/.test(
        error.message,
      ) && !/tool/.test(error.message),
  );
  assertBranchResolutionsCarried({
    ...args,
    mirrorLock: lock({ importers: { 'vendor/core': { left: '1.0.1' } } }),
  });
});

const lockWithMember = (memberUi) =>
  lock({
    importers: {
      '.': {
        "'@x/ui'": 'file:vendor/x-ui-1.0.0.tgz(react@19.0.0)',
        "'@x/core'": 'link:vendor/core',
      },
      'vendor/editor': {
        "'@x/ui'": memberUi,
        "'@x/core'": 'link:../core',
        'only-here': '1.0.0',
      },
      'vendor/core': {},
    },
  });

test('the app and a member must install the same copy of a package', () => {
  const members = ['vendor/core', 'vendor/editor'];
  assertMembersShareInstances(
    lockWithMember('file:vendor/x-ui-1.0.0.tgz(react@19.0.0)'),
    members,
  );
  assert.throws(
    () =>
      assertMembersShareInstances(
        lockWithMember('file:vendor/x-ui-1.0.0.tgz(react@18.0.0)'),
        members,
      ),
    /vendor\/editor → @x\/ui: file:vendor\/x-ui-1\.0\.0\.tgz\(react@18\.0\.0\).*file:vendor\/x-ui-1\.0\.0\.tgz\(react@19\.0\.0\)/,
  );
  assert.throws(
    () => assertMembersShareInstances(lockWithMember('1.0.0'), ['vendor/gone']),
    /vendor\/gone.*no importer/,
  );
});

// What an unversioned tree produced: the pending network-query has the
// published one's version number, the bundled schema 8 interview keeps that
// published version, and so its registry copy alone proves nothing.
test('a vendored package or a member may not use a registry copy of a vendored package', () => {
  const stage = mkdtempSync(join(tmpdir(), 'stage-'));
  const manifest = {
    vendored: {
      '@x/exporters': 'x-exporters-3.0.0.tgz',
      '@x/query': 'x-query-1.2.6.tgz',
    },
    registry: [],
    kept: { '@x/query': '1.2.6' },
  };
  const query = 'file:vendor/x-query-1.2.6.tgz';
  const guard = ({ exporters = query, member = query }) => {
    writeFileSync(
      join(stage, 'pnpm-lock.yaml'),
      lock({
        importers: { 'vendor/core': { "'@x/query'": member } },
        snapshots: {
          "'@x/exporters@file:vendor/x-exporters-3.0.0.tgz(react@19.0.0)'": {
            "'@x/query'": exporters,
          },
          "'@x/query@file:vendor/x-query-1.2.6.tgz'": {},
          // The schema 8 stack's own registry packages.
          "'@x/interview@10.0.0'": { "'@x/query'": '1.2.6' },
          "'@x/query@1.2.6'": {},
        },
      }),
    );
    return assertVendoredLockfile(stage, manifest);
  };
  assert.match(guard({}), /2 vendored/);
  assert.throws(
    () => guard({ exporters: '1.2.6' }),
    /@x\/exporters@file:vendor\S+ → @x\/query: registry copy 1\.2\.6/,
  );
  assert.throws(
    () => guard({ member: '1.2.6(react@19.0.0)' }),
    /vendor\/core → @x\/query: registry copy 1\.2\.6/,
  );
});
