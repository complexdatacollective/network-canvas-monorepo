#!/usr/bin/env node
// Rewrites an app's package.json so it can be installed with plain `npm install`
// outside the pnpm workspace. Every pnpm-specific dependency specifier is resolved
// to a concrete, registry-installable version:
//
//   catalog:        -> the version pinned in pnpm-workspace.yaml's `catalog:` block
//   workspace:*     -> `^<version>` of the published monorepo package, OR dropped
//                      entirely when the workspace package is private (unpublishable,
//                      e.g. another app used only as a build-time dependency).
//                      A private RUNTIME dependency is never dropped: the caller
//                      vendors it and names it in `keepPrivate`, or this throws.
//
// After rewriting, it asserts that no `workspace:`/`catalog:` specifier remains.
//
// Usage:
//   node scripts/release/resolve-manifest.mjs <appDir> [--out <path>]
//   (omit --out to print the resolved manifest to stdout)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The repository root is the WORKING DIRECTORY, not this file's location. The
// hotfix lane (.github/workflows/hotfix-release.yml) runs main's copy of this
// tooling, checked out under `.hotfix-lane/`, against a hotfix branch's tree,
// so every path has to resolve against the tree being released rather than
// the tree the script came from. Every caller — the release jobs, the
// release-test harness, the script tests — already runs from the root.
const repoRoot = process.cwd();

// Checked when the workspace is read rather than at import: the mirror's
// publish phase imports this module from a checkout that holds only the
// tooling, and never touches the workspace.
function requireWorkspaceRoot() {
  if (!existsSync(join(repoRoot, 'pnpm-workspace.yaml'))) {
    throw new Error(
      `resolve-manifest: run from the monorepo root (no pnpm-workspace.yaml in ${repoRoot}).`,
    );
  }
  return repoRoot;
}

const DEP_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
];

// Parse the (single, default) `catalog:` block of pnpm-workspace.yaml into a
// { packageName: versionRange } map. Deliberately minimal — the block is a flat
// list of `key: value` pairs, optionally quoted.
export function parseCatalog(workspaceYaml) {
  const catalog = {};
  let inCatalog = false;
  for (const line of workspaceYaml.split('\n')) {
    if (/^catalog:\s*$/.test(line)) {
      inCatalog = true;
      continue;
    }
    if (!inCatalog) continue;
    if (/^\S/.test(line)) break; // dedent to column 0 ends the block
    const match = line.match(/^\s+(['"]?)([^'":]+)\1\s*:\s*(.+?)\s*$/);
    if (match) {
      const value = match[3].replace(/^['"]|['"]$/g, '');
      catalog[match[2]] = value;
    }
  }
  return catalog;
}

// Map of every workspace package name -> { version, private, dir } by scanning
// the directories that hold publishable/app packages. `tooling` is included
// because @codaco/tailwind-config lives there and is a real runtime dependency
// of the apps (Fresco depends on it directly). `dir` is the package directory
// relative to the repository root, for callers that need to read the package's
// own manifest or ask git what changed under it.
export function readWorkspacePackages() {
  const root = requireWorkspaceRoot();
  const map = {};
  for (const group of ['packages', 'apps', 'tooling']) {
    const base = join(root, group);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      const pkgPath = join(base, entry, 'package.json');
      if (!existsSync(pkgPath)) continue;
      const json = JSON.parse(readFileSync(pkgPath, 'utf8'));
      if (json.name) {
        map[json.name] = {
          version: json.version,
          private: Boolean(json.private),
          dir: `${group}/${entry}`,
        };
      }
    }
  }
  return map;
}

const RUNTIME_FIELDS = new Set(['dependencies', 'optionalDependencies']);

function resolveSpec(
  name,
  spec,
  { catalog, wsPackages, appName, keepPrivate, field },
) {
  if (spec.startsWith('catalog:')) {
    const named = spec.slice('catalog:'.length);
    if (named) {
      throw new Error(
        `${appName}: named catalog "${spec}" for "${name}" is not supported; only the default catalog is resolved.`,
      );
    }
    const version = catalog[name];
    if (!version) {
      throw new Error(`${appName}: no default catalog entry for "${name}".`);
    }
    return { action: 'set', version };
  }
  if (spec.startsWith('workspace:')) {
    const ws = wsPackages[name];
    if (!ws) {
      throw new Error(`${appName}: unknown workspace package "${name}".`);
    }
    if (ws.private) {
      if (keepPrivate.has(name)) {
        return { action: 'set', version: 'workspace:^' };
      }
      if (RUNTIME_FIELDS.has(field)) {
        throw new Error(
          `${appName}: runtime dependency on private package "${name}", which npm does not have and the caller does not vendor.`,
        );
      }
      return { action: 'drop' };
    }
    return { action: 'set', version: `^${ws.version}` };
  }
  return { action: 'keep' };
}

// Returns { manifest, dropped: string[] }. `keepPrivate` names the private
// packages that the caller vendors as workspace members beside the manifest;
// their `workspace:` specifiers stay.
export function resolveManifest(
  appDir,
  { catalog, wsPackages, keepPrivate = new Set() } = {},
) {
  const resolvedCatalog =
    catalog ??
    parseCatalog(
      readFileSync(join(requireWorkspaceRoot(), 'pnpm-workspace.yaml'), 'utf8'),
    );
  const resolvedWs = wsPackages ?? readWorkspacePackages();
  const manifest = JSON.parse(
    readFileSync(join(appDir, 'package.json'), 'utf8'),
  );
  const appName = manifest.name ?? appDir;
  const dropped = [];

  for (const field of DEP_FIELDS) {
    const deps = manifest[field];
    if (!deps) continue;
    for (const [name, spec] of Object.entries(deps)) {
      if (typeof spec !== 'string') continue;
      const result = resolveSpec(name, spec, {
        catalog: resolvedCatalog,
        wsPackages: resolvedWs,
        appName,
        keepPrivate,
        field,
      });
      if (result.action === 'set') deps[name] = result.version;
      else if (result.action === 'drop') {
        delete deps[name];
        dropped.push(name);
      }
    }
  }

  // Belt-and-braces: fail loudly if anything pnpm-specific survived.
  for (const field of DEP_FIELDS) {
    for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
      if (keepPrivate.has(name)) continue;
      if (typeof spec === 'string' && /^(workspace|catalog):/.test(spec)) {
        throw new Error(
          `${appName}: unresolved specifier "${spec}" for "${name}".`,
        );
      }
    }
  }

  return { manifest, dropped };
}

function main() {
  const argv = process.argv.slice(2);
  const appDir = argv[0];
  if (!appDir) {
    console.error(
      'Usage: node scripts/release/resolve-manifest.mjs <appDir> [--out <path>]',
    );
    process.exit(1);
  }
  const outIndex = argv.indexOf('--out');
  const outPath = outIndex !== -1 ? argv[outIndex + 1] : null;

  const { manifest, dropped } = resolveManifest(appDir);
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
  if (outPath) {
    writeFileSync(outPath, serialized);
    console.error(
      `[resolve-manifest] wrote ${outPath}` +
        (dropped.length
          ? ` (dropped private workspace deps: ${dropped.join(', ')})`
          : ''),
    );
  } else {
    process.stdout.write(serialized);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
