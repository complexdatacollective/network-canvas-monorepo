import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { test } from 'vitest';

const FIXTURE_AREA = path.join('scripts', 'release-test');

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const script =
  process.env.HARNESS_UNDER_TEST ??
  path.join(repoRoot, 'scripts', 'release-test', 'release-line-harness.mjs');
// HARNESS_UNDER_TEST overrides the module for mutation-testing its guards.
const { extractObjectLiteral, parseReleaseRef, readCoverage } = await import(
  pathToFileURL(script).href
);

test('object literals are cut out whole, past braces in strings and comments', () => {
  const source = [
    "const before = { a: '}' };",
    'const expectedChecks = {',
    "  'a-journey': 3, // a } in a comment",
    '  /* { */ "b": 4,',
    "  c: ['}', `{`],",
    '};',
    'const after = 1;',
  ].join('\n');
  const literal = extractObjectLiteral(source, 'expectedChecks');
  assert.ok(literal.startsWith('{') && literal.endsWith('}'));
  assert.deepEqual(readCoverage('interviewer', source).expectedChecks, {
    'a-journey': 3,
    'b': 4,
    'c': ['}', '{'],
  });
  assert.throws(
    () => extractObjectLiteral(source, 'expectedScriptChecks'),
    /no "const expectedScriptChecks = \{" declaration/,
  );
  assert.throws(
    () =>
      extractObjectLiteral('const expectedChecks = { a: 1,', 'expectedChecks'),
    /unterminated/,
  );
  // Only data is read: a table that refers to anything else is refused.
  assert.throws(() =>
    readCoverage(
      'interviewer',
      'const expectedChecks = { a: process.exit(1) };',
    ),
  );
});

const readMainCoverage = (app) =>
  readCoverage(
    app,
    fs.readFileSync(
      path.join(repoRoot, `.claude/workflows/${app}-release-test.js`),
      'utf8',
    ),
  );

test("main's own workflows yield the tables their synthesis uses", () => {
  const interviewer = readMainCoverage('interviewer');
  assert.equal(interviewer.expectedChecks['conduct-offline'], 6);
  assert.ok(Object.keys(interviewer.expectedChecks).length >= 10);
  const fresco = readMainCoverage('fresco');
  assert.equal(typeof fresco.expectedChecks.seed, 'number');
  assert.ok(fresco.expectedScriptChecks.interview.includes('interview-opens'));
});

test('a release ref must be one of the app’s release tags', () => {
  assert.deepEqual(
    parseReleaseRef('interviewer', '@codaco/interviewer@8.5.2'),
    {
      line: 8,
    },
  );
  assert.deepEqual(parseReleaseRef('fresco', 'fresco@4.3.3'), { line: 4 });
  for (const [app, ref] of [
    ['interviewer', 'fresco@4.3.3'],
    ['fresco', '@codaco/interviewer@8.5.2'],
    ['fresco', 'fresco@4.3'],
    ['fresco', 'v4.3.3'],
    ['fresco', 'fresco@4.3.3; rm -rf /'],
  ])
    assert.throws(() => parseReleaseRef(app, ref), /release tags/, ref);
  assert.throws(() => parseReleaseRef('architect', 'x'), /unknown app/);
});

const gitIn = (cwd, ...args) =>
  execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' });

const write = (root, file, content) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};

function fixtureRepo() {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'release-line-harness-')),
  );
  gitIn(root, 'init', '-q', '-b', 'main');
  gitIn(root, 'config', 'user.email', 'test@example.com');
  gitIn(root, 'config', 'user.name', 'test');
  write(root, '.gitignore', 'node_modules\n');
  write(
    root,
    '.claude/workflows/interviewer-release-test.js',
    "const expectedChecks = {\n  'conduct-offline': 6,\n  'security-vault': 10,\n};\n",
  );
  write(
    root,
    '.claude/workflows/fresco-release-test.js',
    "const expectedScriptChecks = {\n  interview: ['interview-opens'],\n};\n\nconst expectedChecks = {\n  seed: 9,\n};\n",
  );
  write(
    root,
    path.join(FIXTURE_AREA, 'walker.mjs'),
    'export const line = 8;\n',
  );
  write(root, 'packages/protocols/e2e/smoke/protocol.json', '{}\n');
  write(root, 'apps/interviewer/package.json', '{}\n');
  write(root, 'apps/fresco/release-test/scripts/lane.mjs', 'export {};\n');
  write(root, 'apps/fresco/release-test/up.sh', 'echo up\n');
  write(root, 'unrelated.txt', 'x\n');
  gitIn(root, 'add', '-A');
  gitIn(root, 'commit', '-q', '-m', 'release');
  gitIn(root, 'tag', '@codaco/interviewer@8.5.2');
  gitIn(root, 'tag', 'fresco@4.3.3');
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.mkdirSync(path.join(root, 'apps/interviewer/node_modules'));
  return root;
}

