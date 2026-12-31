// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import { FUNCTION_TYPES, isNode } from './ast.mjs';

const HOOK_NAME = /^use[A-Z]/;
// Bare `use` is React 19's `use(promise | context)`, which is a hook call too.
const HOOK_CALLEE = /^use(?:[A-Z]|$)/;

const isHookCallee = (callee) => {
  if (callee.type === 'Identifier') return HOOK_CALLEE.test(callee.name);
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    HOOK_CALLEE.test(callee.property.name)
  );
};

// A hook call inside a nested callback runs when the callback runs, not during
// render, so it does not make the outer function a hook.
const callsHook = (node, root) => {
  if (Array.isArray(node)) return node.some((child) => callsHook(child, root));
  if (!isNode(node)) return false;
  if (node !== root && FUNCTION_TYPES.has(node.type)) return false;
  if (node.type === 'CallExpression' && isHookCallee(node.callee)) return true;
  return Object.entries(node).some(
    ([key, value]) => key !== 'parent' && callsHook(value, root),
  );
};

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow use* functions that call no hooks; the React Compiler compiles only functions that do.',
    },
  },
  create(context) {
    const check = (name, fn, reportNode) => {
      if (!HOOK_NAME.test(name) || callsHook(fn.body, fn)) return;
      context.report({
        node: reportNode,
        message: `"${name}" calls no hooks, so the React Compiler skips it and the value that it returns is rebuilt on every render. Give it a name that does not start with "use", or call the hook that it depends on inside it.`,
      });
    };
    return {
      FunctionDeclaration(node) {
        if (node.id) check(node.id.name, node, node.id);
      },
      VariableDeclarator(node) {
        if (
          node.id.type === 'Identifier' &&
          (node.init?.type === 'ArrowFunctionExpression' ||
            node.init?.type === 'FunctionExpression')
        ) {
          check(node.id.name, node.init, node.id);
        }
      },
    };
  },
};
