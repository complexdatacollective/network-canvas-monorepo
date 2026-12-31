import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * The record of existing violations, tried on a small repository with a copy
 * of the plugin and the script, and the real oxlint binary.
 */
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const MEMO = 'useMemo(() => 1, []);\n';
const PANEL = 'packages/ui/src/Panel.tsx';
const OTHER = 'packages/ui/src/Other.tsx';
const RECORD = 'tooling/oxlint/baseline/packages/ui.json';
const ROOT_RECORD = 'tooling/oxlint/baseline/root.json';

let root;

const read = (path) => readFileSync(join(root, path), 'utf8');
const write = (path, content) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
// A git hook sets GIT_DIR, which would point these commands at this repository.
const environment = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);
const run = (command, args) => {
  const { status, stdout, stderr } = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    env: environment,
  });
  return { status, output: stdout + stderr };
};
const git = (...args) => {
  const result = run('git', args);
  expect(result, result.output).toMatchObject({ status: 0 });
};
const commit = () => {
  git('add', '-A');
  git('commit', '-qm', 'change');
};
const baseline = (...args) =>
  run(process.execPath, ['scripts/lint-baseline.mjs', ...args]);

const recordedCounts = () => JSON.parse(read(RECORD))['no-manual-memo'];
const recordTotal = (count) =>
  write(RECORD, JSON.stringify({ 'no-manual-memo': { [PANEL]: count } }));

const lint = (...files) => {
  const { status, output } = run('node_modules/.bin/oxlint', [
    '--report-unused-disable-directives-severity=error',
    '--format=json',
    ...files,
  ]);
  return {
    status,
    messages: JSON.parse(output).diagnostics.map((d) => d.message),
  };
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'lint-baseline-')));
  cpSync(
    join(REPO_ROOT, 'tooling/oxlint/plugins'),
    join(root, 'tooling/oxlint/plugins'),
    {
      recursive: true,
      filter: (path) => !path.endsWith('direction.mjs'),
    },
  );
  mkdirSync(join(root, 'scripts'));
  cpSync(
    join(REPO_ROOT, 'scripts/lint-baseline.mjs'),
    join(root, 'scripts/lint-baseline.mjs'),
  );
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(root, 'node_modules'));
  write('.gitignore', 'node_modules\n');
  write(
    '.oxlintrc.json',
    JSON.stringify({
      plugins: [],
      jsPlugins: ['./tooling/oxlint/plugins/codaco.mjs'],
      categories: { correctness: 'off' },
      rules: { 'codaco/no-manual-memo': 'error', 'no-debugger': 'error' },
      ignorePatterns: ['tooling/**', 'scripts/**', 'node_modules'],
    }),
  );
  write(
    'packages/plain/.oxlintrc.json',
    JSON.stringify({
      extends: ['../../.oxlintrc.json'],
      rules: { 'codaco/no-manual-memo': 'off' },
    }),
  );
  write('packages/plain/index.ts', MEMO);
  write(PANEL, MEMO + MEMO);
  write('packages/ui/src/Other.tsx', MEMO);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const addRule = () => {
  const result = baseline('--add-rule', 'no-manual-memo');
  expect(result, result.output).toMatchObject({ status: 0 });
};

describe('the record in a lint run', () => {
  it('reports every violation of a file that has none recorded', () => {
    const { status, messages } = lint(PANEL);
    expect(status).toBe(1);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain('2 in this file, 0 recorded');
  });

  it('passes recorded violations and reports them all once there is one more', () => {
    addRule();
    expect(lint(PANEL)).toEqual({ status: 0, messages: [] });

    write(PANEL, MEMO.repeat(3));
    const { status, messages } = lint(PANEL);
    expect(status).toBe(1);
    expect(messages).toHaveLength(3);
    expect(messages[2]).toContain('3 in this file, 2 recorded');
  });

  it.each([
    [
      'a next-line comment',
      `// oxlint-disable-next-line codaco/no-manual-memo -- why\n${MEMO}`,
    ],
    [
      'a line comment',
      `const b = useMemo(() => 1); // eslint-disable-line codaco/no-manual-memo -- why\n`,
    ],
    [
      'a block',
      `/* oxlint-disable codaco/no-manual-memo -- why */\n${MEMO}/* oxlint-enable codaco/no-manual-memo */\n`,
    ],
    [
      'a comment without rule names',
      `// oxlint-disable-next-line -- why\n${MEMO}`,
    ],
  ])(
    'counts %s as used, and does not count what it covers',
    (_label, source) => {
      write('packages/ui/src/Fresh.tsx', source);
      expect(lint('packages/ui/src/Fresh.tsx')).toEqual({
        status: 0,
        messages: [],
      });

      addRule();
      write(PANEL, MEMO + source + MEMO);
      expect(lint(PANEL)).toEqual({ status: 0, messages: [] });

      write(PANEL, MEMO + source + MEMO + MEMO);
      expect(lint(PANEL).messages).toHaveLength(3);
    },
  );

  it('still reports a comment that covers nothing', () => {
    addRule();
    write(
      PANEL,
      `${MEMO}// oxlint-disable-next-line codaco/no-manual-memo -- why\n\n${MEMO}`,
    );
    const { messages } = lint(PANEL);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('Unused');
  });
});