const runScript = (cwd, ...args) => {
  const result = spawnSync('node', [script, ...args], {
    cwd,
    encoding: 'utf8',
  });
  const lines = result.stdout.trim().split('\n');
  return { status: result.status, json: JSON.parse(lines.at(-1)) };
};

test('an Interviewer harness is staged from the tag, with the checkout’s modules', () => {
  const root = fixtureRepo();
  const commit = gitIn(root, 'rev-parse', 'HEAD').trim();
  // Main has moved on since the tag; the stage must not see it.
  write(
    root,
    path.join(FIXTURE_AREA, 'walker.mjs'),
    'export const line = 9;\n',
  );
  write(root, path.join(FIXTURE_AREA, 'newer-walker.mjs'), 'export {};\n');
  gitIn(root, 'add', '-A');
  gitIn(root, 'commit', '-q', '-m', 'main moves on');
  const stage = path.join(root, '..', `${path.basename(root)}-stage`);
  const { status, json } = runScript(
    root,
    '--app',
    'interviewer',
    '--ref',
    '@codaco/interviewer@8.5.2',
    '--stage',
    stage,
  );
  assert.equal(status, 0, JSON.stringify(json));
  assert.equal(json.ok, true);
  assert.equal(json.refCommit, commit);
  assert.equal(json.line, 8);
  assert.equal(json.harnessRoot, stage);
  assert.deepEqual(json.harnessChanges, []);
  assert.deepEqual(json.coverage, {
    expectedChecks: { 'conduct-offline': 6, 'security-vault': 10 },
  });
  assert.equal(
    fs.readFileSync(
      path.join(stage, path.join(FIXTURE_AREA, 'walker.mjs')),
      'utf8',
    ),
    'export const line = 8;\n',
  );
  assert.ok(
    !fs.existsSync(
      path.join(stage, path.join(FIXTURE_AREA, 'newer-walker.mjs')),
    ),
  );
  assert.ok(fs.existsSync(path.join(stage, 'packages/protocols/e2e/smoke')));
  assert.ok(!fs.existsSync(path.join(stage, 'unrelated.txt')));
  for (const modules of ['node_modules', 'apps/interviewer/node_modules'])
    assert.equal(
      fs.readlinkSync(path.join(stage, modules)),
      path.join(root, modules),
    );
  // A second stage into the same place is refused, never merged.
  const again = runScript(
    root,
    '--app',
    'interviewer',
    '--ref',
    '@codaco/interviewer@8.5.2',
    '--stage',
    stage,
  );
  assert.equal(again.status, 1);
  assert.match(again.json.error, /stage into a new path/);
});

test('a Fresco checkout reports every way its harness differs from the tag', () => {
  const root = fixtureRepo();
  const check = () =>
    runScript(root, '--app', 'fresco', '--ref', 'fresco@4.3.3');
  const clean = check();
  assert.equal(clean.status, 0, JSON.stringify(clean.json));
  assert.deepEqual(clean.json.harnessChanges, []);
  assert.equal(clean.json.harnessRoot, root);
  assert.deepEqual(clean.json.coverage, {
    expectedChecks: { seed: 9 },
    expectedScriptChecks: { interview: ['interview-opens'] },
  });
  // Main's tooling outside the harness is expected on the branch.
  write(root, 'apps/fresco/release-test/up.sh', 'echo main\n');
  gitIn(root, 'commit', '-qam', 'tooling from main');
  assert.deepEqual(check().json.harnessChanges, []);
  // A committed change, an uncommitted one, and a new file all count.
  write(
    root,
    'apps/fresco/release-test/scripts/lane.mjs',
    'export const x = 1;\n',
  );
  gitIn(root, 'commit', '-qam', 'lane from main');
  write(root, 'packages/protocols/e2e/smoke/protocol.json', '{"v":9}\n');
  write(root, 'apps/fresco/release-test/scripts/schema9-lane.mjs', '\n');
  assert.deepEqual(check().json.harnessChanges, [
    'apps/fresco/release-test/scripts/lane.mjs',
    'apps/fresco/release-test/scripts/schema9-lane.mjs',
    'packages/protocols/e2e/smoke/protocol.json',
  ]);
});

test('only a tag of that name is a release ref', () => {
  const root = fixtureRepo();
  gitIn(root, 'tag', '-d', 'fresco@4.3.3');
  gitIn(root, 'branch', 'fresco@4.3.3');
  const { status, json } = runScript(
    root,
    '--app',
    'fresco',
    '--ref',
    'fresco@4.3.3',
  );
  assert.equal(status, 1);
  assert.equal(json.ok, false);
  assert.match(json.error, /git fetch origin --tags/);
  const noStage = runScript(
    root,
    '--app',
    'interviewer',
    '--ref',
    '@codaco/interviewer@8.5.2',
  );
  assert.equal(noStage.status, 1);
  assert.match(noStage.json.error, /--stage <dir> is required/);
});
