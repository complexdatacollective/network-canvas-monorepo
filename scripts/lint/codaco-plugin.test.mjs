import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * The rules in tooling/oxlint/plugins/codaco.mjs, run through the real oxlint
 * binary. Every fixture is linted in one run, each with only its own rule on.
 */
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PLUGIN = join(REPO_ROOT, 'tooling/oxlint/plugins/codaco.mjs');
const OXLINT = join(REPO_ROOT, 'node_modules/.bin/oxlint');

const EFFECT_IMPORTS = `
  import * as Effect from 'effect/Effect';
  import * as Schedule from 'effect/Schedule';
  import * as TestClock from 'effect/testing/TestClock';
  declare const read: Effect.Effect<string, Error>;
  declare const connect: Effect.Effect<void, Error>;
  declare const it: any;
  class ReadFailed { constructor(readonly input?: unknown) {} }
`;
const effect = (source) => `${EFFECT_IMPORTS}${source}`;

const REAL_CLOCK = /waits on the real clock/;
const TEST_CLOCK = /only when the test calls `TestClock.adjust`/;

// [description, source, expected number of reports (0 when absent), options]
const CASES = {
  'require-suppression-reason': {
    file: 'fixture.tsx',
    cases: [
      [
        'a directive with a reason after it',
        `// oxlint-disable-next-line no-control-regex -- ANSI sequences start with ESC.
         const ansi = /x/;
         /* eslint-disable no-console -- this script reports to the terminal */`,
      ],
      [
        'a directive explained by the comment above',
        `// Positions are stable for a given string.
         // oxlint-disable-next-line react/no-array-index-key
         const items = 1;`,
      ],
      [
        'directives stacked under one explanation',
        `// The fixture is invalid on purpose.
         // @ts-expect-error
         // oxlint-disable-next-line no-unused-vars
         const value: number = 'text';`,
      ],
      [
        'a TypeScript directive followed by its reason',
        `// @ts-expect-error the fixture passes a string on purpose
         const count: number = 'text';`,
      ],
      [
        'a directive explained by the comment above it in JSX',
        `const brand = <p>
           {/* The name of the product is the same in every language. */}
           {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx */}
           Architect
         </p>;`,
      ],
      ['an enable directive', `/* oxlint-enable no-console */`],
      [
        'an Effect directive explained by the lines above',
        `// The wall clock is what this measures,
         // so the Clock service does not apply.
         // @effect-diagnostics-next-line globalDate:off
         const now = Date.now();`,
      ],
      [
        'a lint directive without a reason',
        `// oxlint-disable-next-line no-control-regex
         const ansi = /x/;`,
        1,
        { message: /end the directive with `-- reason`/ },
      ],
      [
        'a directive that switches every rule off without a reason',
        `/* oxlint-disable */
         const ansi = /x/;`,
        1,
      ],
      [
        'a TypeScript directive without a reason',
        `// @ts-expect-error
         const count: number = 'text';`,
        1,
        { message: /write the reason after the directive/ },
      ],
      [
        'an Effect directive without a comment above it',
        `// @effect-diagnostics-next-line globalDate:off
         const now = Date.now();`,
        1,
        { message: /on the line above this directive/ },
      ],
      [
        'a comment separated from the directive by a blank line',
        `// Positions are stable for a given string.

         // oxlint-disable-next-line react/no-array-index-key
         const items = 1;`,
        1,
      ],
    ],
  },
  'no-real-time-wait-in-tests': {
    file: 'fixture.test.ts',
    cases: [
      [
        'sleeps in a test that moves the TestClock',
        effect(`it.effect('fires', () => Effect.gen(function* () {
          const fiber = yield* Effect.sleep('1 minute').pipe(Effect.forkChild);
          yield* TestClock.adjust('1 minute');
        }));
        it.live('spawns', () => Effect.void.pipe(Effect.timeout('5 seconds')));`),
      ],
      [
        'shared helpers in a file that moves the TestClock',
        effect(`const slow = (delay: number) => Effect.gen(function* () {
          if (delay > 0) yield* Effect.sleep(delay);
        });
        it.effect('advances', () => slow(5).pipe(Effect.andThen(TestClock.adjust(5))));`),
      ],
      [
        'a timer callback outside a promise',
        `it('schedules', () => { clearTimeout(setTimeout(() => {}, 1000)); });`,
      ],
      [
        'files that are not tests',
        `const pause = () => new Promise((resolve) => setTimeout(resolve, 10));`,
        0,
        { file: 'fixture.ts' },
      ],
      [
        'a wait on the fake clock, set by a hook or in the test',
        `describe('a', () => {
           it('one', async () => { await Promise.all([new Promise((r) => setTimeout(r, 10)), vi.advanceTimersByTimeAsync(10)]); });
           beforeEach(() => { vi.useFakeTimers(); });
           afterEach(() => { vi.useRealTimers(); });
           describe('b', () => { it('two', () => { const save = () => new Promise((r) => setTimeout(r, 10)); }); });
         });
         it('three', () => { vi.useFakeTimers({ toFake: ['setTimeout'] }); const save = () => new Promise((r) => setTimeout(r, 10)); });`,
      ],
      [
        'a wait after the fake clock is off, in the test or in its clean-up',
        `beforeEach(() => { vi.useFakeTimers(); });
         afterEach(async () => { vi.useRealTimers(); await new Promise((r) => setTimeout(r, 10)); });
         it('one', async () => { vi.useRealTimers(); await new Promise((r) => setTimeout(r, 10)); });`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'a wait whose last setup hook to run sets the fake clock',
        `describe('a', () => {
           beforeEach(() => { vi.useFakeTimers(); });
           beforeAll(() => { vi.useRealTimers(); });
           it('one', () => { const save = () => new Promise((r) => setTimeout(r, 10)); });
         });
         describe.each([1])('b', () => {
           beforeEach(() => { vi.useFakeTimers(); });
           describe('c', () => {
             beforeAll(() => { vi.useRealTimers(); });
             it('two', () => { const save = () => new Promise((r) => setTimeout(r, 10)); });
           });
         });`,
      ],
      [
        'a wait whose last setup hook to run sets the real clock',
        `describe('a', () => {
           beforeEach(() => { vi.useRealTimers(); });
           beforeAll(() => { vi.useFakeTimers(); });
           it('one', async () => { await new Promise((r) => setTimeout(r, 10)); });
         });
         describe('b', () => {
           beforeEach(() => { vi.useRealTimers(); });
           describe('c', () => {
             beforeAll(() => { vi.useFakeTimers(); });
             it('two', async () => { await new Promise((r) => setTimeout(r, 10)); });
           });
         });`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'a wait in a setup hook that runs before the switch to the fake clock',
        `beforeEach(async () => { await new Promise((r) => setTimeout(r, 10)); vi.useFakeTimers(); });
         describe('a', () => {
           beforeAll(async () => { await new Promise((r) => setTimeout(r, 10)); });
           beforeEach(() => { vi.useFakeTimers(); });
         });
         describe('b', () => {
           beforeAll(async () => { await new Promise((r) => setTimeout(r, 10)); });
           beforeAll(() => { vi.useFakeTimers(); });
         });`,
        3,
        { message: REAL_CLOCK },
      ],
      [
        'a wait in a setup hook that runs after the switch to the fake clock',
        `beforeAll(() => { vi.useFakeTimers(); });
         describe('a', () => {
           beforeAll(() => { const save = () => new Promise((r) => setTimeout(r, 10)); });
           beforeEach(() => { const save = () => new Promise((r) => setTimeout(r, 10)); });
         });`,
      ],
      [
        'a wait beside tests with a fake clock',
        `describe('a', () => { beforeEach(() => { vi.useFakeTimers(); }); });
         it('one', () => { vi.useFakeTimers(); });
         it('two', async () => { await new Promise((r) => setTimeout(r, 10)); });
         it('three', async () => { await new Promise((r) => setTimeout(r, 10)); vi.useFakeTimers(); });`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'a timer that the fake clock leaves out',
        `it('one', async () => { vi.useFakeTimers({ toFake: ['Date'] }); await new Promise((r) => setTimeout(r, 10)); });
         it('two', async () => { vi.useFakeTimers({ toNotFake: ['setTimeout'] }); await new Promise((r) => setTimeout(r, 10)); });`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'node:timers/promises, which the fake clock does not run',
        `import { setTimeout as sleep } from 'node:timers/promises';
         it('one', async () => { vi.useFakeTimers(); await sleep(10); });`,
        1,
        { message: REAL_CLOCK },
      ],
      [
        'Effect.sleep under it.live',
        effect(`it.live('waits', () => Effect.sleep('50 millis'));`),
        1,
        { message: REAL_CLOCK },
      ],
      [
        'a retry schedule under a curried tester',
        effect(`it.live.skipIf(false)('polls', () =>
          connect.pipe(Effect.retry(Schedule.spaced('10 millis'))));`),
        1,
        { message: REAL_CLOCK },
      ],
      [
        'it.effect inside a layer without the test services',
        effect(`it.layer(Live, { excludeTestServices: true })('live', (it) => {
          it.effect('waits', () => Effect.sleep('10 millis'));
        });
        it.effect('advances', () => TestClock.adjust(1));`),
        1,
        { message: REAL_CLOCK },
      ],
      [
        'it.effect sleeps in a file that never moves the TestClock',
        effect(`it.effect('hangs', () => Effect.sleep('200 millis'));`),
        1,
        { message: TEST_CLOCK },
      ],
      [
        'it.effect sleeps beside another test that moves its own TestClock',
        effect(`it.effect('hangs', () => Effect.sleep('200 millis'));
        it.effect('advances', () => TestClock.adjust(1));`),
        1,
        { message: TEST_CLOCK },
      ],
      [
        'it.effect sleeps in a file with a shared helper that moves the TestClock',
        effect(`const advance = () => TestClock.adjust(1);
        it.effect('fires', () => Effect.sleep(1).pipe(Effect.andThen(advance())));`),
      ],
      [
        'waits through imports with other names',
        `import { Effect as E, Schedule as S } from 'effect';
        it.live('waits', () => E.sleep('50 millis').pipe(E.retry(S.spaced('1 second'))));`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'a polling helper even when the file moves the TestClock',
        effect(`let ready = false;
        const wait = Effect.gen(function* () {
          while (!ready) { yield* Effect.sleep('10 millis'); }
        });
        it.effect('advances', () => TestClock.adjust(1));`),
        1,
        { message: REAL_CLOCK },
      ],
      [
        'timers in module-level helpers',
        `import { setTimeout as delay } from 'node:timers/promises';
         const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
         const pause = () => delay(10);`,
        2,
        { message: REAL_CLOCK },
      ],
      [
        'awaited timers/promises calls',
        `import * as Timers from 'node:timers/promises';
         import { setTimeout as sleep } from 'node:timers/promises';
         it('waits', async () => { await Timers.setTimeout(10); await sleep(10); });`,
        2,
      ],
    ],
  },
  'no-polling-loop-in-tests': {
    file: 'fixture.test.ts',
    cases: [
      [
        'a fixed number of flushes',
        `for (let i = 0; i < 3; i++) await Promise.resolve();
         if (!ready()) throw new Error('not ready');`,
      ],
      [
        'a do-while flush against a named bound',
        `const flush = async (turns: number) => {
           let i = 0;
           do { await Promise.resolve(); i += 1; } while (i < turns);
         };`,
      ],
      [
        'a loop that takes from a queue',
        effect(`const until = Effect.gen(function* () {
          while (true) {
            const event = yield* Queue.take(events);
            if (event > 2) return event;
          }
        });`),
      ],
      [
        'waits inside a nested callback',
        effect(`const run = Effect.gen(function* () {
          for (let i = 0; i < items.length; i++) {
            if (done()) return;
            yield* Effect.forkChild(Effect.gen(function* () { yield* Effect.yieldNow; }));
          }
        });`),
      ],
      [
        'files that are not tests',
        `while (!done()) await Promise.resolve();`,
        0,
        { file: 'fixture.ts' },
      ],
      [
        'a limited poll that yields',
        effect(`const wait = Effect.gen(function* () {
          for (let attempt = 0; attempt < 5000; attempt++) {
            if (done()) return;
            yield* Effect.yieldNow;
          }
        });`),
        1,
      ],
      [
        'a loop on a length',
        effect(
          `const wait = Effect.gen(function* () { while (events.length < 1) yield* Effect.yieldNow; });`,
        ),
        1,
      ],
      [
        'a comparison with a variable that the loop never advances',
        effect(`const wait = Effect.gen(function* () {
          let seen = state.count;
          while (seen < 3) { yield* Effect.yieldNow; seen = state.count; }
        });`),
        1,
      ],
      [
        'a microtask poll in the loop condition',
        effect(`const settle = function* () {
          for (let attempt = 0; attempt < 30 && !done(); attempt++) {
            yield* Effect.promise(() => Promise.resolve());
          }
        };`),
        1,
      ],
      [
        'an awaited setTimeout poll',
        `do { await new Promise((resolve) => setTimeout(resolve, 10)); } while (!done());`,
        1,
      ],
      [
        'an awaited Promise.resolve poll that breaks',
        `while (true) { if (done()) break; await Promise.resolve(); }`,
        1,
      ],
    ],
  },
  'no-own-module-mocks': {
    file: 'fixture.test.ts',
    cases: [
      [
        'mocks of outside packages',
        `vi.mock('next/navigation', () => ({}));
         vi.mock('server-only', () => ({}));
         vi.mock('@codaco-other/thing');
         vi.doMock('react', () => ({}));`,
      ],
      ['a spy on our own module', `vi.mock('./entities', { spy: true });`],
      ['a computed method', `const mock = 'fn'; vi[mock]('./entities');`],
      ['a target that is worked out', 'vi.mock(`./${name}`, () => ({}));'],
      [
        'files that are not test code',
        `vi.mock('./entities', () => ({}));`,
        0,
        { file: 'fixture.ts' },
      ],
      [
        'every way of naming our own module',
        `vi.mock('./entities');
         vi.mock('../db/api', () => ({}));
         vi.mock('~/lib/db', () => ({}));
         vi.mock('@/lib/db', () => ({}));
         vi.mock('#internal', () => ({}));
         vi.mock('@codaco/art', () => ({}));
         vi.doMock(\`~/lib/db\`, () => ({}));
         vi.mock(import('~/lib/db'), async (original) => ({}));
         vi.mock('..', () => ({}));`,
        9,
        { message: /our own module "/ },
      ],
      [
        'a mock with an option other than spy',
        `vi.mock('./entities', { spy: false });`,
        1,
      ],
      ...[
        'src/__tests__/helper.ts',
        'src/__mocks__/api.ts',
        'vitest.setup.ts',
        'src/test-setup.ts',
      ].map((file) => [
        `a mock in ${file}`,
        `vi.mock('./entities', () => ({}));`,
        1,
        { file },
      ]),
    ],
  },
  'no-hookless-use-function': {
    file: 'fixture.tsx',
    cases: [
      [
        'a hook that calls useState',
        `function useCount() { const [count] = useState(0); return count; }`,
      ],
      [
        'a hook that calls only use()',
        `const useTheme = () => { return use(ThemeContext); };`,
      ],
      [
        'a hook that calls a member hook',
        `const useStore = () => React.useContext(StoreContext);`,
      ],
      ['a name that only begins with use', `function user() { return null; }`],
      [
        'a function declaration with no hooks',
        `function useFontFamily(weight) { return FAMILIES[weight]; }`,
        1,
      ],
      [
        'an arrow function that returns a closure',
        `const useUpdate = () => (patch) => persist(patch);`,
        1,
      ],
      [
        'a hook call only inside a nested callback',
        `function useHandler() { return () => useState(0); }`,
        1,
      ],
    ],
  },
  'no-unbounded-retry': {
    file: 'fixture.ts',
    cases: [
      [
        'a limit by count or by duration',
        effect(`export const counted = connect.pipe(
          Effect.retry({ schedule: Schedule.spaced('1 second'), times: 3 }));
        export const limited = connect.pipe(Effect.retry(
          Schedule.exponential('100 millis').pipe(Schedule.upTo({ duration: '1 minute' }))));`),
      ],
      [
        'a later timeout in the same pipeline',
        effect(`export const program = connect.pipe(
          Effect.retry(Schedule.spaced('1 second')), Effect.timeout('30 seconds'));
        export const dataFirst = Effect.retry(connect, Schedule.spaced('1 second')).pipe(
          Effect.timeout('30 seconds'));`),
      ],
      [
        'a schedule that recurs forever',
        effect(
          `export const program = connect.pipe(Effect.retry(Schedule.spaced('1 second')));`,
        ),
        1,
      ],
      [
        'a const schedule in a policy object',
        effect(`const BACKOFF = Schedule.exponential('100 millis');
        export const program = connect.pipe(Effect.retry({ schedule: BACKOFF, while: () => true }));`),
        1,
      ],
      [
        'a limit on a schedule that is imported under another name',
        `import { Effect, Schedule as S } from 'effect';
        export const program = connect.pipe(Effect.retry(S.spaced('1 second').pipe(S.take(3))));`,
      ],
      [
        'an endless schedule that is imported under another name',
        `import { Effect, Schedule as S } from 'effect';
        export const program = connect.pipe(Effect.retry(S.spaced('1 second')));`,
        1,
      ],
      [
        'a timeout that is an argument of an unrelated call',
        effect(`export const program = first(
          Effect.retry(connect, Schedule.spaced('1 second')), Effect.timeout('30 seconds'));`),
        1,
      ],
    ],
  },
  'require-error-cause': {
    file: 'fixture.ts',
    cases: [
      [
        'the failure passed on as the cause',
        effect(
          `read.pipe(Effect.mapError((cause) => new ReadFailed({ cause })));`,
        ),
      ],
      [
        'a handler that reads the failure',
        effect(
          `read.pipe(Effect.mapError((error) => new ReadFailed({ detail: error.message })));`,
        ),
      ],
      [
        'a failure that was logged first',
        effect(
          `read.pipe(Effect.tapError(Effect.logWarning), Effect.mapError(() => new ReadFailed()));`,
        ),
      ],
      [
        'values that a handler succeeds with',
        effect(`read.pipe(Effect.catch(() => Effect.gen(function* () {
          yield* Effect.log('recovering');
          return new Map();
        })));
        read.pipe(Effect.catch(() => Effect.succeed(new Map())));`),
      ],
      [
        'a mapError that loses the failure',
        effect(
          `read.pipe(Effect.mapError(() => new ReadFailed({ path: 'a' })));`,
        ),
        1,
      ],
      [
        'a catch that fails with a new error from Effect.gen',
        effect(`read.pipe(Effect.catch((_error) => Effect.gen(function* () {
          return yield* Effect.fail(new ReadFailed({ path: 'a' }));
        })));`),
        1,
      ],
      [
        'a logging step that is not directly before',
        effect(`read.pipe(
          Effect.tapError(Effect.logWarning),
          Effect.flatMap(() => Effect.fail(new Error('write'))),
          Effect.mapError(() => new ReadFailed()));`),
        1,
      ],
    ],
  },
  'no-low-value-comments': {
    file: 'fixture.ts',
    cases: [
      [
        'comments that give a reason',
        `// Safari fires this twice, so the second call has to be ignored.
         let fired = false;
         // TODO(https://github.com/example/repo/issues/12): remove with the old API.
         let old = true;
         // The upstream fix is in example/repo#123.
         let fixed = false;`,
      ],
      [
        'directives and licences',
        `/* oxlint-disable-next-line no-console -- ---- */
         let a = 1;
         /*! copyright
          * one
          * two
          * three
          * four
          */`,
      ],
      [
        'JSDoc types in JavaScript',
        `/** @type {number} */ let a;`,
        0,
        { file: 'fixture.js' },
      ],
      ['a section divider', `// ---- helpers ----\nlet a = 1;`, 1],
      ['a test step label', `// Arrange\nlet a = 1;`, 1],
      [
        'a task marker without a link',
        `// TODO tidy this up later\nlet a = 1;`,
        1,
      ],
      [
        'an issue number',
        `// The reader needs this for old files (#1234).\nlet a = 1;`,
        1,
      ],
      ['a JSDoc type', `/** @type {number} */ let a;`, 1],
      [
        'an empty JSDoc tag',
        `/**\n * Reads it from disk.\n * @param path\n */\nlet a = 1;`,
        1,
      ],
      ['commented-out code', `// const total = add(1, 2);\nlet a = 1;`, 1],
      [
        'a comment that repeats the name',
        `// The user name\nconst userName = 1;`,
        1,
      ],
      [
        'a comment of five lines',
        `// a one\n// b two\n// c three\n// d four\n// e five\nlet z = 1;`,
        1,
      ],
    ],
  },
  'no-manual-memo': {
    file: 'fixture.tsx',
    cases: [
      ['other React members', `const ref = React.useRef(null);`],
      ['other directives', `function Panel() { 'use client'; return null; }`],
      ['the same text as a string', `const label = 'use no memo';`],
      [
        'memo hooks',
        `const a = useMemo(() => 1, []);
         const b = React.useMemo(() => 1, []);
         const c = useCallback(() => 1, []);`,
        3,
      ],
      [
        'memo directives',
        `function A() { 'use memo'; return null; }
         function B() { 'use no memo'; return null; }
         function C() { 'use no forget'; return null; }`,
        3,
      ],
    ],
  },
  'no-unreasoned-state-sync': {
    file: 'src/Panel.tsx',
    cases: [
      [
        'comments, strings and similar names',
        `// useEffect(() => {}) in a comment
         const label = 'useEffect(() => {})';
         const pipeline = Effect.matchCauseEffect(effect, {});
         const alias = useEffect;`,
      ],
      [
        'every effect hook, including member calls',
        `export function Panel() {
           useEffect(() => {}, []);
           React.useLayoutEffect(() => {});
           React.useInsertionEffect(() => {});
           return null;
         }`,
        3,
      ],
      ...[
        'src/Panel.test.tsx',
        'src/Panel.stories.tsx',
        '.storybook/preview.tsx',
        'src/__tests__/Panel.tsx',
        'src/__mocks__/Panel.tsx',
        'e2e/Panel.tsx',
      ].map((file) => [
        `effects in ${file}`,
        `export function Panel() { useEffect(() => {}); return null; }`,
        0,
        { file },
      ]),
    ],
  },
};

const fixtures = Object.entries(CASES).flatMap(([rule, { file, cases }]) =>
  cases.map(([label, source, expected = 0, options = {}]) => ({
    rule,
    label,
    source,
    expected,
    message: options.message,
    file: options.file ?? file,
  })),
);

const workDirectory = realpathSync(mkdtempSync(join(tmpdir(), 'codaco-lint-')));
afterAll(() => rmSync(workDirectory, { recursive: true, force: true }));

const reports = new Map();

beforeAll(() => {
  const paths = fixtures.map(({ file, source }, index) => {
    const path = join(workDirectory, `case-${index}`, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
    return path;
  });
  const configPath = join(workDirectory, 'oxlintrc.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      jsPlugins: [PLUGIN],
      plugins: [],
      categories: { correctness: 'off' },
      rules: {},
      overrides: fixtures.map(({ rule }, index) => ({
        files: [`case-${index}/**`],
        rules: { [`codaco/${rule}`]: 'error' },
      })),
    }),
  );

  let output;
  try {
    output = execFileSync(
      OXLINT,
      ['-c', configPath, '--disable-nested-config', '-f', 'json'].concat(paths),
      { encoding: 'utf8' },
    );
  } catch (error) {
    // oxlint exits 1 when it reports an error; the report is still on stdout.
    output = error.stdout;
  }
  const { diagnostics, number_of_files: fileCount } = JSON.parse(output);
  expect(fileCount).toBe(fixtures.length);
  for (const { filename, code, message } of diagnostics) {
    const index = Number(
      /^case-(\d+)/.exec(relative(workDirectory, filename))[1],
    );
    if (!reports.has(index)) reports.set(index, []);
    reports.get(index).push({ code, message });
  }
});

describe.each(Object.keys(CASES))('%s', (rule) => {
  it.each(
    fixtures
      .map((fixture, index) => ({ ...fixture, index }))
      .filter((fixture) => fixture.rule === rule)
      .map((fixture) => ({
        ...fixture,
        verb: fixture.expected > 0 ? 'reports' : 'allows',
      })),
  )('$verb $label', ({ index, expected, message }) => {
    const found = reports.get(index) ?? [];
    expect(found.map(({ code }) => code)).toEqual(
      Array.from({ length: expected }, () => `codaco(${rule})`),
    );
    for (const report of found) {
      if (message) expect(report.message).toMatch(message);
    }
  });
});
