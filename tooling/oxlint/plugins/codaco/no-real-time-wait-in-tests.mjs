// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import {
  FUNCTION_TYPES,
  getPropertyName,
  isIdentifier,
  memberPath,
  TEST_FILE,
  unwrapExpression,
} from './ast.mjs';
import { importedEffectModule } from './effect-imports.mjs';

const TEST_CLOCK_DRIVERS = new Set(['adjust', 'setTime']);
const TIMER_PROMISES_MODULES = new Set([
  'node:timers/promises',
  'timers/promises',
]);
const TIMER_FUNCTIONS = new Set(['setTimeout', 'setInterval', 'setImmediate']);
const SCHEDULE_WAITS = new Set(['spaced', 'fixed', 'exponential']);
const TESTER_ROOTS = new Set(['it', 'test']);
const VITEST_OBJECTS = new Set(['vi', 'vitest']);
const SUITE_ROOTS = new Set(['describe', 'suite']);
const LOOPS = new Set([
  'DoWhileStatement',
  'ForInStatement',
  'ForOfStatement',
  'ForStatement',
  'WhileStatement',
]);

const REAL_CLOCK_MESSAGE =
  'This test waits on the real clock. Wait for the event itself: the promise that marks it, `expect.poll`, `vi.waitFor`, or a Testing Library `findBy` query. To test a delay, use `vi.useFakeTimers()`.';
const UNDRIVEN_TEST_CLOCK_MESSAGE =
  'Under `it.effect`, a sleep ends only when the test calls `TestClock.adjust`, so this test can only time out.';
const MIXED_CLOCK_MESSAGE =
  '`setTimeout` uses the real clock, but Effect code under `it.effect` uses the TestClock.';

// Flattens `it.live.skipIf(condition)` or `it.layer(Live, options)` into the
// root name, the member names, and the calls made along the way.
const calleeChain = (callee) => {
  const members = [];
  const calls = [];
  let current = unwrapExpression(callee);
  while (current !== undefined) {
    if (current.type === 'Identifier') {
      return { root: current.name, members, calls };
    }
    if (current.type === 'CallExpression') {
      calls.push(current);
      current = unwrapExpression(current.callee);
    } else if (current.type === 'MemberExpression') {
      const name = getPropertyName(current.property);
      if (name === undefined) return undefined;
      members.push(name);
      current = unwrapExpression(current.object);
    } else {
      return undefined;
    }
  }
  return undefined;
};

const isLayerBlock = ({ root, members }) =>
  root === 'layer' || (TESTER_ROOTS.has(root) && members.includes('layer'));

/** Which kind of test a call declares: `'effect'`, `'live'` or `'plain'`. */
const testerKind = ({ root, members }) => {
  if (!TESTER_ROOTS.has(root) || members.includes('layer')) return undefined;
  if (members.includes('live') || members.includes('scopedLive')) return 'live';
  if (members.includes('effect') || members.includes('scoped')) return 'effect';
  return 'plain';
};

const excludesTestServices = ({ calls }) =>
  calls.some((call) =>
    call.arguments.some((argument) => {
      const options = unwrapExpression(argument);
      return (
        options?.type === 'ObjectExpression' &&
        options.properties.some(
          (property) =>
            property.type === 'Property' &&
            getPropertyName(property.key) === 'excludeTestServices' &&
            unwrapExpression(property.value)?.value === true,
        )
      );
    }),
  );

// The nearest enclosing test decides which clock a call runs on. An enclosing
// `it.layer(_, { excludeTestServices: true })` puts `it.effect` back on the real one.
const enclosingTester = (node) => {
  let child = node;
  let current = node.parent;
  let tester;
  while (current) {
    if (
      current.type === 'CallExpression' &&
      current.arguments.includes(child)
    ) {
      const chain = calleeChain(current.callee);
      if (chain !== undefined) {
        if (tester === undefined) {
          tester = testerKind(chain);
          if (tester !== undefined && tester !== 'effect') return tester;
        } else if (isLayerBlock(chain) && excludesTestServices(chain)) {
          return 'live';
        }
      }
    }
    child = current;
    current = current.parent;
  }
  return tester;
};

