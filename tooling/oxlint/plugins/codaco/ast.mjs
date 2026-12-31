// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

const EXPRESSION_WRAPPERS = new Set([
  'ChainExpression',
  'ParenthesizedExpression',
  'TSNonNullExpression',
  'TSAsExpression',
  'TSTypeAssertion',
]);

export const FUNCTION_TYPES = new Set([
  'ArrowFunctionExpression',
  'FunctionExpression',
  'FunctionDeclaration',
]);

export const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;

export const isNode = (value) =>
  typeof value === 'object' && value !== null && typeof value.type === 'string';

/** The expression inside any parentheses, type assertion or optional chain. */
export const unwrapExpression = (node) => {
  let current = node;
  while (isNode(current) && EXPRESSION_WRAPPERS.has(current.type)) {
    current = current.expression;
  }
  return isNode(current) ? current : undefined;
};

export const getPropertyName = (node) => {
  if (!isNode(node)) return undefined;
  if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') {
    return node.name;
  }
  return node.type === 'Literal' && typeof node.value === 'string'
    ? node.value
    : undefined;
};

export const isIdentifier = (node, name) =>
  node?.type === 'Identifier' && node.name === name;

/** `['Effect', 'sleep']` for the expression `Effect.sleep`. */
export const memberPath = (node) => {
  const expression = unwrapExpression(node);
  if (expression?.type !== 'MemberExpression') return undefined;
  const object = unwrapExpression(expression.object);
  const property = getPropertyName(expression.property);
  return object?.type === 'Identifier' && property !== undefined
    ? [object.name, property]
    : undefined;
};
