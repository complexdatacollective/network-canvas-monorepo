// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

const ANY_DIRECTIVE =
  /^\s*\*?\s*(?:(?:oxlint|eslint)-(?:disable|enable)|@ts-(?:expect-error|ignore|nocheck)|@effect-diagnostics)/u;
const TS_DIRECTIVE =
  /^\s*\*?\s*@ts-(?:expect-error|ignore|nocheck)(?![\w-])(.*)$/su;
const EFFECT_DIRECTIVE = /^\s*\*?\s*@effect-diagnostics/u;
const EMPTY_COMMENT = /^[\s*]*$/u;
// In JSX a comment on its own line is written `{/* … */}`.
const STARTS_LINE = /^\s*\{?\s*$/u;

// Only the `/*`: a comment that disables every rule covers its own end, and
// so would remove a report on the whole comment.
const opening = ({ loc: { start } }) => ({
  start,
  end: { line: start.line, column: start.column + 2 },
});

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Require every lint or type-checker suppression to say why it is there.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      Program() {
        const comments = sourceCode.getAllComments();
        const suppressions = comments.filter(({ value }) =>
          ANY_DIRECTIVE.test(value),
        );
        if (suppressions.length === 0) return;

        const ownLineCommentsByEndLine = new Map();
        for (const comment of comments) {
          const { line, column } = comment.loc.start;
          const before = (sourceCode.lines[line - 1] ?? '').slice(0, column);
          if (STARTS_LINE.test(before)) {
            ownLineCommentsByEndLine.set(comment.loc.end.line, comment);
          }
        }

        // One explanation covers every directive stacked under it.
        const explainedAbove = (directive) => {
          let above = ownLineCommentsByEndLine.get(
            directive.loc.start.line - 1,
          );
          while (
            above &&
            (ANY_DIRECTIVE.test(above.value) || EMPTY_COMMENT.test(above.value))
          ) {
            above = ownLineCommentsByEndLine.get(above.loc.start.line - 1);
          }
          return above !== undefined;
        };

        for (const directive of sourceCode.getDisableDirectives().directives) {
          if (directive.type === 'enable' || directive.justification) continue;
          if (explainedAbove(directive.node)) continue;
          context.report({
            loc: opening(directive.node),
            message:
              'Say why: end the directive with `-- reason`, or put a comment on the line above.',
          });
        }

        for (const comment of suppressions) {
          if (EFFECT_DIRECTIVE.test(comment.value)) {
            if (explainedAbove(comment)) continue;
            // The directive has no syntax for a reason after it.
            context.report({
              loc: opening(comment),
              message:
                'Say why: put a comment with the reason on the line above this directive.',
            });
            continue;
          }
          const after = TS_DIRECTIVE.exec(comment.value)?.[1];
          if (after === undefined || after.replace(/^[\s:-]+/u, '').trim()) {
            continue;
          }
          if (explainedAbove(comment)) continue;
          context.report({
            loc: opening(comment),
            message:
              'Say why: write the reason after the directive, or in a comment on the line above.',
          });
        }
      },
    };
  },
};
