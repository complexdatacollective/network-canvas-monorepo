#!/usr/bin/env node
/**
 * Keeps the record of existing violations of the `codaco/` lint rules, which
 * `tooling/oxlint/plugins/codaco/baseline.mjs` lets pass. Counts only go down.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import codaco from '../tooling/oxlint/plugins/codaco.mjs';
import {
  BASELINE_DIRECTORY,
  BASELINE_VARIABLE,
  recordFileFor,
} from '../tooling/oxlint/plugins/codaco/baseline.mjs';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const RECORD_ROOT = join(REPO_ROOT, BASELINE_DIRECTORY);
const LINTABLE = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const MAX_OUTPUT_BYTES = 1024 ** 3;

const USAGE = `Usage: node scripts/lint-baseline.mjs <command>

  --update [files…]     lower the recorded counts to what the files contain now
  --staged files…       the same for a commit; lint-staged runs it
  --add-rule <rule…>    record every violation of a rule that has no record yet
  --check --base <ref>  fail if a rule has more recorded violations than at <ref>`;

class UsageError extends Error {}

const toRepoPath = (path) => relative(REPO_ROOT, path).split(sep).join('/');
const exists = (path) => existsSync(join(REPO_ROOT, path));
const sum = (counts) => [...counts].reduce((total, count) => total + count, 0);
const sortedObject = (entries) =>
  Object.fromEntries(
    [...entries].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );

const git = (...args) =>
  execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: MAX_OUTPUT_BYTES,
  }).trim();

/** `rule → path → count`, merged from the contents of the record files. */
const mergeRecords = (contents) => {
  const record = new Map();
  for (const content of contents) {
    for (const [rule, counts] of Object.entries(JSON.parse(content))) {
      if (!record.has(rule)) record.set(rule, new Map());
      for (const [path, count] of Object.entries(counts)) {
        record.get(rule).set(path, count);
      }
    }
  }
  return record;
};

const recordFiles = () =>
  existsSync(RECORD_ROOT)
    ? readdirSync(RECORD_ROOT, { recursive: true })
        .filter((name) => name.endsWith('.json'))
        .map((name) => join(RECORD_ROOT, name))
    : [];

const readRecord = () =>
  mergeRecords(recordFiles().map((file) => readFileSync(file, 'utf8')));

const writeRecord = (record) => {
  // root.json names every rule, so that one with no violations left still
  // counts as recorded and cannot be added again with a higher count.
  const files = new Map([
    ['root.json', new Map([...record.keys()].map((rule) => [rule, new Map()]))],
  ]);
  for (const [rule, counts] of record) {
    for (const [path, count] of counts) {
      const name = recordFileFor(path);
      if (!files.has(name)) files.set(name, new Map());
      const rules = files.get(name);
      if (!rules.has(rule)) rules.set(rule, new Map());
      rules.get(rule).set(path, count);
    }
  }

  for (const file of recordFiles()) {
    if (!files.has(relative(RECORD_ROOT, file).split(sep).join('/'))) {
      rmSync(file);
    }
  }
  for (const [name, rules] of files) {
    const file = join(RECORD_ROOT, name);
    const content = `${JSON.stringify(
      sortedObject(
        [...rules].map(([rule, counts]) => [rule, sortedObject(counts)]),
      ),
      null,
      2,
    )}\n`;
    if (existsSync(file) && readFileSync(file, 'utf8') === content) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
};

/**
 * Counts violations as `rule → path → count` with the repository's own
 * configuration, so that a rule counts only where that turns it on.
 */
const countViolations = (files) => {
  const counts = new Map();
  if (files?.length === 0) return counts;
  const { error, stdout, stderr } = spawnSync(
    join(REPO_ROOT, 'node_modules/.bin/oxlint'),
    [
      // Turns off the built-in rules and leaves the plugins' rules on.
      '--allow=all',
      '--report-unused-disable-directives-severity=off',
      '--no-error-on-unmatched-pattern',
      '--format=json',
      ...(files ?? []),
    ],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { ...process.env, [BASELINE_VARIABLE]: 'ignore' },
      maxBuffer: MAX_OUTPUT_BYTES,
    },
  );
  if (error) throw error;

  let diagnostics;
  try {
    ({ diagnostics } = JSON.parse(stdout));
  } catch (cause) {
    throw new Error(`oxlint did not run:\n${stdout}${stderr}`, { cause });
  }
  for (const { code, filename, message } of diagnostics) {
    // Only a file that oxlint could not check gives a report with no rule.
    if (!code)
      throw new Error(`oxlint could not check ${filename}: ${message}`);
    const rule = /^codaco\((.+)\)$/u.exec(code)?.[1];
    if (rule === undefined) continue;
    const path = toRepoPath(resolve(REPO_ROOT, filename));
    if (!counts.has(rule)) counts.set(rule, new Map());
    const byPath = counts.get(rule);
    byPath.set(path, (byPath.get(path) ?? 0) + 1);
  }
  return counts;
};

/**
 * Lowers the counts. Code can move between files, so one count may rise as long
 * as the total does not. For a commit, `staged` allows that only for a rename.
 */
