// Copies the private workspace packages that a mirrored app runs into the
// staged tree as source workspace members (`vendor/<directory name>`), so that
// a package npm does not have can still be in the released image. The members
// are copied from the commit being released, so they always match the public
// packages that they were developed with.
//
// The repository root is the working directory; see resolve-manifest.mjs.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';

import { parseCatalog, resolveManifest } from './resolve-manifest.mjs';

const RUNTIME_FIELDS = ['dependencies', 'optionalDependencies'];
const MEMBER_FIELDS = [...RUNTIME_FIELDS, 'peerDependencies'];

const readManifest = (dir) =>
  JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8'));

export const memberPath = (name, wsPackages) =>
  `vendor/${basename(wsPackages[name].dir)}`;

export function collectSourceMembers(wsPackages, appDir) {
  const members = new Set();
  const visit = (manifest, fields) => {
    for (const field of fields) {
      for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
        if (!spec.startsWith('workspace:')) continue;
        if (!wsPackages[name]?.private || members.has(name)) continue;
        members.add(name);
        visit(readManifest(wsPackages[name].dir), MEMBER_FIELDS);
      }
    }
  };
  visit(readManifest(appDir), RUNTIME_FIELDS);
  return [...members].toSorted((a, b) => a.localeCompare(b));
}

// What ships of a member whose content is not its `src`.
const MEMBER_CONTENT = {
  '@codaco/protocols': [
    'catalogue.generated.ts',
    'catalogue.ts',
    'manifest.json',
    'templates',
    'sample',
  ],
};

// Tests, stories and the hosts and fixtures that only they use. Paths are
// relative to the member, so `src/testing` is the package's own test kit.
const DEVELOPMENT_ONLY = [
  /(^|\/)(__tests__|__mocks__|node_modules|\.turbo)(\/|$)/,
  /^src\/testing(\/|$)/,
  /\.(test|stories|test-d)\.[cm]?[jt]sx?$/,
  /story(Fixtures|Host)\.[cm]?[jt]sx?$/i,
];

/** Whether a path, relative to its package, is of no use outside development. */
export const isDevelopmentOnly = (path) =>
  DEVELOPMENT_ONLY.some((pattern) => pattern.test(path));

// The files an `exports` entry names, through any nesting of conditions.
const exportTargets = (entry) =>
  typeof entry === 'string'
    ? [entry]
    : Object.values(entry ?? {}).flatMap(exportTargets);

export function vendorSourceMembers({ staging, members, wsPackages }) {
  const catalog = parseCatalog(readFileSync('pnpm-workspace.yaml', 'utf8'));
  const keepPrivate = new Set(members);
  const taken = new Map();
  for (const name of members) {
    const path = memberPath(name, wsPackages);
    if (taken.has(path)) {
      throw new Error(
        `${taken.get(path)} and ${name} would both be vendored at ${path}; rename one directory.`,
      );
    }
    taken.set(path, name);
  }

  for (const [path, name] of taken) {
    const source = resolve(wsPackages[name].dir);
    const target = join(staging, path);
    for (const entry of MEMBER_CONTENT[name] ?? ['src']) {
      const from = join(source, entry);
      if (!existsSync(from)) throw new Error(`${name} has no ${entry}`);
      cpSync(from, join(target, entry), {
        recursive: true,
        filter: (file) =>
          !isDevelopmentOnly(relative(source, file).split(sep).join('/')),
      });
    }

    const { manifest } = resolveManifest(source, {
      catalog,
      wsPackages,
      keepPrivate,
    });
    delete manifest.devDependencies;
    delete manifest.scripts;
    delete manifest.files;
    if (manifest.exports) {
      // A pattern's target is checked up to its `*`.
      manifest.exports = Object.fromEntries(
        Object.entries(manifest.exports).filter(([, entry]) =>
          exportTargets(entry).every((file) =>
            existsSync(join(target, file.split('*')[0])),
          ),
        ),
      );
    }
    writeFileSync(
      join(target, 'package.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
  }
}

const PACKAGES_BLOCK = /^packages:\n((?: +- .*\n)+)/m;

// Members are listed by path: `vendor/*` would also match the vendored Vitest
// config, which is a `file:` dependency.
export function withWorkspaceMembers(workspaceYaml, paths) {
  if (!PACKAGES_BLOCK.test(workspaceYaml)) {
    throw new Error('pnpm-workspace.yaml has no packages: block to extend.');
  }
  const lines = ['.', ...paths].map((path) => `  - '${path}'\n`);
  return workspaceYaml.replace(
    PACKAGES_BLOCK,
    () => `packages:\n${lines.join('')}`,
  );
}

// The members a staged workspace policy lists; the inverse of the above.
export function workspaceMemberPaths(workspaceYaml) {
  const [, lines = ''] = PACKAGES_BLOCK.exec(workspaceYaml) ?? [];
  return [...lines.matchAll(/^ +- '(vendor\/[^']+)'$/gm)].map(
    ([, path]) => path,
  );
}