describe('--add-rule', () => {
  it('records violations only where the configuration turns the rule on', () => {
    addRule();
    expect(JSON.parse(read(RECORD))).toEqual({
      'no-manual-memo': { 'packages/ui/src/Other.tsx': 1, [PANEL]: 2 },
    });
    expect(read(RECORD)).toMatch(/Other[^]*Panel[^]*\n$/);
    expect(
      existsSync(join(root, 'tooling/oxlint/baseline/packages/plain.json')),
    ).toBe(false);
    expect(JSON.parse(read(ROOT_RECORD))).toEqual({ 'no-manual-memo': {} });
  });

  it('refuses a rule that has a record, even an empty one', () => {
    write(PANEL, '');
    write('packages/ui/src/Other.tsx', '');
    addRule();
    write(PANEL, MEMO);
    const result = baseline('--add-rule', 'codaco/no-manual-memo');
    expect(result.status).toBe(2);
    expect(result.output).toContain('already has a record');
  });

  it('refuses a name that is not a rule', () => {
    expect(baseline('--add-rule', 'no-such-rule').status).toBe(2);
  });

  it('fails, and records nothing, when oxlint cannot read a file', () => {
    write('packages/ui/src/Broken.tsx', 'const = ;');
    expect(baseline('--add-rule', 'no-manual-memo').status).toBe(1);
    expect(existsSync(join(root, ROOT_RECORD))).toBe(false);
  });
});

describe('--update', () => {
  beforeEach(addRule);

  it('lowers counts and removes files that are clean or gone', () => {
    write(PANEL, MEMO);
    rmSync(join(root, 'packages/ui/src/Other.tsx'));
    expect(baseline('--update').status).toBe(0);
    expect(recordedCounts()).toEqual({ [PANEL]: 1 });

    write(PANEL, '');
    expect(baseline('--update').status).toBe(0);
    expect(existsSync(join(root, RECORD))).toBe(false);
    expect(JSON.parse(read(ROOT_RECORD))).toEqual({ 'no-manual-memo': {} });
  });

  it('considers only the files that it is given', () => {
    write(PANEL, MEMO);
    write('packages/ui/src/Other.tsx', '');
    expect(baseline('--update', PANEL).status).toBe(0);
    expect(recordedCounts()).toEqual({
      [PANEL]: 1,
      'packages/ui/src/Other.tsx': 1,
    });
  });

  it('moves the count of a renamed file, given only its new name', () => {
    renameSync(join(root, PANEL), join(root, 'packages/ui/src/Renamed.tsx'));
    expect(baseline('--update', 'packages/ui/src/Renamed.tsx').status).toBe(0);
    expect(recordedCounts()).toEqual({
      'packages/ui/src/Other.tsx': 1,
      'packages/ui/src/Renamed.tsx': 2,
    });
  });

  it('moves a count between files, and says so', () => {
    write(OTHER, '');
    write(PANEL, MEMO.repeat(3));
    const result = baseline('--update');
    expect(result.status).toBe(0);
    expect(result.output).toContain(`raised for ${PANEL}, 2 → 3`);
    expect(recordedCounts()).toEqual({ [PANEL]: 3 });
  });

  it('never raises the total, and then leaves the record alone', () => {
    const before = read(RECORD);
    write('packages/ui/src/Other.tsx', '');
    write('packages/ui/src/New.tsx', MEMO + MEMO);
    const result = baseline('--update');
    expect(result.status).toBe(1);
    expect(result.output).toContain('packages/ui/src/New.tsx: 2, 0 recorded');
    expect(read(RECORD)).toBe(before);
  });

  it('does not lint everything when no given file can be linted', () => {
    write('packages/ui/README.md', '# UI\n');
    write(PANEL, '');
    expect(baseline('--update', 'packages/ui/README.md').status).toBe(0);
    expect(recordedCounts()[PANEL]).toBe(2);
  });
});

const lintStaged = () => {
  const result = run('node_modules/.bin/lint-staged', []);
  expect(result, result.output).toMatchObject({ status: 0 });
  git('commit', '-qm', 'change', '--no-verify');
};
const committed = (path) => run('git', ['show', `HEAD:${path}`]).output;
const committedCounts = () => JSON.parse(committed(RECORD))['no-manual-memo'];
const uncommitted = () => run('git', ['status', '--porcelain']).output;

