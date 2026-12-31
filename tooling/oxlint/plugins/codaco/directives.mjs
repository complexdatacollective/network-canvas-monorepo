/**
 * Which reports oxlint's disable comments remove. oxlint applies them after a
 * plugin has run and offers no way to ask, so this repeats its matching;
 * `scripts/lint/codaco-directives.test.mjs` compares the two.
 */

const SEPARATORS = /[\p{White_Space},]+/u;

const endOfNextLine = (text, from) => {
  const endOfLine = text.indexOf('\n', from);
  if (endOfLine === -1) return text.length;
  const endOfNext = text.indexOf('\n', endOfLine + 1);
  return endOfNext === -1 ? text.length : endOfNext;
};

/** A function that says whether a disable comment covers a report of `ruleId`. */
export const suppresses = (sourceCode, ruleId) => {
  const { text } = sourceCode;
  const lines = [];
  const blocks = [];
  // `disable` with no rule names and `disable` of this rule are switched on
  // and off separately: `enable` ends only the one that it matches.
  const open = new Map();

  for (const directive of sourceCode.getDisableDirectives().directives) {
    const { type, value } = directive;
    const names = value.split(SEPARATORS).filter(Boolean);
    const target = names.length === 0 ? 'all' : ruleId;
    if (names.length > 0 && !names.includes(ruleId)) continue;

    // oxlint measures from the comment's content, inside its delimiters.
    const start = directive.node.range[0] + 2;
    const end =
      directive.node.range[1] - (directive.node.type === 'Block' ? 2 : 0);
    if (type === 'disable-next-line') {
      lines.push([end, endOfNextLine(text, end)]);
    } else if (type === 'disable-line') {
      lines.push([text.lastIndexOf('\n', start - 1) + 1, start]);
    } else if (type === 'disable') {
      if (!open.has(target)) open.set(target, end);
    } else if (open.has(target)) {
      blocks.push([open.get(target), start]);
      open.delete(target);
    }
  }
  for (const from of open.values()) blocks.push([from, text.length]);

  return ({ node, loc }) => {
    const [start, end] = loc
      ? [loc.start ?? loc, loc.end ?? loc.start ?? loc].map((position) =>
          sourceCode.getIndexFromLoc(position),
        )
      : node.range;
    return (
      lines.some(([from, to]) => start >= from && start < to) ||
      blocks.some(([from, to]) => start < to && end > from)
    );
  };
};
