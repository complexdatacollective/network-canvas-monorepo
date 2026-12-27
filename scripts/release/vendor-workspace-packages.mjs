#!/usr/bin/env node
// Vendors workspace `@codaco/*` packages into a mirror-staged Fresco tree as
// packed tarballs, so the image built from that tree runs the packages' source
// from THIS checkout instead of installing whatever npm publishes under the
// same version numbers.
//
// Two callers, one mechanism:
//   - apps/fresco/release-test/scripts/bundle-pending-packages.mjs vendors the
//     packages the pending Changesets release plan will publish, so the
//     release-test image approximates the future released artifact.
//   - scripts/release/mirror-app.mjs --vendor-changed-since <ref> vendors the packages
//     whose source differs from <ref>, so a hotfix cut from a release tag
//     ships its cherry-picked library fixes without publishing anything to npm.
//
// Either way the staged tree gets: <stage>/vendor/*.tgz (pnpm pack applies
// publishConfig, exactly like `changeset publish`), pnpm overrides mapping
// each vendored package onto its tarball so direct AND transitive ranges
// resolve to it, grep-anchored Dockerfile edits so both install stages see
// vendor/, and a bundle-manifest.json recording what was vendored and what
// stayed on the registry.
//
// The repository root is the working directory, for the reason given in
// resolve-manifest.mjs: the hotfix lane runs main's copy of this file against
// another branch's tree.
//
// CLI:
//   node scripts/release/vendor-workspace-packages.mjs --assert-lockfile <stage-dir>
//     Fails unless the staged lockfile resolves every package named in
//     <stage-dir>/bundle-manifest.json to its tarball and nowhere else, and
//     gives the app and each vendored source member (vendor-source-members.mjs)
//     the same copy of every package they share.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { parseCatalog } from './resolve-manifest.mjs';
import {
  collectSourceMembers,
  workspaceMemberPaths,
} from './vendor-source-members.mjs';

// Read at call time rather than import time, so a caller that changes
// directory after importing (the tests do) is honoured.
const repoRoot = () => process.cwd();

// The fields that ship in a published manifest. A package's devDependencies
// never install for a consumer, so they neither extend the closure nor make
// the package a dependent of anything.
const PUBLISHED_DEP_FIELDS = [
  'dependencies',
  'optionalDependencies',
  'peerDependencies',
];

// Every field, for asking what a package is BUILT from: a devDependency (a
// shared tsconfig, a build tool) shapes the artifact even though it never
// ships in it. Runtime dependencies on other workspace packages are
// `withDependents`' business.
const ALL_DEP_FIELDS = [...PUBLISHED_DEP_FIELDS, 'devDependencies'];

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} exited with ${result.status}`);
  }
}

function readManifest(dir) {
  return JSON.parse(
    readFileSync(resolve(repoRoot(), dir, 'package.json'), 'utf8'),
  );
}

// The workspace packages `manifest` names in `fields`, in declaration order.
function workspaceDeps(manifest, fields) {
  const names = [];
  for (const field of fields) {
    for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
      if (typeof spec === 'string' && spec.startsWith('workspace:')) {
        names.push(name);
      }
    }
  }
  return names;
}

// The app's published-workspace dependency closure: every non-private
// workspace package reachable from `appDir` through workspace: specifiers,
// sorted by name. The app contributes dependencies AND devDependencies (both
// install during the image build); packages contribute only the fields that
// ship in their published manifests, and so do the private packages that are
// vendored as source members.
export function collectClosure(wsPackages, appDir = 'apps/fresco') {
  const appManifest = readManifest(appDir);
  const appName = appManifest.name ?? appDir;
  const members = new Set(collectSourceMembers(wsPackages, appDir));
  const closure = new Set();
  const visit = (manifest, fields, from) => {
    for (const name of workspaceDeps(manifest, fields)) {
      const ws = wsPackages[name];
      if (!ws) throw new Error(`${from}: unknown workspace package ${name}`);
      if (ws.private) {
        // Private packages cannot appear in a published manifest's runtime
        // fields. The app's private devDependencies are dropped by
        // resolveManifest, and what the app and its members run is a member.
        if (from === appName || members.has(from)) continue;
        throw new Error(
          `${from} has a runtime workspace dependency on private package ${name}; it cannot be bundled.`,
        );
      }
      if (closure.has(name)) continue;
      closure.add(name);
      visit(readManifest(ws.dir), PUBLISHED_DEP_FIELDS, name);
    }
  };
  // The app's runtime fields the mirrored manifest keeps, plus its
  // devDependencies: all of them install in the image.
  visit(
    appManifest,
    ['dependencies', 'optionalDependencies', 'devDependencies'],
    appName,
  );
  for (const name of members) {
    visit(readManifest(wsPackages[name].dir), PUBLISHED_DEP_FIELDS, name);
  }
  return [...closure].toSorted((a, b) => a.localeCompare(b));
}

// The default catalog entries whose pinned version differs between `ref` and
// HEAD (added, removed or changed). A catalog that did not exist at `ref`
// counts as wholly changed.
function catalogEntriesChangedSince(ref) {
  const head = parseCatalog(
    readFileSync(join(repoRoot(), 'pnpm-workspace.yaml'), 'utf8'),
  );
  const shown = spawnSync('git', ['show', `${ref}:pnpm-workspace.yaml`], {
    cwd: repoRoot(),
    encoding: 'utf8',
  });
  const before = shown.status === 0 ? parseCatalog(shown.stdout) : {};
  const changed = new Set();
  for (const name of new Set([...Object.keys(before), ...Object.keys(head)])) {
    if (before[name] !== head[name]) changed.add(name);
  }
  return changed;
}

// The snapshot an edge resolves to. An edge's value is normally a version
// (with its peer suffix), keyed under the dependency's own name; for an npm
// alias — `typescript: '@typescript/typescript6@6.0.2'`, `'@typescript/old':
// typescript@6.0.3` — it is the real package's `name@version`, and that is
// the snapshot's key. A version never contains `@` before its peer suffix, so
// one there means the value already names the package.
const snapshotKey = (dep, version) =>
  /^(@[^/]+\/)?[^@(]+@/.test(version) ? version : `${dep}@${version}`;

// Everything an importer's resolution reaches — every snapshot, by full key,
// and every edge between them — starting from the importer's own edges and
// following the lockfile's snapshots. Two importers with identical direct
// edges were still built with different tools if a dependency of a tool
// moved: the graph beneath the edge is the build input, not the edge alone.
// The edges are recorded too, not only the snapshots: a tool's edge moving
// from one helper version to another that was already reachable elsewhere
// changes no snapshot set, but it is a different graph. Edges to workspace
// packages (`link:`) and to local tarballs have no snapshot to follow and are
// compared as they are.
function reachableResolutions(edges, importer) {
  const seen = new Set();
  const queue = [];
  const edge = (parent, dep, version) => {
    const child = snapshotKey(dep, version);
    seen.add(`${parent} → ${child}`);
    queue.push(child);
  };
  for (const [dep, version] of edges.importers.get(importer) ?? new Map()) {
    edge(importer, dep, version);
  }
  while (queue.length) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    for (const [dep, version] of edges.snapshots.get(key) ?? new Map()) {
      edge(key, dep, version);
    }
  }
  return seen;
}