/** The call that declares the test around `node`, if there is one. */
const enclosingTest = (node) => {
  let child = node;
  let current = node.parent;
  while (current) {
    if (
      current.type === 'CallExpression' &&
      current.arguments.includes(child)
    ) {
      const chain = calleeChain(current.callee);
      if (chain !== undefined && testerKind(chain) !== undefined) {
        return current;
      }
    }
    child = current;
    current = current.parent;
  }
  return undefined;
};

// `while (...) { yield* Effect.sleep(...) }`: a statement of the loop body
// itself, not a conditional delay inside it.
const isPollingLoopStep = (node) => {
  let statement = node.parent;
  while (statement && statement.type !== 'ExpressionStatement') {
    if (FUNCTION_TYPES.has(statement.type)) return false;
    statement = statement.parent;
  }
  const block = statement?.parent;
  if (!block) return false;
  return (
    LOOPS.has(block.type) ||
    (block.type === 'BlockStatement' && LOOPS.has(block.parent?.type))
  );
};

const isInsidePromiseExecutor = (node) => {
  let current = node.parent;
  while (current && !FUNCTION_TYPES.has(current.type)) current = current.parent;
  const parent = current?.parent;
  return (
    parent?.type === 'NewExpression' &&
    parent.arguments[0] === current &&
    isIdentifier(unwrapExpression(parent.callee), 'Promise')
  );
};

const enclosingFunction = (node) => {
  let current = node.parent;
  while (current && !FUNCTION_TYPES.has(current.type)) current = current.parent;
  return current ?? undefined;
};

/** The names in `option: ['setTimeout', …]` of the call, if it lists any. */
const timerNames = (call, option) => {
  const options = unwrapExpression(call.arguments[0]);
  if (options?.type !== 'ObjectExpression') return undefined;
  const names = options.properties.find(
    (property) =>
      property.type === 'Property' && getPropertyName(property.key) === option,
  );
  const list = unwrapExpression(names?.value);
  return list?.type === 'ArrayExpression'
    ? list.elements.map((element) => unwrapExpression(element)?.value)
    : undefined;
};

const setsFakeTimer = ({ call, isFake }, timer) =>
  isFake &&
  (timerNames(call, 'toFake')?.includes(timer) ?? true) &&
  !timerNames(call, 'toNotFake')?.includes(timer);

/** The name and the members of what `fn` is passed to, as in `describe(…, fn)`. */
const receiverOf = (fn) => {
  const call = fn?.parent;
  return call?.type === 'CallExpression' && call.arguments.includes(fn)
    ? calleeChain(call.callee)
    : undefined;
};

const isSuite = (fn) =>
  fn === undefined || SUITE_ROOTS.has(receiverOf(fn)?.root);

/**
 * Whether Vitest's fake clock runs `timer` at `node`. The last switch to run
 * before it decides, so this looks backwards: through the test, then through
 * every `beforeEach`, every `beforeAll`, and the bodies of the suites.
 */
