import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { onTestFinished, test } from 'vitest';

import { resolveManifest } from './resolve-manifest.mjs';
import {
  collectSourceMembers,
  memberPath,
  vendorSourceMembers,
  withWorkspaceMembers,
  workspaceMemberPaths,
} from './vendor-source-members.mjs';

const WORKSPACE_YAML =
  "packages:\n  - 'packages/*'\ncatalog:\n  zod: ^4.0.0\n  react: ^19.0.0\n";

const wsPackages = {
  '@x/editor': { version: '0.1.0', private: true, dir: 'packages/editor' },
  '@x/core': { version: '0.2.0', private: true, dir: 'packages/core' },
  '@x/pictures': { version: '0.0.1', private: true, dir: 'packages/pictures' },
  '@x/config': { version: '0.0.1', private: true, dir: 'packages/config' },
  '@x/ui': { version: '9.0.0', private: false, dir: 'packages/ui' },
};

const manifests = {
  'apps/app': {
    name: 'app',
    version: '5.0.0',
    dependencies: { '@x/editor': 'workspace:^', 'zod': 'catalog:' },
    devDependencies: { '@x/config': 'workspace:^' },
  },
  'packages/editor': {
    name: '@x/editor',
    version: '0.1.0',
    private: true,
    exports: {
      './Editor': './src/Editor.tsx',
      './locales/*': './src/locales/*',
      './testing/host': './src/testing/host.ts',
      './story': './src/hostStoryFixtures.ts',
      './built': {
        types: './src/Editor.tsx',
        default: './dist/Editor.js',
      },
    },
    scripts: { test: 'vitest run' },
    dependencies: { '@x/core': 'workspace:^', 'zod': 'catalog:' },
    devDependencies: { '@x/config': 'workspace:^', '@x/ui': 'workspace:^' },
    peerDependencies: {
      '@x/pictures': 'workspace:^',
      '@x/ui': 'workspace:^',
      'react': 'catalog:',
    },
  },
  'packages/core': {
    name: '@x/core',
    version: '0.2.0',
    private: true,
    exports: { './apply': './src/apply.ts' },
    dependencies: { '@x/ui': 'workspace:^' },
  },
  'packages/pictures': {
    name: '@x/pictures',
    version: '0.0.1',
    private: true,
    exports: { './Picture': './src/Picture.tsx' },
  },
};

const sources = [
  'packages/editor/src/Editor.tsx',
  'packages/editor/src/Editor.test.tsx',
  'packages/editor/src/Editor.stories.tsx',
  'packages/editor/src/hostStoryFixtures.ts',
  'packages/editor/src/editorStoryHost.tsx',
  'packages/editor/src/form/stageHistory.ts',
  'packages/editor/src/form/__tests__/stageHistory.test.ts',
  'packages/editor/src/form/testing/kept.ts',
  'packages/editor/src/locales/en.json',
  'packages/editor/src/testing/host.ts',
  'packages/editor/scripts/extract.mjs',
  'packages/core/src/apply.ts',
  'packages/pictures/src/Picture.tsx',
];