// The members of `names` whose built artifact would differ from the one
// `ref` produced: the package's own directory changed, a default catalog
// entry it consumes (in any field) was re-pinned, (given both root
// lockfiles) anything its resolution reaches resolved differently, or a
// workspace package it is built with — a devDependency such as a shared
// tsconfig or a sibling's Vite plugin — changed for any of those reasons,
// transitively. A hotfix that only re-pins a catalog entry used by one closure
// package must still vendor that package: the verify step builds it against
// the new pin, and an image installing the published artifact would not
// carry the change at all. Committed state only — a hotfix lane releases a
// checked-out branch, never a working tree — so any change under a directory
// counts, tests and stories included: a needless tarball costs bytes, a
// missing one ships stale code.
export function packagesChangedSince(
  ref,
  names,
  wsPackages,
  { refLock, headLock } = {},
) {
  const changedCatalog = catalogEntriesChangedSince(ref);
  // With both root lockfiles, a package whose resolution reaches ANY package
  // resolved differently since the release — a build tool bumped in the
  // lockfile alone, with no manifest or catalog edit, or a dependency of that
  // tool moved beneath an unchanged direct edge — is rebuilt too: its
  // published artifact was made with the old graph.
  const refEdges = refLock && headLock ? lockfileEdges(refLock) : null;
  const headEdges = refLock && headLock ? lockfileEdges(headLock) : null;
  const importerResolutionChanged = (name) => {
    if (!refEdges || !headEdges) return false;
    const dir = wsPackages[name].dir;
    const before = reachableResolutions(refEdges, dir);
    const after = reachableResolutions(headEdges, dir);
    if (before.size !== after.size) return true;
    for (const key of after) {
      if (!before.has(key)) return true;
    }
    return false;
  };
  const dirChanged = new Map();
  const directoryChanged = (name) => {
    if (!dirChanged.has(name)) {
      const { dir } = wsPackages[name];
      const result = spawnSync(
        'git',
        ['diff', '--quiet', ref, 'HEAD', '--', dir],
        { cwd: repoRoot(), encoding: 'utf8' },
      );
      if (result.status !== 0 && result.status !== 1) {
        throw new Error(
          `git diff --quiet ${ref} HEAD -- ${dir} exited with ${result.status}: ${result.stderr}`,
        );
      }
      dirChanged.set(name, result.status === 1);
    }
    return dirChanged.get(name);
  };

  // A package's own reasons to be rebuilt: its directory, a catalog entry it
  // consumes (in any field), or anything its resolution reaches.
  const changedItself = (name) => {
    if (directoryChanged(name)) return true;
    if (importerResolutionChanged(name)) return true;
    const manifest = readManifest(wsPackages[name].dir);
    for (const field of ALL_DEP_FIELDS) {
      for (const [dep, spec] of Object.entries(manifest[field] ?? {})) {
        if (
          typeof spec === 'string' &&
          spec.startsWith('catalog:') &&
          changedCatalog.has(dep)
        ) {
          return true;
        }
      }
    }
    return false;
  };
  const workspaceDevDeps = (name) =>
    Object.entries(readManifest(wsPackages[name].dir).devDependencies ?? {})
      .filter(
        ([dep, spec]) =>
          typeof spec === 'string' &&
          spec.startsWith('workspace:') &&
          wsPackages[dep],
      )
      .map(([dep]) => dep);

  // Then to a fixed point over workspace devDependencies, across every
  // workspace package: whatever a package is built with — a shared tsconfig,
  // a sibling's Vite plugin — that changed for any of those reasons, or was
  // itself built with something that did, rebuilds it too. Propagating only
  // a build dependency's directory change left its consumers unrebuilt when
  // it changed through the catalog or the lockfile instead.
  const changed = new Set(Object.keys(wsPackages).filter(changedItself));
  let grew = true;
  while (grew) {
    grew = false;
    for (const name of Object.keys(wsPackages)) {
      if (changed.has(name)) continue;
      if (workspaceDevDeps(name).some((dep) => changed.has(dep))) {
        changed.add(name);
        grew = true;
      }
    }
  }
  return names.filter((name) => changed.has(name));
}

