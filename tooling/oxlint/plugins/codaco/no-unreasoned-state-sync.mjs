// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import { getPropertyName, unwrapExpression } from './ast.mjs';

const EFFECT_HOOKS = new Set([
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
]);
const EFFECT_HOOK_TEXT = /use(?:Layout|Insertion)?Effect/;
const EXEMPT_FILE =
  /\.(?:test|spec|stories)\.[cm]?[jt]sx?$|[\\/](?:tests?|__tests__|__mocks__|e2e|\.storybook)[\\/]/;

const isEffectHookCall = (node) => {
  const callee = unwrapExpression(node.callee);
  if (callee?.type === 'Identifier') return EFFECT_HOOKS.has(callee.name);
  return (
    callee?.type === 'MemberExpression' &&
    !callee.computed &&
    EFFECT_HOOKS.has(getPropertyName(callee.property))
  );
};

// Agents act on this message, so it gives the alternatives before the way out.
const MESSAGE = [
  'Look for an alternative before you keep this effect.',
  'If the value can be computed from props or state, compute it during render.',
  'If the effect responds to something that the user did, do the work in that event handler.',
  'If it resets state when a prop changes, give the component a `key` made from that prop.',
  'If it tells a parent or the Redux store that a value changed, do that where the value changes.',
  'If it reads a value from outside React, use `useSyncExternalStore`.',
  'If it sets state that another effect reads, use one event handler or compute the value once.',
  'An effect is right only when it keeps something outside React in step with this component:',
  'a DOM node, a listener, a timer, a connection, or a resource that is released on unmount.',
  'Moving the same logic into a ref or a store does not fix it.',
  'If the effect is right, say what it keeps in step on the line above:',
  '`// oxlint-disable-next-line codaco/no-unreasoned-state-sync -- <what it keeps in step, and why>`.',
].join(' ');

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Report every React effect hook, because effects are often used to copy state; one that stays says why.',
    },
  },
  create(context) {
    if (
      EXEMPT_FILE.test(context.filename) ||
      !EFFECT_HOOK_TEXT.test(context.sourceCode.text)
    ) {
      return {};
    }
    return {
      CallExpression(node) {
        if (isEffectHookCall(node)) context.report({ node, message: MESSAGE });
      },
    };
  },
};