const update = (files, staged) => {
  const isPresent = staged?.isPresent ?? exists;
  const paths = files.map((file) => toRepoPath(resolve(file)));
  for (const path of paths) {
    const file = join(REPO_ROOT, path);
    if (
      path.startsWith('../') ||
      (existsSync(file) && !statSync(file).isFile())
    ) {
      throw new UsageError(`${path} is not a file in this repository.`);
    }
  }
  const all = paths.length === 0;
  const named = new Set(paths);

  const record = readRecord();
  const found = countViolations(
    all
      ? undefined
      : paths.filter((path) => LINTABLE.test(path) && isPresent(path)),
  );

  let failed = false;
  for (const [rule, counts] of record) {
    const recorded = (path) => counts.get(path) ?? 0;
    const next = new Map();
    for (const [path, count] of found.get(rule) ?? []) {
      const allowed = staged
        ? Math.min(count, recorded(path) + recorded(staged.movedFrom.get(path)))
        : count;
      if (allowed > 0) next.set(path, allowed);
    }
    for (const [path, count] of counts) {
      if (!all && !named.has(path) && isPresent(path)) next.set(path, count);
    }

    const before = sum(counts.values());
    const after = sum(next.values());
    const raised = [...next].filter(([path, count]) => count > recorded(path));
    if (after > before) {
      // Lowering the rest here would use up the counts that a moved file needs.
      failed = true;
      console.error(
        `${rule}: not updated, ${after - before} more than recorded.`,
      );
      for (const [path, count] of raised) {
        console.error(`  ${path}: ${count}, ${recorded(path)} recorded`);
      }
      continue;
    }
    if (after < before) console.log(`${rule}: ${before} → ${after}`);
    for (const [path, count] of raised) {
      console.log(
        `${rule}: raised for ${path}, ${recorded(path)} → ${count}. Do this only for code that you moved there.`,
      );
    }
    record.set(rule, next);
  }
  writeRecord(record);
  return failed ? 1 : 0;
};

/** `new path → old path` for the files that the commit renames. */
const stagedRenames = () => {
  const fields = git(
    'diff',
    '--cached',
    '-M',
    '--diff-filter=R',
    '--name-status',
    '-z',
  ).split('\0');
  const renames = new Map();
  for (let i = 0; i + 2 < fields.length; i += 3) {
    renames.set(fields[i + 2], fields[i + 1]);
  }
  return renames;
};

/**
 * lint-staged adds the record files that this changes to the commit. It never
 * fails, because oxlint runs next and is what refuses a commit.
 */
const updateStaged = (files) => {
  try {
    // Somebody is changing the record by hand, and lint-staged would add all of it.
    if (git('status', '--porcelain', '--', BASELINE_DIRECTORY) !== '') {
      console.log('The record has uncommitted changes, so it was left alone.');
      return 0;
    }
    const tracked = new Set(git('ls-files', '-z').split('\0'));
    update(files, {
      isPresent: (path) => tracked.has(path),
      movedFrom: stagedRenames(),
    });
    // lint-staged adds only files that git knows, so name the new ones.
    const created = git('ls-files', '--others', '--', BASELINE_DIRECTORY);
    if (created !== '') {
      git('add', '--intent-to-add', '--', ...created.split('\n'));
    }
  } catch (error) {
    console.error(`The record was not updated: ${error.message}`);
  }
  return 0;
};

const addRules = (rules) => {
  if (rules.length === 0) throw new UsageError('--add-rule needs a rule name.');
  const names = rules.map((rule) => rule.replace(/^codaco\//u, ''));
  const record = readRecord();
  for (const name of names) {
    if (!Object.hasOwn(codaco.rules, name)) {
      throw new UsageError(`codaco/${name} is not a rule.`);
    }
    if (record.has(name)) {
      throw new UsageError(
        `codaco/${name} already has a record, which can only be lowered (--update).`,
      );
    }
  }
  const found = countViolations();
  for (const name of names) {
    const counts = found.get(name) ?? new Map();
    record.set(name, counts);
    console.log(
      `${name}: ${sum(counts.values())} recorded in ${counts.size} files`,
    );
  }
  writeRecord(record);
  return 0;
};

const check = (ref) => {
  if (!ref) throw new UsageError('--check needs --base <ref>.');
  // Violations that the base branch has fixed since then are not ours.
  const base = git('merge-base', ref, 'HEAD');
  const baseFiles = git(
    'ls-tree',
    '-r',
    '--name-only',
    base,
    '--',
    BASELINE_DIRECTORY,
  )
    .split('\n')
    .filter((path) => path.endsWith('.json'));
  const before = mergeRecords(
    baseFiles.map((path) => git('show', `${base}:${path}`)),
  );
  const now = readRecord();

  let failed = false;
  for (const [rule, counts] of before) {
    const allowed = sum(counts.values());
    const total = sum((now.get(rule) ?? new Map()).values());
    if (total <= allowed) continue;
    failed = true;
    console.error(
      `codaco/${rule}: ${total} recorded violations, ${allowed} at the base. Fix the new ones instead of recording them.`,
    );
  }
  return failed ? 1 : 0;
};

const run = ([command, ...rest]) => {
  if (command === '--update') return update(rest);
  if (command === '--staged') return updateStaged(rest);
  if (command === '--add-rule') return addRules(rest);
  if (command === '--check') {
    return check(rest[0] === '--base' ? rest[1] : undefined);
  }
  throw new UsageError('Give one command.');
};

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  console.error(`${error.message}\n\n${USAGE}`);
  process.exitCode = 2;
}