// The dependency fields of a manifest at `ref` and at HEAD, or `null` where
// the file does not exist. Only these fields drive resolution; a version bump
// — which every hotfix makes to the app's own manifest — does not.
function specifiersAt(ref, path, fields) {
  const shown = spawnSync('git', ['show', `${ref}:${path}`], {
    cwd: repoRoot(),
    encoding: 'utf8',
  });
  if (shown.status !== 0) return null;
  const manifest = JSON.parse(shown.stdout);
  return JSON.stringify(fields.map((f) => manifest[f] ?? null));
}

// pnpm-workspace.yaml with its default catalog block removed, at `ref`: the
// part of the file — root overrides, allowed builds, the cooldown — that the
// mirror never carries. Its policy is seeded from the released mirror's own.
function workspacePolicyOutsideCatalog(ref) {
  const shown = spawnSync('git', ['show', `${ref}:pnpm-workspace.yaml`], {
    cwd: repoRoot(),
    encoding: 'utf8',
  });
  if (shown.status !== 0) return null;
  const kept = [];
  let inCatalog = false;
  for (const line of shown.stdout.split('\n')) {
    if (/^catalog:\s*$/.test(line)) {
      inCatalog = true;
      continue;
    }
    if (inCatalog && /^\S/.test(line)) inCatalog = false;
    if (!inCatalog) kept.push(line);
  }
  return kept.join('\n');
}

// A hotfix whose dependency change lives only in the root lockfile — a
// transitive patch inside an unchanged range — cannot reach the image: the
// mirror's resolution starts from the released mirror's own lockfile and
// re-resolves only the specifiers that changed, and nothing in the branch's
// lockfile is consulted. Refuse, rather than ship a release that silently
// lacks the fix it was verified with. What the mirror carries, and so what
// explains a lockfile change: a change to the dependency fields (or the
// `pnpm` block) of a workspace manifest, or a re-pin of a default catalog
// entry some workspace manifest consumes. What it does not carry: a version
// bump (every hotfix makes one and it resolves nothing), a catalog entry
// nothing in the closure consumes (unless the mirror itself reads it — see
// `mirrorCatalogEntries`), a manifest outside the app, its closure and its
// source `members`, a member's devDependencies (its source ships, its tools do
// not), and everything in pnpm-workspace.yaml outside the
// catalog — root overrides included — since the mirror's policy is seeded
// from the released mirror's own. A branch whose only dependency change is
// one of those is refused with the way to make it a change the mirror
// carries.
export function assertSpecifierDrivenChanges(
  ref,
  appDir,
  closure,
  wsPackages,
  { mirrorCatalogEntries = [], members = [] } = {},
) {
  const changed = (paths) => {
    const result = spawnSync(
      'git',
      ['diff', '--quiet', ref, 'HEAD', '--', ...paths],
      { cwd: repoRoot(), encoding: 'utf8' },
    );
    if (result.status !== 0 && result.status !== 1) {
      throw new Error(
        `git diff --quiet ${ref} HEAD -- ${paths.join(' ')} exited with ${result.status}: ${result.stderr}`,
      );
    }
    return result.status === 1;
  };
  const policyChanged =
    changed(['pnpm-workspace.yaml']) &&
    workspacePolicyOutsideCatalog(ref) !==
      workspacePolicyOutsideCatalog('HEAD');
  if (policyChanged) {
    console.error(
      `[vendor] pnpm-workspace.yaml changed outside its catalog since ${ref}; the mirror's policy is seeded from the released mirror, so that change does not reach the image.`,
    );
  }
  if (!changed(['pnpm-lock.yaml'])) return;

  // Only the app's manifest and its closure packages' reach the mirror; a
  // manifest outside them (another app, a private build input) resolves
  // nothing in the image and so explains nothing.
  const manifestOf = (name) => join(wsPackages[name].dir, 'package.json');
  const manifests = [
    { path: join(appDir, 'package.json'), fields: ALL_DEP_FIELDS },
    ...closure.map((name) => ({
      path: manifestOf(name),
      fields: ALL_DEP_FIELDS,
    })),
    ...members.map((name) => ({
      path: manifestOf(name),
      fields: PUBLISHED_DEP_FIELDS,
    })),
  ];
  for (const { path, fields } of manifests) {
    const compared = [...fields, 'pnpm'];
    if (
      specifiersAt(ref, path, compared) !== specifiersAt('HEAD', path, compared)
    ) {
      return;
    }
  }
  const changedCatalog = catalogEntriesChangedSince(ref);
  // Entries the mirror reads from the catalog on the app's behalf — a
  // synthesized devDependency, a catalog-backed override — are carried
  // without any manifest naming them.
  if (mirrorCatalogEntries.some((entry) => changedCatalog.has(entry))) return;
  if (changedCatalog.size) {
    for (const { path, fields } of manifests) {
      if (!existsSync(join(repoRoot(), path))) continue;
      const manifest = JSON.parse(readFileSync(join(repoRoot(), path), 'utf8'));
      for (const field of fields) {
        for (const [dep, spec] of Object.entries(manifest[field] ?? {})) {
          if (
            typeof spec === 'string' &&
            spec.startsWith('catalog:') &&
            changedCatalog.has(dep)
          ) {
            return;
          }
        }
      }
    }
  }
  throw new Error(
    `The tree changes pnpm-lock.yaml since ${ref} without changing any dependency specifier the mirror carries — a manifest's dependency fields, or a catalog entry a workspace manifest consumes. ` +
      (policyChanged
        ? 'A root pnpm-workspace.yaml override or policy change does not reach the image, whose policy is seeded from the released mirror. '
        : "A lockfile-only dependency change, or one made in a manifest outside the app and its closure, cannot reach the image, whose resolution starts from the released mirror's lockfile. ") +
      'Pin the version in the affected package.json of the app or a closure package, or re-pin a catalog entry one of them consumes, so the mirror re-resolves it.',
  );
}

