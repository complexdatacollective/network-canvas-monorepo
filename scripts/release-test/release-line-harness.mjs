#!/usr/bin/env node
// Resolves the behavioral release-test harness of an older release line for
// a hotfix certification run, and reports the coverage that line's own release
// test declared.
//
// A hotfix is cut from a release tag while main may already have moved to a
// newer schema and newer journeys. Main's workflows keep the build, staging,
// pinning and verdict code, but the walkers, lane scripts and fixtures that
// exercise the candidate must be the ones its release line was certified with.
//
//   --app interviewer --ref '@codaco/interviewer@8.5.2' --stage <dir>
//     Extracts that tag's walkers, fixtures and app tree into <dir> (which
//     must not exist yet) and links the checkout's node_modules into it, so the
//     walkers run unchanged from <dir>.
//   --app fresco --ref 'fresco@4.3.3'
//     Checks that this checkout's lane scripts and fixtures are exactly the
//     tag's, and names every file that differs.
//
// Prints one line of JSON: { ok, app, ref, refCommit, line, harnessRoot,
// harnessPaths, harnessChanges, coverage } or { ok: false, error }. The
// coverage is read from the tag's own copy of the app's release-test workflow.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const APPS = {
  interviewer: {
    tag: /^@codaco\/interviewer@(\d+)\.(\d+)\.(\d+)$/,
    workflow: '.claude/workflows/interviewer-release-test.js',
    tables: ['expectedChecks'],
    harnessPaths: [
      'scripts/release-test',
      'packages/protocols/e2e',
      'apps/interviewer',
    ],
    linkedModules: ['node_modules', 'apps/interviewer/node_modules'],
  },
  fresco: {
    tag: /^fresco@(\d+)\.(\d+)\.(\d+)$/,
    workflow: '.claude/workflows/fresco-release-test.js',
    tables: ['expectedChecks', 'expectedScriptChecks'],
    harnessPaths: [
      'apps/fresco/release-test/scripts',
      'packages/protocols/e2e',
    ],
    linkedModules: [],
  },
};

export function parseReleaseRef(app, ref) {
  const spec = APPS[app];
  if (!spec) throw new Error(`unknown app "${app}"`);
  const match = spec.tag.exec(String(ref));
  if (!match)
    throw new Error(
      `--ref must be one of ${app}'s release tags, like ${app === 'fresco' ? 'fresco@4.3.3' : '@codaco/interviewer@8.5.2'} (got ${JSON.stringify(ref)})`,
    );
  return { line: Number(match[1]) };
}

// Returns the source text of the object literal assigned by
// `const <name> = { ... };`, skipping braces inside strings and comments.
export function extractObjectLiteral(source, name) {
  const declaration = new RegExp(`^const ${name} = \\{`, 'm').exec(source);
  if (!declaration) throw new Error(`no "const ${name} = {" declaration`);
  const start = declaration.index + declaration[0].length - 1;
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unterminated "const ${name}" object literal`);
}

// The tables are plain data: anything that is not a JSON value (a function, a
// reference to another binding) fails here rather than being reported.
export function readCoverage(app, workflowSource) {
  const coverage = {};
  for (const table of APPS[app].tables) {
    const literal = extractObjectLiteral(workflowSource, table);
    const value = vm.runInNewContext(`(${literal})`, Object.create(null), {
      timeout: 1000,
    });
    coverage[table] = JSON.parse(JSON.stringify(value));
  }
  return coverage;
}

const git = (cwd, gitArgs, options = {}) =>
  execFileSync('git', gitArgs, {
    cwd,
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });

const lines = (buffer) => buffer.toString('utf8').split('\n').filter(Boolean);

function resolveHarness({ app, ref, stage, cwd = process.cwd() }) {
  const spec = APPS[app];
  const { line } = parseReleaseRef(app, ref);
  const repoRoot = git(cwd, ['rev-parse', '--show-toplevel']).toString().trim();
  let refCommit;
  try {
    refCommit = git(repoRoot, [
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/tags/${ref}^{commit}`,
    ])
      .toString()
      .trim();
  } catch {
    throw new Error(
      `tag ${ref} is not in this clone — run git fetch origin --tags and retry`,
    );
  }
  const coverage = readCoverage(
    app,
    git(repoRoot, ['show', `${refCommit}:${spec.workflow}`]).toString('utf8'),
  );

  if (app === 'interviewer') {
    if (!stage) throw new Error('--stage <dir> is required for interviewer');
    const harnessRoot = path.resolve(stage);
    if (fs.existsSync(harnessRoot))
      throw new Error(`${harnessRoot} already exists — stage into a new path`);
    fs.mkdirSync(harnessRoot, { recursive: true });
    const archive = git(repoRoot, [
      'archive',
      '--format=tar',
      refCommit,
      '--',
      ...spec.harnessPaths,
    ]);
    execFileSync('tar', ['-x', '-C', harnessRoot], { input: archive });
    for (const modules of spec.linkedModules) {
      const target = path.join(repoRoot, modules);
      if (!fs.existsSync(target))
        throw new Error(`${target} is missing — run pnpm install first`);
      fs.symlinkSync(target, path.join(harnessRoot, modules), 'dir');
    }
    return {
      ok: true,
      app,
      ref,
      refCommit,
      line,
      harnessRoot,
      harnessPaths: spec.harnessPaths,
      harnessChanges: [],
      coverage,
    };
  }

  if (stage) throw new Error(`--stage is not used for ${app}`);
  const changed = new Set([
    ...lines(
      git(repoRoot, [
        'diff',
        '--name-only',
        refCommit,
        '--',
        ...spec.harnessPaths,
      ]),
    ),
    ...lines(
      git(repoRoot, [
        'ls-files',
        '--others',
        '--exclude-standard',
        '--',
        ...spec.harnessPaths,
      ]),
    ),
  ]);
  return {
    ok: true,
    app,
    ref,
    refCommit,
    line,
    harnessRoot: fs.realpathSync(repoRoot),
    harnessPaths: spec.harnessPaths,
    harnessChanges: [...changed].toSorted((a, b) => a.localeCompare(b)),
    coverage,
  };
}

function argument(argv, name) {
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? undefined : argv[index + 1];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  try {
    const result = resolveHarness({
      app: argument(argv, 'app'),
      ref: argument(argv, 'ref'),
      stage: argument(argv, 'stage'),
    });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stdout.write(
      `${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) })}\n`,
    );
    process.exitCode = 1;
  }
}
