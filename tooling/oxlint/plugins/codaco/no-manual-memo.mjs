// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

const MEMO_HOOKS = new Set(['useCallback', 'useMemo']);

const memoHookName = (callee) => {
  const identifier =
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'React'
      ? callee.property
      : callee;
  return identifier.type === 'Identifier' && MEMO_HOOKS.has(identifier.name)
    ? identifier.name
    : undefined;
};

const skipsCompiler = (directive) =>
  `Drop "${directive}": change the code that the React Compiler cannot compile instead of skipping it. If a library is the cause, disable this rule on the line and name the library.`;

const DIRECTIVE_MESSAGES = new Map([
  [
    'use memo',
    'Drop "use memo": arrange the code so that the React Compiler caches this without it. Use a value before the hook call that splits its scope, or write the helper inline.',
  ],
  ['use no memo', skipsCompiler('use no memo')],
  ['use no forget', skipsCompiler('use no forget')],
]);

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow useCallback, useMemo and memo directives in files that the React Compiler memoizes.',
    },
  },
  create(context) {
    return {
      ExpressionStatement(node) {
        const message = DIRECTIVE_MESSAGES.get(node.directive);
        if (message !== undefined) context.report({ node, message });
      },
      CallExpression(node) {
        const name = memoHookName(node.callee);
        if (name === undefined) return;
        context.report({
          node: node.callee,
          message: `Drop ${name}: the React Compiler memoizes this file. Write the plain value or function. If an effect calls the function, wrap it in useEffectEvent.`,
        });
      },
    };
  },
};