// A pnpm v9 lockfile's resolution graph as EDGES: for every importer (a
// workspace package, by its path) and every snapshot (a resolved package, by
// its full key — `name@version` PLUS its peer suffix, since one version
// resolved against two peer contexts is two graphs, and merging them would
// let one context's edge answer for the other's), the dependency name →
// resolved version it was locked to, peer suffix included: a resolution
// that moved only to another peer context is still a different resolution. Edges, not a flat set of
// versions: a move from `foo@1` to `foo@2` where some other workspace already
// used `foo@2` changes no version set, but it changes an edge.
const unquote = (key) => key.replace(/^'(.*)'$/, '$1');
// An importer or a snapshot without dependencies is written `key: {}`.
const entryKey = (line) => unquote(line.replace(/:(?: \{\})?$/, ''));

export function lockfileEdges(lockfile) {
  const importers = new Map();
  const importerDevDeps = new Map();
  const snapshots = new Map();
  let section = null;
  let key = null;
  let field = null;
  let dep = null;
  for (const line of lockfile.split('\n')) {
    if (/^\S/.test(line)) {
      section = line.replace(/:\s*$/, '');
      key = null;
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const text = line.trim();
    if (section === 'importers') {
      if (indent === 2) {
        key = entryKey(text);
        importers.set(key, new Map());
      } else if (indent === 4) {
        field = text.replace(/:$/, '');
      } else if (indent === 6) {
        dep = unquote(text.replace(/:$/, ''));
      } else if (indent === 8 && key !== null && dep !== null) {
        const match = /^version:\s*(.+)$/.exec(text);
        if (match && /dependencies$/i.test(field ?? '')) {
          importers.get(key).set(dep, unquote(match[1]));
          if (field === 'devDependencies') {
            if (!importerDevDeps.has(key)) importerDevDeps.set(key, new Set());
            importerDevDeps.get(key).add(dep);
          }
        }
      }
    } else if (section === 'snapshots') {
      if (indent === 2) {
        key = entryKey(text);
        snapshots.set(key, new Map());
      } else if (indent === 4) {
        field = text.replace(/:$/, '');
      } else if (
        indent === 6 &&
        key !== null &&
        /dependencies$/i.test(field ?? '')
      ) {
        const match = /^('?[^']+?'?):\s*(.+)$/.exec(text);
        if (match) {
          snapshots.get(key).set(unquote(match[1]), unquote(match[2]));
        }
      }
    }
  }
  return { importers, importerDevDeps, snapshots };
}

// After the mirror has resolved: every dependency edge the branch changed
// since the release (in the root lockfile) that the image also has must
// resolve in the mirror to the branch's version. The specifier guard above
// says whether a lockfile change is explained at all; this says whether each
// change actually arrived — a manifest edit for one dependency must not mask
// a lockfile-only patch to another, which the seeded resolution would leave
// at the released version. The app's importer corresponds to the mirror's
// root importer; a closure package's importer to every snapshot the mirror
// has for it (a tarball or a registry version, in each peer context); every
// other snapshot to the mirror's snapshot with the same full key. A packed
// package's snapshot carries only its published dependencies, so a closure
// package's devDependency edges — build inputs, already in the rebuilt
// tarball — are not compared against it. A source member's importer
// corresponds to the mirror's own importer for it (`memberImporters` maps one
// to the other), again without its devDependencies. An edge the mirror does not have
// cannot be checked and is not; edges to workspace packages are the
// vendoring's business.
export function assertBranchResolutionsCarried({
  refLock,
  headLock,
  mirrorLock,
  appImporter,
  closureImporters,
  memberImporters = {},
  workspaceNames,
}) {
  const ref = lockfileEdges(refLock);
  const head = lockfileEdges(headLock);
  const mirror = lockfileEdges(mirrorLock);
  const missing = [];
  const check = (label, refEdges, headEdges, mirrorEdges, skip = new Set()) => {
    if (!mirrorEdges) return;
    for (const [dep, version] of headEdges) {
      if (workspaceNames.has(dep) || skip.has(dep)) continue;
      if (refEdges?.get(dep) === version) continue;
      const inMirror = mirrorEdges.get(dep);
      if (inMirror === version) continue;
      missing.push(
        `${label} → ${dep}: the branch resolves ${version}; the image would keep ${inMirror ?? 'nothing'}`,
      );
    }
  };
  const mirrorSnapshotsFor = (name) =>
    [...mirror.snapshots.entries()].filter(([key]) =>
      key.startsWith(`${name}@`),
    );

  check(
    appImporter,
    ref.importers.get(appImporter),
    head.importers.get(appImporter) ?? new Map(),
    mirror.importers.get('.'),
  );
  for (const [importer, name] of Object.entries(closureImporters)) {
    for (const [key, edges] of mirrorSnapshotsFor(name)) {
      check(
        key,
        ref.importers.get(importer),
        head.importers.get(importer) ?? new Map(),
        edges,
        head.importerDevDeps.get(importer),
      );
    }
  }
  for (const [importer, path] of Object.entries(memberImporters)) {
    check(
      path,
      ref.importers.get(importer),
      head.importers.get(importer) ?? new Map(),
      mirror.importers.get(path),
      head.importerDevDeps.get(importer),
    );
  }
  for (const [parent, edges] of head.snapshots) {
    check(
      parent,
      ref.snapshots.get(parent),
      edges,
      mirror.snapshots.get(parent),
    );
  }
  if (missing.length) {
    throw new Error(
      `The branch changed resolutions the mirror does not carry:\n  ${missing.join('\n  ')}\nA transitive fix reaches the image only through a specifier the mirror resolves: pin it in the affected package.json of the app or a closure package, or in a catalog entry one of them consumes.`,
    );
  }
}

// The packages a seeded workspace policy still resolves to local tarballs —
// the ones the PREVIOUS hotfix vendored, which no release has published
// since. Their source is unchanged since that release's tag, so change
// detection would leave them on the registry, where the fixed version does
// not exist; they have to be vendored again from this tree. The stale
// `file:vendor/` override lines are removed here so `vendorPackages` writes
// fresh ones; every other override the release carried stays.
export function previouslyVendoredPackages(stageDir) {
  const workspaceYamlPath = join(stageDir, 'pnpm-workspace.yaml');
  if (!existsSync(workspaceYamlPath)) return [];
  const lines = readFileSync(workspaceYamlPath, 'utf8').split('\n');
  const names = [];
  const kept = lines.filter((line) => {
    const match = /^\s+'(@?[^@']+)(?:@[^']*)?':\s*'file:vendor\//.exec(line);
    if (!match) return true;
    names.push(match[1]);
    return false;
  });
  if (names.length) writeFileSync(workspaceYamlPath, kept.join('\n'));
  return names;
}

// `names` plus every closure package that depends on one of them, directly or
// through other closure packages, in closure order. A dependent's published
// build is what the image would otherwise install, and that build was made
// against the dependency as it was — so a dependent goes into the image
// rebuilt from this tree too, whatever its own source did. The overrides make
// its ranges resolve to the vendored tarballs regardless.
export function withDependents(names, closure, wsPackages) {
  const selected = new Set(names);
  let grew = true;
  while (grew) {
    grew = false;
    for (const name of closure) {
      if (selected.has(name)) continue;
      const deps = workspaceDeps(
        readManifest(wsPackages[name].dir),
        PUBLISHED_DEP_FIELDS,
      );
      if (deps.some((dep) => selected.has(dep))) {
        selected.add(name);
        grew = true;
      }
    }
  }
  return closure.filter((name) => selected.has(name));
}

function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!match) throw new Error(`not a semver version: ${version}`);
  return { major: Number(match[1]), minor: Number(match[2]) };
}

