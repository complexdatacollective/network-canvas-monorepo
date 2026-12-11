/** The first part of a regular expression that Unicode mode refuses. */
export type UnicodeModeRefusedPart = Readonly<{
  /** The part, as it is written in the expression, such as `\-` or `]`. */
  text: string;
  /** Where the part starts in the expression. */
  index: number;
}>;

const QUANTIFIER = /^(?:[*+?]|\{\d+(?:,\d*)?\})\??/;
/**
 * An escape of more than one character after the backslash, as far as
 * Unicode mode reads it. Any other escape is the backslash and the character
 * after it, so that `\x4` is read as `\x` and `\p` without braces as `\p`.
 * Unicode mode reads a surrogate pair written as two `\u` escapes as one
 * character, so it is one escape here.
 */
const LONG_ESCAPE =
  /^\\(?:\d+|[pP]\{[\w=]*\}|u\{[\da-fA-F]*\}|u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|c[a-zA-Z])/;

const compilesInUnicodeMode = (source: string): boolean => {
  try {
    return new RegExp(source, 'u') instanceof RegExp;
  } catch {
    return false;
  }
};

/**
 * The character at `at`. Unicode mode reads a character outside the Basic
 * Multilingual Plane, such as an emoji, as one character, not as the two
 * halves of a surrogate pair.
 */
const characterAt = (source: string, at: number): string => {
  const codePoint = source.codePointAt(at);
  return codePoint === undefined ? '' : String.fromCodePoint(codePoint);
};

/** The escape whose backslash is at `at`. */
const escapeAt = (source: string, at: number): string =>
  LONG_ESCAPE.exec(source.slice(at))?.[0] ?? `\\${characterAt(source, at + 1)}`;

/**
 * The first part of `source` that Unicode mode refuses, read only for a
 * source that compiles without flags but not in Unicode mode. Undefined
 * where that part is not found.
 *
 * Outside square brackets, Unicode mode refuses an escape that it does not
 * define, a backreference to a group that does not exist, a "{", "}" or "]"
 * that is not part of a quantifier or of square brackets, and a quantifier
 * after a lookahead. In square brackets, it refuses an escape that it does
 * not define there, and a range that begins or ends with a shorthand
 * character class, such as `\w-.`. Each escape and range is checked by
 * compiling it on its own in Unicode mode.
 */
export const unicodeModeRefusedPart = (
  source: string,
): UnicodeModeRefusedPart | undefined => {
  // Without flags, an expression has the same groups as in Unicode mode.
  const groups = new RegExp(`(?:${source})|`).exec('');
  const groupCount = (groups?.length ?? 1) - 1;
  const hasNamedGroups = groups?.groups !== undefined;
  const lookaheads: boolean[] = [];

  let at = 0;
  while (at < source.length) {
    const char = source[at];
    if (char === '\\') {
      const named = hasNamedGroups && /^\\k<[^>]*>/.exec(source.slice(at));
      if (named) {
        at += named[0].length;
        continue;
      }
      const escape = escapeAt(source, at);
      const isBackreference =
        /^\\[1-9]/.test(escape) && Number(escape.slice(1)) <= groupCount;
      if (!isBackreference && !compilesInUnicodeMode(escape)) {
        return { text: escape, index: at };
      }
      at += escape.length;
    } else if (char === '[') {
      const end = readClass(source, at);
      if (typeof end !== 'number') return end;
      at = end;
    } else if (char === ']' || char === '}') {
      return { text: char, index: at };
    } else if (char === '{') {
      const quantifier = QUANTIFIER.exec(source.slice(at));
      if (quantifier === null) return { text: char, index: at };
      at += quantifier[0].length;
    } else if (char === '(') {
      lookaheads.push(/^\(\?[=!]/.test(source.slice(at)));
      at += 1;
    } else if (char === ')') {
      at += 1;
      const quantifier = QUANTIFIER.exec(source.slice(at));
      if (lookaheads.pop() === true && quantifier !== null) {
        return { text: quantifier[0], index: at };
      }
    } else {
      at += 1;
    }
  }
  return undefined;
};

/**
 * Reads the square brackets that open at `open`: the position after them,
 * or the first part in them that Unicode mode refuses, or undefined where
 * Unicode mode refuses them for a reason that is not found here.
 */
const readClass = (
  source: string,
  open: number,
): number | UnicodeModeRefusedPart | undefined => {
  const first = source[open + 1] === '^' ? open + 2 : open + 1;
  let close = first;
  while (close < source.length && source[close] !== ']') {
    close += source[close] === '\\' ? escapeAt(source, close).length : 1;
  }
  if (compilesInUnicodeMode(source.slice(open, close + 1))) return close + 1;

  const atomAt = (at: number): string =>
    source[at] === '\\' ? escapeAt(source, at) : characterAt(source, at);
  // The part follows a "^" so that a "^" at its start is read as a
  // character, as it is where the part was found, and not as negation.
  const refusedAt = (index: number, text: string) =>
    compilesInUnicodeMode(`[^${text}]`) ? undefined : { text, index };

  let at = first;
  while (at < close) {
    const start = atomAt(at);
    const dash = at + start.length;
    const isRange = source[dash] === '-' && dash + 1 < close;
    const end = isRange ? atomAt(dash + 1) : '';
    const refused =
      refusedAt(at, start) ??
      (isRange
        ? (refusedAt(dash + 1, end) ?? refusedAt(at, `${start}-${end}`))
        : undefined);
    if (refused !== undefined) return refused;
    at = isRange ? dash + 1 + end.length : dash;
  }
  return undefined;
};