describe('a commit through lint-staged', () => {
  beforeEach(() => {
    const { 'lint-staged': tasks } = JSON.parse(
      readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'),
    );
    write('package.json', JSON.stringify({ 'lint-staged': tasks }));
    addRule();
    commit();
  });

  it('lowers the count of a staged file in the same commit', () => {
    write(PANEL, MEMO);
    git('add', PANEL);
    lintStaged();
    expect(committedCounts()).toEqual({ [OTHER]: 1, [PANEL]: 1 });
    expect(uncommitted()).toBe('');
  });

  it('counts the staged part of a partially staged file', () => {
    write(PANEL, MEMO);
    git('add', PANEL);
    write(PANEL, `${MEMO}\nconst unstaged = 1;\n${MEMO}`);
    lintStaged();
    expect(committedCounts()[PANEL]).toBe(1);
    expect(read(PANEL)).toContain('unstaged');
    expect(uncommitted()).toBe(` M ${PANEL}\n`);
  });

  it('removes a deleted file, and leaves files that are not staged', () => {
    git('rm', '-q', PANEL);
    write('packages/ui/src/New.tsx', 'export {};\n');
    git('add', 'packages/ui/src/New.tsx');
    write(OTHER, '');
    lintStaged();
    expect(committedCounts()).toEqual({ [OTHER]: 1 });
    expect(uncommitted()).toBe(` M ${OTHER}\n`);
  });

  it('keeps a file that is deleted on disk and not in the commit', () => {
    rmSync(join(root, OTHER));
    write(PANEL, MEMO);
    git('add', PANEL);
    lintStaged();
    expect(committedCounts()).toEqual({ [OTHER]: 1, [PANEL]: 1 });
  });

  it('moves the count of a renamed file, also to another workspace', () => {
    git('mv', PANEL, 'packages/ui/src/Renamed.tsx');
    mkdirSync(join(root, 'packages/new/src'), { recursive: true });
    git('mv', OTHER, 'packages/new/src/Other.tsx');
    lintStaged();
    expect(committedCounts()).toEqual({ 'packages/ui/src/Renamed.tsx': 2 });
    expect(
      JSON.parse(committed('tooling/oxlint/baseline/packages/new.json')),
    ).toEqual({ 'no-manual-memo': { 'packages/new/src/Other.tsx': 1 } });
    expect(uncommitted()).toBe('');
  });

  it.each([
    ['another file that loses one', OTHER, ''],
    ['the same commit that deletes a file', OTHER, undefined],
  ])(
    'does not let a file gain a violation from %s',
    (_label, path, content) => {
      write(PANEL, MEMO.repeat(3));
      if (content === undefined) git('rm', '-q', path);
      else write(path, content);
      git('add', '-A');
      const { status, output } = run('node_modules/.bin/lint-staged', []);
      expect(status).toBe(1);
      expect(output).toContain('3 in this file, 2 recorded');
      expect(recordedCounts()[PANEL]).toBe(2);
    },
  );

  it('leaves a record that has uncommitted changes, and still commits', () => {
    recordTotal(5);
    const record = read(RECORD);
    write(OTHER, '');
    git('add', OTHER);
    lintStaged();
    expect(read(RECORD)).toBe(record);
    expect(committedCounts()).toEqual({ [OTHER]: 1, [PANEL]: 2 });
  });

  it('refuses a new violation and leaves the record as it was', () => {
    write(PANEL, MEMO.repeat(3));
    mkdirSync(join(root, 'packages/new/src'), { recursive: true });
    git('mv', OTHER, 'packages/new/src/Other.tsx');
    git('add', PANEL);
    const { status, output } = run('node_modules/.bin/lint-staged', []);
    expect(status).toBe(1);
    expect(output).toContain('3 in this file, 2 recorded');
    expect(recordedCounts()).toEqual({ [OTHER]: 1, [PANEL]: 2 });
    expect(uncommitted()).not.toContain('baseline');
  });
});

describe('--check', () => {
  it('fails when a rule has more recorded than at the base', () => {
    addRule();
    commit();
    git('switch', '-qc', 'feature');
    expect(baseline('--check', '--base', 'main').status).toBe(0);
    recordTotal(3);
    expect(baseline('--check', '--base', 'main').status).toBe(0);
    recordTotal(4);
    const result = baseline('--check', '--base', 'main');
    expect(result.status).toBe(1);
    expect(result.output).toContain('4 recorded violations, 3 at the base');
  });

  it('allows a rule that the base does not record', () => {
    commit();
    addRule();
    expect(baseline('--check', '--base', 'main').status).toBe(0);
  });

  it('compares with the point where the branch began', () => {
    addRule();
    commit();
    git('switch', '-qc', 'feature');
    git('switch', '-q', 'main');
    recordTotal(1);
    commit();
    git('switch', '-q', 'feature');
    expect(baseline('--check', '--base', 'main').status).toBe(0);
  });

  it('needs a base', () => {
    expect(baseline('--check').status).toBe(2);
  });
});