// The lowest version of the release line `version` belongs to: the floor of
// its caret range, so `11.2.0` → `11.0.0` and `0.3.1` → `0.3.0`.
function releaseLineFloor(version) {
  const { major, minor } = parseVersion(version);
  return major > 0 ? `${major}.0.0` : `0.${minor}.0`;
}

// Whether a registry `version` of a vendored package is on the vendored
// version's release line or a later one — what the override replaces.
export function onVendoredLine(version, vendoredVersion) {
  const v = parseVersion(version);
  const floor = parseVersion(releaseLineFloor(vendoredVersion));
  return v.major !== floor.major
    ? v.major > floor.major
    : v.minor >= floor.minor;
}

// The exact releases the bundled schema 8 interview pins
// (`apps/fresco/schema-8`), by name, as the staged tree carries them. Those
// edges must keep the released code, whatever is vendored.
export function keptVersions(stageDir) {
  const manifestPath = join(stageDir, 'schema-8', 'package.json');
  if (!existsSync(manifestPath)) return {};
  const { dependencies = {} } = JSON.parse(readFileSync(manifestPath, 'utf8'));
  return Object.fromEntries(
    Object.entries(dependencies).filter(([, version]) =>
      /^\d+\.\d+\.\d+$/.test(version),
    ),
  );
}