const isOnFakeClock = (node, timer, switches) => {
  const functions = [];
  let fn = enclosingFunction(node);
  while (!isSuite(fn)) {
    functions.push(fn);
    fn = enclosingFunction(fn);
  }
  const suites = [fn];
  while (fn !== undefined) {
    fn = enclosingFunction(fn);
    if (isSuite(fn)) suites.push(fn);
  }

  const placed = switches.map((change) => {
    const inside = enclosingFunction(change.call);
    return { ...change, inside, hook: receiverOf(inside)?.root };
  });
  const isEarlier = ({ call }) => call.range[0] < node.range[0];
  // A wait can be in a setup hook itself, before the hooks that follow it.
  const ownHook = receiverOf(functions.at(-1))?.root;
  const inHook = (name) => (suite) =>
    ownHook === 'beforeAll' && name === 'beforeEach'
      ? undefined
      : placed.findLast(
          (change) =>
            change.hook === name &&
            enclosingFunction(change.inside.parent) === suite &&
            (ownHook !== name || suite !== suites[0] || isEarlier(change)),
        );
  const candidates = [
    ...functions.map((scope) =>
      placed.findLast(
        ({ call, inside }) => inside === scope && call.range[0] < node.range[0],
      ),
    ),
    ...suites.map(inHook('beforeEach')),
    ...suites.map(inHook('beforeAll')),
    ...suites.map((suite) => placed.findLast(({ inside }) => inside === suite)),
  ];
  const deciding = candidates.find((change) => change !== undefined);
  return deciding !== undefined && setsFakeTimer(deciding, timer);
};

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow real-clock waits in tests; wait for the event or control the clock instead.',
    },
  },
  create(context) {
    if (!TEST_FILE.test(context.filename)) return {};
    // The tests that move the TestClock, or undefined for a shared helper. They
    // are all known only at the end of the file.
    const testClockDrivers = new Set();
    const untilDrivenReports = [];
    // So are the calls that switch Vitest's clock, as a hook can follow a test.
    const clockSwitches = [];
    const promiseTimers = [];
    const timerPromiseLocals = new Set();
    const timerPromiseNamespaces = new Set();

    const isTimerPromiseCall = (callee) => {
      const expression = unwrapExpression(callee);
      if (expression?.type === 'Identifier') {
        return timerPromiseLocals.has(expression.name);
      }
      const path = memberPath(callee);
      return (
        path !== undefined &&
        timerPromiseNamespaces.has(path[0]) &&
        TIMER_FUNCTIONS.has(path[1])
      );
    };

    const isCallbackTimer = (callee) => {
      const expression = unwrapExpression(callee);
      return (
        expression?.type === 'Identifier' &&
        TIMER_FUNCTIONS.has(expression.name) &&
        !timerPromiseLocals.has(expression.name)
      );
    };

    const reportRealClock = (node) =>
      context.report({
        node: node.callee,
        message:
          enclosingTester(node) === 'effect'
            ? `${REAL_CLOCK_MESSAGE} ${MIXED_CLOCK_MESSAGE}`
            : REAL_CLOCK_MESSAGE,
      });

    return {
      'ImportDeclaration'(node) {
        if (!TIMER_PROMISES_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportNamespaceSpecifier') {
            timerPromiseNamespaces.add(specifier.local.name);
          } else if (
            specifier.type === 'ImportSpecifier' &&
            TIMER_FUNCTIONS.has(getPropertyName(specifier.imported))
          ) {
            timerPromiseLocals.add(specifier.local.name);
          }
        }
      },
      'CallExpression'(node) {
        const { callee } = node;
        // Vitest does not fake `node:timers/promises`.
        if (isTimerPromiseCall(callee)) {
          reportRealClock(node);
          return;
        }
        if (isCallbackTimer(callee) && isInsidePromiseExecutor(node)) {
          promiseTimers.push(node);
          return;
        }

        const path = memberPath(callee);
        if (path === undefined) return;
        const property = path[1];
        const root = unwrapExpression(unwrapExpression(callee).object);
        const object =
          importedEffectModule(context.sourceCode, root) ?? path[0];
        if (
          VITEST_OBJECTS.has(object) &&
          (property === 'useFakeTimers' || property === 'useRealTimers')
        ) {
          clockSwitches.push({
            call: node,
            isFake: property === 'useFakeTimers',
          });
          return;
        }
        if (object === 'TestClock' && TEST_CLOCK_DRIVERS.has(property)) {
          testClockDrivers.add(enclosingTest(node));
          return;
        }
        const isSleep = object === 'Effect' && property === 'sleep';
        const isWait =
          isSleep ||
          (object === 'Effect' && property === 'delay') ||
          (object === 'Schedule' && SCHEDULE_WAITS.has(property));
        if (!isWait) return;

        const tester = enclosingTester(node);
        if (tester === undefined && !isPollingLoopStep(node)) {
          // A shared helper can serve tests that move the TestClock.
          untilDrivenReports.push({
            node: callee,
            message: REAL_CLOCK_MESSAGE,
          });
        } else if (tester !== 'effect') {
          context.report({ node: callee, message: REAL_CLOCK_MESSAGE });
        } else if (isSleep) {
          untilDrivenReports.push({
            node: callee,
            message: UNDRIVEN_TEST_CLOCK_MESSAGE,
            test: enclosingTest(node),
          });
        }
      },
      'Program:exit'() {
        for (const timer of promiseTimers) {
          const { name } = unwrapExpression(timer.callee);
          if (!isOnFakeClock(timer, name, clockSwitches)) {
            reportRealClock(timer);
          }
        }
        for (const { test, ...report } of untilDrivenReports) {
          // Any test may use a shared helper, but a test moves only its own clock.
          const isDriven =
            test === undefined
              ? testClockDrivers.size > 0
              : testClockDrivers.has(test) || testClockDrivers.has(undefined);
          if (!isDriven) context.report(report);
        }
      },
    };
  },
};
