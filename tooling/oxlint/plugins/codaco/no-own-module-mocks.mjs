// Adapted from no-mock-soup-in-tests in oxlint-plugin-t3code (MIT; see LICENSE
// in this directory).

import { getPropertyName, isIdentifier, unwrapExpression } from './ast.mjs';

const TEST_CODE =
  /\.(?:test|spec)\.[cm]?[jt]sx?$|[\\/]__(?:tests|mocks)__[\\/]|[\\/](?:(?:vitest|test)[.-])?setup\.[cm]?[jt]sx?$/u;
const OWN_MODULE = /^(?:\.\.?(?:\/|$)|[~@]\/|#|@codaco\/)/u;
const MOCK_METHODS = new Set(['mock', 'doMock']);

const isMockCall = (node) => {
  const callee = unwrapExpression(node.callee);
  return (
    callee?.type === 'MemberExpression' &&
    isIdentifier(unwrapExpression(callee.object), 'vi') &&
    !(callee.computed && callee.property.type === 'Identifier') &&
    MOCK_METHODS.has(getPropertyName(callee.property))
  );
};

/** The module named by a string, a plain template literal or `import('…')`. */
const moduleName = (argument) => {
  const target = unwrapExpression(argument);
  if (target?.type === 'ImportExpression') return moduleName(target.source);
  if (target?.type === 'TemplateLiteral' && target.expressions.length === 0) {
    return target.quasis[0].value.cooked;
  }
  return target?.type === 'Literal' && typeof target.value === 'string'
    ? target.value
    : undefined;
};

/** `{ spy: true }` keeps the real module and only records its calls. */
const keepsRealModule = (argument) => {
  const options = unwrapExpression(argument);
  return (
    options?.type === 'ObjectExpression' &&
    options.properties.some(
      (property) =>
        property.type === 'Property' &&
        getPropertyName(property.key) === 'spy' &&
        unwrapExpression(property.value)?.value === true,
    )
  );
};

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow vi.mock and vi.doMock of our own modules; mocks of outside packages are allowed.',
    },
  },
  create(context) {
    if (!TEST_CODE.test(context.filename)) return {};
    return {
      CallExpression(node) {
        if (!isMockCall(node)) return;
        const [target, replacement] = node.arguments;
        const name = moduleName(target);
        if (name === undefined || !OWN_MODULE.test(name)) return;
        if (keepsRealModule(replacement)) return;
        context.report({
          node: node.callee,
          message: `This replaces our own module "${name}", so the test can pass when the real parts no longer work together. Run the real module, pass the dependency in, or fake only the outside edge: the network, the clock or a browser API.`,
        });
      },
    };
  },
};