// The override key for a vendored package. pnpm overrides a range keyed by a
// selector wherever the dependency's own range intersects it, so the key
// reaches every range on the vendored version's release line and later ones,
// and nothing older. Older lines are deliberate: Fresco bundles the schema 8
// interview (`apps/fresco/schema-8`), which pins the schema 8 releases of
// these packages, and a bare-name key would swap the pending code into it.
// When that pin (`keptVersion`) is on the vendored line itself, as a minor
// release leaves it, the key starts just above the pin instead: the pin's
// exact edge keeps the released code, while the app's caret range on the line
// still intersects the key, even when the pending code carries the pin's
// version number because its bump is not applied yet. The caret ranges the
// stack's packages hold on each other are kept by `schema8StackEdges`.
export function overrideSelector(name, vendoredVersion, keptVersion) {
  if (keptVersion && onVendoredLine(keptVersion, vendoredVersion)) {
    return `${name}@>${keptVersion}`;
  }
  return `${name}@>=${releaseLineFloor(vendoredVersion)}-0`;
}

const release = (key) => /^(@?[^@]+)@(\d+\.\d+\.\d+[^(]*)/.exec(key);

// The `@codaco` edges inside the bundled schema 8 interview's stack, as the
// lockfile that resolved it records them: for every release the stack
// reaches beneath `fresco-schema-8`, each `@codaco` dependency and the exact
// release it resolved to. The stack's own packages depend on each other by
// caret range (`@codaco/interview@10.0.0` on `@codaco/network-query@^1.2.6`),
// and a vendored package's override reaches such a range just as it reaches
// the app's, so these edges must be held where they are, by name.
export function schema8StackEdges(lockfile) {
  const { snapshots } = lockfileEdges(lockfile);
  const edges = new Map();
  const queue = [...snapshots.keys()].filter((key) =>
    key.startsWith('fresco-schema-8@'),
  );
  const seen = new Set();
  while (queue.length) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const parent = release(key);
    for (const [dep, version] of snapshots.get(key) ?? new Map()) {
      const child = release(snapshotKey(dep, version));
      if (!dep.startsWith('@codaco/') || !child) continue;
      queue.push(snapshotKey(dep, version));
      // The stack's direct pins are exact, and `overrideSelector` leaves them.
      if (!parent) continue;
      const edge = {
        parent: `${parent[1]}@${parent[2]}`,
        dep,
        version: child[2],
      };
      edges.set(`${edge.parent}>${dep}`, edge);
    }
  }
  return [...edges.values()];
}

// pnpm pack names scoped tarballs codaco-<name>-<version>.tgz.
export function tarballName(name, version) {
  return `${name.replace('@', '').replace('/', '-')}-${version}.tgz`;
}

// Grep-anchored patch: fail loudly if the Dockerfile drifts rather than
// producing an image that silently skipped the vendoring.
function patchOnce(content, anchor, replacement, description) {
  if (!content.includes(anchor)) {
    throw new Error(
      `Staged Dockerfile has no line matching the ${description} anchor:\n  ${anchor}\nThe vendoring patch set needs updating for the current Dockerfile.`,
    );
  }
  return content.replace(anchor, replacement);
}

// Whether the Dockerfile's deps stage already takes the whole of vendor/.
export const copiesVendor = (dockerfile) =>
  /^COPY vendor \.\/vendor$/m.test(dockerfile);

