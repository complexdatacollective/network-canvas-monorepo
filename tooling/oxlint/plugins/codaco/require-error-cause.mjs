// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import { FUNCTION_TYPES } from './ast.mjs';
import {
  effectCallName,
  effectMemberName,
  previousPipeStep,
} from './effect-imports.mjs';

const REPLACING_OPERATORS = new Set([
  'mapError',
  'catch',
  'catchCause',
  'orElse',
]);
const TAP_OPERATORS = new Set(['tapError', 'tapCause']);
const PASSES_VALUE_ON = new Set([
  'ConditionalExpression',
  'LogicalExpression',
  'ParenthesizedExpression',
]);

const MESSAGE =
  "This handler replaces the failure with a new error and loses the original. Take the handler's parameter and pass it as `cause`, or log it first with `Effect.tapError`.";

const keepsCause = (node) =>
  node.arguments.some(
    (argument) =>
      argument.type === 'ObjectExpression' &&
      argument.properties.some(
        (property) =>
          property.type === 'SpreadElement' ||
          (!property.computed &&
            (property.key.name === 'cause' || property.key.value === 'cause')),
      ),
  );

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require Effect handlers that replace a failure with a new error to keep the original as `cause`.',
    },
  },
  create(context) {
    const { sourceCode } = context;

    const ignoresFailure = (handler) => {
      const [parameter] = handler.params;
      if (parameter === undefined) return true;
      if (parameter.type !== 'Identifier') return false;
      return sourceCode
        .getDeclaredVariables(handler)
        .some(
          (variable) =>
            variable.identifiers.includes(parameter) &&
            variable.references.length === 0,
        );
    };

    /**
     * The function that `node` is the result of, and whether it got there as a
     * failure (`Effect.fail(node)`, `yield* node`) or as a returned value.
     */
    const resultOf = (node) => {
      let current = node;
      let returned = false;
      let failed = false;
      while (current.parent) {
        const { parent } = current;
        if (FUNCTION_TYPES.has(parent.type)) {
          return returned ||
            failed ||
            (parent.type === 'ArrowFunctionExpression' &&
              parent.body === current)
            ? { owner: parent, failed }
            : undefined;
        }
        if (
          (parent.type === 'YieldExpression' && parent.delegate) ||
          effectCallName(sourceCode, parent, 'Effect') === 'fail'
        ) {
          failed = true;
        } else if (parent.type === 'ReturnStatement') {
          returned = true;
        } else if (!failed && !PASSES_VALUE_ON.has(parent.type)) {
          return undefined;
        }
        current = parent;
      }
      return undefined;
    };

    return {
      NewExpression(node) {
        if (keepsCause(node)) return;
        let result = resultOf(node);
        // An `Effect.gen` body is the effect that its handler returns, so only
        // its failures count, not the value that it succeeds with.
        while (
          result?.failed &&
          result.owner.type === 'FunctionExpression' &&
          result.owner.generator &&
          effectCallName(sourceCode, result.owner.parent, 'Effect') === 'gen'
        ) {
          const outer = resultOf(result.owner.parent);
          result = outer && { owner: outer.owner, failed: true };
        }
        const owner = result?.owner;
        if (!owner || owner.generator || !ignoresFailure(owner)) return;

        const call = owner.parent;
        if (
          call?.type !== 'CallExpression' ||
          call.arguments.at(-1) !== owner ||
          !REPLACING_OPERATORS.has(effectCallName(sourceCode, call, 'Effect'))
        ) {
          return;
        }

        const previous = previousPipeStep(call);
        const tap =
          previous &&
          (effectCallName(sourceCode, previous, 'Effect') ??
            effectMemberName(sourceCode, previous, 'Effect'));
        if (TAP_OPERATORS.has(tap)) return;

        context.report({ node, message: MESSAGE });
      },
    };
  },
};
