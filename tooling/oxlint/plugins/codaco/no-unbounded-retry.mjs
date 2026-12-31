// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

import {
  effectCallName,
  findVariable,
  importedEffectModule,
  laterPipeSteps,
} from './effect-imports.mjs';

const MESSAGE =
  'This retry never gives up. Limit it with `times`, `Schedule.upTo`, `Schedule.recurs`, or a later `Effect.timeout`.';

const RECURS_FOREVER =
  /\bSchedule\.(?:spaced|exponential|fibonacci|fixed|windowed|cron|forever)\b/;
// Includes combinators whose other operand the rule cannot read.
const MAY_STOP =
  /\bSchedule\.(?:upTo|take|recurs|during|duration|both|max|while|andThen)\b|\btimes\s*:/;
const TIMEOUTS = new Set(['timeout', 'timeoutOption', 'timeoutOrElse']);

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require Effect retry schedules to stop after a count or a duration.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    if (!sourceCode.text.includes('retry')) return {};

    /** Follows a `const` in the same file to its initializer. */
    const resolveConst = (node) => {
      if (node.type !== 'Identifier') return node;
      const defs = findVariable(sourceCode, node)?.defs ?? [];
      const [def] = defs;
      return defs.length === 1 &&
        def.type === 'Variable' &&
        def.parent?.type === 'VariableDeclaration' &&
        def.parent.kind === 'const' &&
        def.node.type === 'VariableDeclarator' &&
        def.node.init !== null
        ? def.node.init
        : node;
    };

    /** The source of `node`, with the file's own names for Schedule put back. */
    const readSchedule = (node) => {
      let text = sourceCode.getText(node);
      for (const statement of sourceCode.ast.body) {
        if (statement.type !== 'ImportDeclaration') continue;
        for (const { local } of statement.specifiers) {
          if (importedEffectModule(sourceCode, local) !== 'Schedule') continue;
          const name = RegExp.escape(local.name);
          text = text.replaceAll(
            new RegExp(`(?<![\\w$.])${name}\\.`, 'gu'),
            'Schedule.',
          );
        }
      }
      return text;
    };

    return {
      CallExpression(node) {
        if (effectCallName(sourceCode, node, 'Effect') !== 'retry') return;
        // Data-first calls take the effect first.
        const policy = node.arguments.at(-1);
        if (policy === undefined || policy.type === 'SpreadElement') return;

        const resolved = resolveConst(policy);
        const schedule =
          resolved.type === 'ObjectExpression'
            ? resolved.properties.find(
                (property) =>
                  property.type === 'Property' &&
                  property.key.type === 'Identifier' &&
                  property.key.name === 'schedule',
              )
            : undefined;
        const text =
          readSchedule(resolved) +
          (schedule ? readSchedule(resolveConst(schedule.value)) : '');
        if (!RECURS_FOREVER.test(text) || MAY_STOP.test(text)) return;

        const timedOut = laterPipeSteps(node).some((step) =>
          TIMEOUTS.has(effectCallName(sourceCode, step, 'Effect')),
        );
        if (!timedOut) context.report({ node, message: MESSAGE });
      },
    };
  },
};