// The staged Dockerfile with the edits the vendored `tarballs` require. Pure,
// so the exact install lines can be asserted; `vendorPackages` writes it back.
export function patchDockerfileForVendor(dockerfile, tarballs) {
  // deps stage: pnpm resolves the file: overrides relative to /app, so the
  // tarballs must be in place before `pnpm i --frozen-lockfile`. A hotfix
  // branch cut from an older release has a Dockerfile without this line.
  if (!copiesVendor(dockerfile)) {
    dockerfile = patchOnce(
      dockerfile,
      'COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml prisma.config.ts env.js ./',
      'COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml prisma.config.ts env.js ./\nCOPY vendor ./vendor',
      'deps-stage dependency COPY',
    );
  }

  // runner stage: make the vendored tarballs available to the runtime-deps
  // install (the builder stage has them via `COPY . .`), and only those:
  // vendor/ also has the source members, which the image does not need.
  dockerfile = patchOnce(
    dockerfile,
    'COPY --from=builder /app/pnpm-lock.yaml /tmp/pnpm-lock.yaml',
    'COPY --from=builder /app/pnpm-lock.yaml /tmp/pnpm-lock.yaml\nCOPY --from=builder /app/vendor/*.tgz /tmp/vendor/',
    'runner-stage lockfile COPY',
  );
  dockerfile = patchOnce(
    dockerfile,
    'rm -rf /tmp/runtime ',
    'rm -rf /tmp/vendor /tmp/runtime ',
    'runner-stage cleanup',
  );

  // runner stage: a vendored package's lockfile pin reads `file:vendor/...`
  // (a path that does not exist under /tmp/runtime), so its install must point
  // at the tarball; a registry-resolved package keeps the original LV() pin.
  const pvVendored = tarballs['@codaco/protocol-validation'];
  const scVendored = tarballs['@codaco/shared-consts'];
  if (pvVendored || scVendored) {
    const pvArg = pvVendored
      ? `      "/tmp/vendor/${pvVendored}"`
      : '      "@codaco/protocol-validation@$(LV @codaco/protocol-validation)"';
    // shared-consts is protocol-validation's dependency. Vendored, its tarball
    // is installed explicitly and dedupes against the caret range. Not
    // vendored while protocol-validation is, it still has to be named, at
    // the version the pnpm lock resolved: this is a fresh `npm install` with
    // no lockfile, and the vendored tarball's caret range would otherwise let
    // npm take whatever newer version the registry holds — different shared
    // constants for the startup scripts than for the bundle that was built
    // and certified.
    const scArg = scVendored
      ? ` \\\n      "/tmp/vendor/${scVendored}"`
      : pvVendored
        ? ' \\\n      "@codaco/shared-consts@$(LV @codaco/shared-consts)"'
        : '';
    dockerfile = patchOnce(
      dockerfile,
      '      "@codaco/protocol-validation@$(LV @codaco/protocol-validation)"; \\',
      `${pvArg}${scArg}; \\`,
      'runner-stage protocol-validation install',
    );
  }
  // Fresco 4's runner stage also unpacked `@codaco/interview` for its startup
  // migration. Fresco 5 dropped that step, so the line is patched only where a
  // hotfix branch cut from a Fresco 4 tag still carries it: without it the
  // runner installs no interview at all, and there is nothing to vendor.
  const interviewPack =
    '    npm pack --silent --pack-destination /tmp "@codaco/interview@$(LV @codaco/interview)"; \\';
  if (tarballs['@codaco/interview'] && dockerfile.includes(interviewPack)) {
    dockerfile = patchOnce(
      dockerfile,
      interviewPack,
      `    cp /tmp/vendor/${tarballs['@codaco/interview']} /tmp/codaco-interview-vendored.tgz; \\`,
      'runner-stage interview pack',
    );
  }
  return dockerfile;
}

// Vendors `names` (a subset of `closure`) into the staged tree and returns
// the bundle manifest: { vendored: { name: tarball }, registry: [names] }.
// With no names the tree is left untouched — the pure pipeline tree already
// matches an image that installs everything from the registry. `note` is the
// comment written above the overrides, naming which caller put them there.
export function vendorPackages({ stageDir, names, closure, wsPackages, note }) {
  const registry = closure.filter((name) => !names.includes(name));
  const manifest = { vendored: {}, registry, kept: {} };
  if (names.length === 0) return manifest;
  const pins = keptVersions(stageDir);

  const vendorDir = join(stageDir, 'vendor');

  // 1. Pack. Each package's dist must already be built (callers run the turbo
  //    closure build first); pack applies publishConfig so each tarball is
  //    what `changeset publish` would upload.
  const tarballs = {};
  for (const name of names) {
    run('pnpm', ['--filter', name, 'pack', '--pack-destination', vendorDir], {
      cwd: repoRoot(),
    });
    const expected = tarballName(name, wsPackages[name].version);
    if (!existsSync(join(vendorDir, expected))) {
      throw new Error(
        `pnpm pack for ${name} did not produce vendor/${expected}`,
      );
    }
    tarballs[name] = expected;
    manifest.vendored[name] = expected;
  }

  // 2. Overrides: force every range for these packages (the app's, and the
  //    caret ranges inside the packed manifests) onto the tarballs.
  const workspaceYamlPath = join(stageDir, 'pnpm-workspace.yaml');
  const workspaceYaml = readFileSync(workspaceYamlPath, 'utf8');
  if (!/^overrides:$/m.test(workspaceYaml)) {
    throw new Error(
      `${workspaceYamlPath} has no overrides: block to extend; check frescoWorkspaceYaml in scripts/release/mirror-app.mjs.`,
    );
  }
  const stackEdges = schema8StackEdges(
    readFileSync(join(repoRoot(), 'pnpm-lock.yaml'), 'utf8'),
  );
  const keep = (name, version) => {
    if (manifest.kept[name] && manifest.kept[name] !== version) {
      throw new Error(
        `The bundled schema 8 interview resolves ${name} to both ${manifest.kept[name]} and ${version}; pin one release in apps/fresco/schema-8/package.json.`,
      );
    }
    manifest.kept[name] = version;
  };
  const overrideLines = names
    .flatMap((name) => {
      const { version } = wsPackages[name];
      if (pins[name] && onVendoredLine(pins[name], version)) {
        keep(name, pins[name]);
      }
      const held = stackEdges
        .filter(
          (edge) => edge.dep === name && onVendoredLine(edge.version, version),
        )
        .map((edge) => {
          keep(name, edge.version);
          return `  '${edge.parent}>${name}': '${edge.version}'`;
        });
      return [
        `  '${overrideSelector(name, version, pins[name])}': 'file:vendor/${tarballs[name]}'`,
        ...held,
      ];
    })
    .join('\n');
  writeFileSync(
    workspaceYamlPath,
    workspaceYaml.replace(
      /^overrides:$/m,
      `overrides:\n  # ${note}\n${overrideLines}`,
    ),
  );

  // 3. Dockerfile patches — only where a vendored package requires them; the
  //    registry-resolved remainder keeps the original Dockerfile lines.
  const dockerfilePath = join(stageDir, 'Dockerfile');
  writeFileSync(
    dockerfilePath,
    patchDockerfileForVendor(readFileSync(dockerfilePath, 'utf8'), tarballs),
  );

  return manifest;
}

