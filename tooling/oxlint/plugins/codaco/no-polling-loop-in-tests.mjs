// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import {
  FUNCTION_TYPES,
  isIdentifier,
  isNode,
  memberPath,
  TEST_FILE,
  unwrapExpression,
} from './ast.mjs';

const COUNTER_OPERATORS = new Set(['<', '<=', '>', '>=']);
const TIMERS = new Set(['setImmediate', 'setTimeout']);
const EXITS = new Set(['ReturnStatement', 'BreakStatement', 'ThrowStatement']);
const MESSAGE =
  'This loop polls until a condition is true, so its result depends on how busy the machine is. Wait for the promise or event that marks the step, or use `expect.poll`, `vi.waitFor` or a Testing Library `findBy` query.';

// Skips nested functions: a wait or an exit inside a callback runs when the
// callback does, not as part of the loop.
const someDescendant = (node, match) => {
  if (Array.isArray(node)) {
    return node.some((child) => someDescendant(child, match));
  }
  if (!isNode(node)) return false;
  if (match(node)) return true;
  if (FUNCTION_TYPES.has(node.type)) return false;
  return Object.entries(node).some(
    ([key, value]) => key !== 'parent' && someDescendant(value, match),
  );
};

const isMember = (node, object, property) => {
  const path = memberPath(node);
  return path !== undefined && path[0] === object && path[1] === property;
};

const isTimerReference = (node) => {
  const expression = unwrapExpression(node);
  return expression?.type === 'Identifier' && TIMERS.has(expression.name);
};

/** `Promise.resolve()`, or a `new Promise` whose executor schedules a timer. */
const isTickPromise = (node) => {
  const value = unwrapExpression(node);
  if (value?.type === 'CallExpression') {
    return isMember(value.callee, 'Promise', 'resolve');
  }
  if (
    value?.type !== 'NewExpression' ||
    !isIdentifier(value.callee, 'Promise')
  ) {
    return false;
  }
  const [executor] = value.arguments;
  if (isTimerReference(executor)) return true;
  return (
    FUNCTION_TYPES.has(executor?.type) &&
    someDescendant(
      executor.body,
      (child) =>
        child.type === 'CallExpression' && isTimerReference(child.callee),
    )
  );
};

const thunkReturnsTick = (node) => {
  if (node?.type !== 'ArrowFunctionExpression') return false;
  if (node.body.type !== 'BlockStatement') return isTickPromise(node.body);
  const last = node.body.body.at(-1);
  return last?.type === 'ReturnStatement' && isTickPromise(last.argument);
};

const isWait = (node) => {
  switch (node.type) {
    case 'MemberExpression':
      return isMember(node, 'Effect', 'yieldNow');
    case 'AwaitExpression':
      return isTickPromise(node.argument);
    case 'NewExpression':
      return isTickPromise(node);
    case 'CallExpression':
      return (
        isMember(node.callee, 'Effect', 'sleep') ||
        isIdentifier(unwrapExpression(node.callee), 'setImmediate') ||
        (isMember(node.callee, 'Effect', 'promise') &&
          thunkReturnsTick(node.arguments[0]))
      );
    default:
      return false;
  }
};

const hasConditionalExit = (body) =>
  someDescendant(
    body,
    (node) =>
      node.type === 'IfStatement' &&
      someDescendant([node.consequent, node.alternate], (child) =>
        EXITS.has(child.type),
      ),
  );

const isNumericBound = (node) => {
  const value = unwrapExpression(node);
  return (
    value?.type === 'Identifier' ||
    (value?.type === 'Literal' && typeof value.value === 'number')
  );
};

const updatesCounter = (node, name) =>
  someDescendant(
    node,
    (child) =>
      (child.type === 'UpdateExpression' &&
        isIdentifier(unwrapExpression(child.argument), name)) ||
      (child.type === 'AssignmentExpression' &&
        (child.operator === '+=' || child.operator === '-=') &&
        isIdentifier(unwrapExpression(child.left), name)),
  );

// A counter that the loop itself advances (`i < 3`) asks nothing about the
// code under test. `events.length < 1`, or a counter that nothing advances, does.
const isCounterTest = (loop) => {
  const test = unwrapExpression(loop.test);
  if (
    test?.type !== 'BinaryExpression' ||
    !COUNTER_OPERATORS.has(test.operator)
  ) {
    return false;
  }
  const advances = [loop.body, loop.update];
  return [
    [test.left, test.right],
    [test.right, test.left],
  ].some(([counter, bound]) => {
    const name = unwrapExpression(counter);
    return (
      name?.type === 'Identifier' &&
      isNumericBound(bound) &&
      updatesCounter(advances, name.name)
    );
  });
};

const hasPredicateExit = (loop) =>
  hasConditionalExit(loop.body) ||
  (isNode(loop.test) &&
    unwrapExpression(loop.test)?.value !== true &&
    !isCounterTest(loop));

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow loops in tests that sleep or yield until a condition is true; wait for the event instead.',
    },
  },
  create(context) {
    if (!TEST_FILE.test(context.filename)) return {};
    const check = (loop) => {
      if (someDescendant(loop.body, isWait) && hasPredicateExit(loop)) {
        context.report({ node: loop, message: MESSAGE });
      }
    };
    return {
      ForStatement: check,
      WhileStatement: check,
      DoWhileStatement: check,
    };
  },
};