// Runs `fn` in a throwaway workspace: the modules read the repository from the
// working directory.
function inWorkspace(fn) {
  const root = mkdtempSync(join(tmpdir(), 'members-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, contents) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  write('pnpm-workspace.yaml', WORKSPACE_YAML);
  for (const [dir, manifest] of Object.entries(manifests)) {
    write(`${dir}/package.json`, JSON.stringify(manifest));
  }
  for (const path of sources) write(path, '\n');
  const previous = process.cwd();
  process.chdir(root);
  try {
    return fn({ root, write });
  } finally {
    process.chdir(previous);
  }
}

test('members are the private packages the app runs, directly or through each other', () => {
  inWorkspace(({ root }) => {
    // @x/config is private too, but only devDependencies name it.
    const members = ['@x/core', '@x/editor', '@x/pictures'];
    assert.deepEqual(collectSourceMembers(wsPackages, 'apps/app'), members);
    assert.deepEqual(
      collectSourceMembers(wsPackages, join(root, 'apps/app')),
      members,
    );
  });
});

test('a vendored member carries only what the app runs', () => {
  inWorkspace(({ root }) => {
    const staging = join(root, 'stage');
    vendorSourceMembers({
      staging,
      members: collectSourceMembers(wsPackages, 'apps/app'),
      wsPackages,
    });
    assert.equal(memberPath('@x/editor', wsPackages), 'vendor/editor');
    const has = (path) => existsSync(join(staging, 'vendor/editor', path));
    for (const path of [
      'src/Editor.tsx',
      'src/form/stageHistory.ts',
      'src/form/testing/kept.ts',
      'src/locales/en.json',
    ]) {
      assert.ok(has(path), `${path} ships`);
    }
    for (const path of [
      'src/Editor.test.tsx',
      'src/Editor.stories.tsx',
      'src/hostStoryFixtures.ts',
      'src/editorStoryHost.tsx',
      'src/form/__tests__',
      'src/testing',
      'scripts',
    ]) {
      assert.ok(!has(path), `${path} does not ship`);
    }

    const manifest = JSON.parse(
      readFileSync(join(staging, 'vendor/editor/package.json'), 'utf8'),
    );
    assert.deepEqual(manifest, {
      name: '@x/editor',
      version: '0.1.0',
      private: true,
      exports: {
        './Editor': './src/Editor.tsx',
        './locales/*': './src/locales/*',
      },
      dependencies: { '@x/core': 'workspace:^', 'zod': '^4.0.0' },
      peerDependencies: {
        '@x/pictures': 'workspace:^',
        '@x/ui': '^9.0.0',
        'react': '^19.0.0',
      },
    });
  });
});

test('two members with the same directory name are refused', () => {
  inWorkspace(({ root, write }) => {
    write(
      'apps/editor/package.json',
      JSON.stringify({ name: '@x/other-editor', version: '1.0.0' }),
    );
    write('apps/editor/src/index.ts', '\n');
    assert.throws(
      () =>
        vendorSourceMembers({
          staging: join(root, 'stage'),
          members: ['@x/editor', '@x/other-editor'],
          wsPackages: {
            ...wsPackages,
            '@x/other-editor': {
              version: '1.0.0',
              private: true,
              dir: 'apps/editor',
            },
          },
        }),
      /@x\/editor and @x\/other-editor.*vendor\/editor/,
    );
  });
});

test('the workspace policy lists exactly the members, by path', () => {
  const policy =
    "# note\npackages:\n  - '.'\n  - 'vendor/gone'\n\nautoInstallPeers: true\n";
  const updated = withWorkspaceMembers(policy, ['vendor/core', 'vendor/ui']);
  assert.equal(
    updated,
    "# note\npackages:\n  - '.'\n  - 'vendor/core'\n  - 'vendor/ui'\n\nautoInstallPeers: true\n",
  );
  assert.deepEqual(workspaceMemberPaths(updated), ['vendor/core', 'vendor/ui']);
  assert.deepEqual(workspaceMemberPaths(withWorkspaceMembers(updated, [])), []);
  assert.throws(
    () => withWorkspaceMembers('autoInstallPeers: true\n', []),
    /no packages: block/,
  );
});

test('a private runtime dependency is kept or refused, never dropped', () => {
  inWorkspace(({ root }) => {
    const catalog = { zod: '^4.0.0' };
    const appDir = join(root, 'apps/app');
    assert.throws(
      () => resolveManifest(appDir, { catalog, wsPackages }),
      /app.*private.*@x\/editor/,
    );
    const { manifest, dropped } = resolveManifest(appDir, {
      catalog,
      wsPackages,
      keepPrivate: new Set(['@x/editor']),
    });
    assert.deepEqual(manifest.dependencies, {
      '@x/editor': 'workspace:^',
      'zod': '^4.0.0',
    });
    assert.deepEqual(manifest.devDependencies, {});
    assert.deepEqual(dropped, ['@x/config']);
  });
});