export function writeBundleManifest(stageDir, manifest) {
  writeFileSync(
    join(stageDir, 'bundle-manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

// Links are relative to the importer that has them.
const located = (importer, version) =>
  version.startsWith('link:')
    ? `link:${posix.join(importer, version.slice('link:'.length))}`
    : version;

// Fails unless the app and each source member (by its importer path, such as
// `vendor/protocol-builder`) resolve every package that both name to the same
// copy: the same version in the same peer context. Two copies of React or of
// fresco-ui in one page do not share state or context, and nothing in an
// install or a build reports it.
export function assertMembersShareInstances(lockfile, members) {
  const { importers } = lockfileEdges(lockfile);
  const app = importers.get('.') ?? new Map();
  const problems = [];
  for (const member of members) {
    const edges = importers.get(member);
    if (!edges) {
      problems.push(`${member}: the lockfile has no importer for it`);
      continue;
    }
    for (const [dep, version] of edges) {
      if (!app.has(dep)) continue;
      const mine = located(member, version);
      const apps = located('.', app.get(dep));
      if (mine !== apps) {
        problems.push(`${member} → ${dep}: ${mine}; the app has ${apps}`);
      }
    }
  }
  if (problems.length) {
    throw new Error(
      `The app and its vendored members would not share these packages:\n${problems.map((p) => `  ${p}`).join('\n')}`,
    );
  }
}

// The lockfile is what the Dockerfile's `--frozen-lockfile` install obeys, so
// a vendored package that the lockfile still resolves from the registry — or
// resolves BOTH ways, through some range the override missed — would put
// registry code in the image while the manifest claims otherwise.
export function assertVendoredLockfile(stageDir, manifest) {
  const lockfile = readFileSync(join(stageDir, 'pnpm-lock.yaml'), 'utf8');
  const problems = [];
  for (const [name, tarball] of Object.entries(manifest.vendored)) {
    if (!lockfile.includes(`file:vendor/${tarball}`)) {
      problems.push(
        `${name}: no file:vendor/${tarball} resolution in lockfile`,
      );
    }
    const vendoredVersion = /-(\d+\.\d+\.\d+[^/]*)\.tgz$/.exec(tarball)?.[1];
    const registryVersions = [
      ...lockfile.matchAll(new RegExp(`${name}@(\\d+\\.\\d+\\.\\d+)`, 'g')),
    ].map((match) => match[1]);
    // An older release line, or the exact release it pins, is the bundled
    // schema 8 interview's, which the override leaves alone on purpose
    // (`overrideSelector`).
    const kept = manifest.kept?.[name];
    if (
      registryVersions.some(
        (version) =>
          version !== kept &&
          (!vendoredVersion || onVendoredLine(version, vendoredVersion)),
      )
    ) {
      problems.push(`${name}: vendored but also resolved from the registry`);
    }
  }
  // The version check above cannot see a registry copy at the exact version the
  // schema 8 interview keeps, so ask who uses one: the app, its members and the
  // vendored packages never may.
  const { importers, snapshots } = lockfileEdges(lockfile);
  const pending = [
    ...importers,
    ...[...snapshots].filter(([key]) => key.includes('@file:vendor/')),
  ];
  for (const [parent, edges] of pending) {
    for (const [dep, version] of edges) {
      if (manifest.vendored[dep] && !version.startsWith('file:')) {
        problems.push(`${parent} → ${dep}: registry copy ${version}`);
      }
    }
  }
  if (problems.length) {
    throw new Error(
      `vendoring guard failed:\n${problems.map((p) => `  ${p}`).join('\n')}`,
    );
  }
  const vendored = Object.keys(manifest.vendored).length;
  const unpublished = manifest.unpublished ?? [];
  return (
    `${vendored} vendored` +
    (unpublished.length
      ? ` (${unpublished.length} not on npm at their current version, so \`changeset publish\` ships them: ${unpublished.join(', ')})`
      : '') +
    `, ${manifest.registry.length} from registry (${manifest.registry.join(', ') || 'none'})`
  );
}

function main(argv) {
  const at = argv.indexOf('--assert-lockfile');
  const stageDir = at !== -1 && argv[at + 1] ? resolve(argv[at + 1]) : null;
  if (!stageDir) {
    console.error(
      'Usage: node scripts/release/vendor-workspace-packages.mjs --assert-lockfile <stage-dir>',
    );
    process.exit(1);
  }
  const manifest = JSON.parse(
    readFileSync(join(stageDir, 'bundle-manifest.json'), 'utf8'),
  );
  const members = workspaceMemberPaths(
    readFileSync(join(stageDir, 'pnpm-workspace.yaml'), 'utf8'),
  );
  assertMembersShareInstances(
    readFileSync(join(stageDir, 'pnpm-lock.yaml'), 'utf8'),
    members,
  );
  console.log(
    `bundling guard OK: ${assertVendoredLockfile(stageDir, manifest)}` +
      (members.length ? `; source members: ${members.join(', ')}` : ''),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2));
}
