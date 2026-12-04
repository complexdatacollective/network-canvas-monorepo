/**
 * Why Unicode mode refuses a regular expression that is valid without it,
 * where the reason is one of the common ones that a researcher can fix by
 * changing one part of the expression:
 *
 * - `escape`: a backslash that neither begins an escape (such as `\d`) nor
 *   comes before a character that has a special meaning, such as `\-`
 *   outside square brackets or `\@`. Write the character alone.
 * - `boundaryEscape`: `\<`, `\>`, `\`` or `\'` outside square brackets,
 *   which have two readings. In R's default kind of regular expression (TRE)
 *   and in grep and sed, `\<` and `\>` match the start and the end of a
 *   word, and in grep and sed `\`` and `\'` match the start and the end of
 *   the text; in PCRE, Python and Java each matches the character itself.
 *   Both changes are named: for the first reading, lookarounds that match
 *   the start or the end of a word (`WORD_START`, `WORD_END`), or `^` or
 *   `$`; for the second, the character alone. A word there is made of the
 *   letters of any alphabet, digits and "_", so the change for a word is not
 *   `\b`: in Unicode mode `\b` counts only A to Z, a to z, 0 to 9 and "_" as
 *   parts of a word, and the start of "sí" or "Élise" is not at a `\b`.
 * - `anchor`: `\A`, `\Z` or `\z`, which mark the start or the end of the
 *   text in other kinds of regular expression (PCRE, Python, Ruby, Java).
 *   Write `^` or `$`.
 * - `letterEscape`: a backslash before any other letter, which is not an
 *   escape in JavaScript. Other kinds of regular expression give most of
 *   these a meaning (`\h`, `\Q`, `\G`), so writing the letter alone is not
 *   advised: it would match the letter where the researcher meant something
 *   else.
 * - `classRange`: a range in square brackets that begins or ends with a
 *   shorthand character class, such as `[\w-.]`. Write `\-` to match a hyphen.
 * - `loneBracket`: a `{` or `}` that is not part of a quantifier, or a `]`
 *   that does not close square brackets.
 *
 * Undefined where the first part that Unicode mode refuses is something else,
 * such as `\p` without a property name in braces, and where the change that
 * Unicode mode would accept has a different meaning from the one that other
 * kinds of regular expression give the part: `{,3}` (none to three in
 * Python), a "]" first in square brackets (`[^]]`, anything but "]"), and
 * square brackets in square brackets, such as a POSIX class (`[[:alpha:]]`)
 * or Java's `[a-z&&[^aeiou]]`. Every fault named here comes with a change
 * that keeps what the researcher meant, in each kind of regular expression
 * that researchers copy from: PCRE (and R with `perl = TRUE`), Python, Java,
 * Ruby, R's default kind (TRE), and grep and sed. Vim and Emacs are not
 * among them: they give a meaning to most characters after a backslash
 * (`\@`, `\=`, `\%`, `\&`, `\_`), so taking them in would leave no advice
 * for the `\@` that is commonly written in JavaScript to match "@". There
 * is one exception: in square brackets, grep and sed read a backslash as
 * itself, so that `[\@]` there matches "\" or "@". The change named for it
 * ("@" alone) follows every other kind of regular expression, as an
 * expression copied from grep or sed seldom has a backslash in square
 * brackets.
 */
export type UnicodeModeFault =
  | Readonly<{ kind: 'escape'; escape: string; character: string }>
  | Readonly<{
      kind: 'anchor';
      escape: string;
      edge: 'start' | 'end';
      anchor: '^' | '$';
    }>
  | Readonly<{
      kind: 'boundaryEscape';
      escape: string;
      character: string;
      boundary: 'wordStart' | 'wordEnd' | 'textStart' | 'textEnd';
      replacement: string;
    }>
  | Readonly<{ kind: 'letterEscape'; escape: string }>
  | Readonly<{ kind: 'classRange'; range: string; fixed: string }>
  | Readonly<{ kind: 'loneBracket'; bracket: '{' | '}' | ']' }>;

/**
 * The characters that have a special meaning, which a backslash comes before
 * in Unicode mode to match the character itself.
 */
const SYNTAX_CHARACTERS = new Set('^$\\.*+?()[]{}|/');
const CONTROL_ESCAPES = new Set('fnrtv');
const CLASS_ESCAPES = new Set('dDwWsS');
const QUANTIFIER = /^\{\d+(,\d*)?\}/;
const OPEN_QUANTIFIER = /^\{,\d+\}/;
const HEX = /^[\da-fA-F]$/;
/**
 * Where a word starts and ends, as R's default kind of regular expression
 * (TRE) and grep and sed read `\<` and `\>` in a UTF-8 locale: next to a
 * letter of any alphabet (with its accents, which are written as marks in
 * some text), a digit or "_" on one side, and to anything else, or to the
 * start or the end of the text, on the other.
 */
const WORD_CHARACTER = String.raw`[\p{L}\p{M}\p{N}_]`;
const WORD_START = `(?<!${WORD_CHARACTER})(?=${WORD_CHARACTER})`;
const WORD_END = `(?<=${WORD_CHARACTER})(?!${WORD_CHARACTER})`;
/**
 * The characters that match a position, not themselves, after a backslash
 * outside square brackets in R's default kind of regular expression (TRE) or
 * in grep and sed (`boundaryEscape`).
 */
const BOUNDARIES = {
  '<': { boundary: 'wordStart', replacement: WORD_START },
  '>': { boundary: 'wordEnd', replacement: WORD_END },
  '`': { boundary: 'textStart', replacement: '^' },
  "'": { boundary: 'textEnd', replacement: '$' },
} as const;
const isBoundaryCharacter = (
  character: string,
): character is keyof typeof BOUNDARIES => Object.hasOwn(BOUNDARIES, character);

/** The result of reading one escape: how long it is, and what it is. */
type Escape =
  | Readonly<{ length: number; kind: 'ordinary' | 'classEscape' }>
  | Readonly<{ kind: 'fault'; fault: UnicodeModeFault | undefined }>;

/**
 * Reads the escape at `at` (the backslash), as Unicode mode reads it inside
 * square brackets (`inClass`) or outside them.
 */
const readEscape = (
  chars: readonly string[],
  at: number,
  inClass: boolean,
): Escape => {
  const next = chars[at + 1];
  if (next === undefined) return { kind: 'fault', fault: undefined };
  if (CLASS_ESCAPES.has(next)) return { length: 2, kind: 'classEscape' };
  if (next === 'p' || next === 'P') {
    if (chars[at + 2] !== '{') return { kind: 'fault', fault: undefined };
    const close = chars.indexOf('}', at + 3);
    if (close === -1) return { kind: 'fault', fault: undefined };
    return { length: close - at + 1, kind: 'classEscape' };
  }
  if (SYNTAX_CHARACTERS.has(next) || CONTROL_ESCAPES.has(next)) {
    return { length: 2, kind: 'ordinary' };
  }
  if (inClass && (next === '-' || next === 'b')) {
    return { length: 2, kind: 'ordinary' };
  }
  if (!inClass && (next === 'b' || next === 'B')) {
    return { length: 2, kind: 'ordinary' };
  }
  if (next === '0' && !/\d/.test(chars[at + 2] ?? '')) {
    return { length: 2, kind: 'ordinary' };
  }
  if (next === 'c') {
    // Without a letter after it, `\c` is a backslash and a "c" outside
    // Unicode mode, not an escape that writing "c" alone replaces.
    return /^[a-zA-Z]$/.test(chars[at + 2] ?? '')
      ? { length: 3, kind: 'ordinary' }
      : { kind: 'fault', fault: undefined };
  }
  if (next === 'x') {
    return HEX.test(chars[at + 2] ?? '') && HEX.test(chars[at + 3] ?? '')
      ? { length: 4, kind: 'ordinary' }
      : { kind: 'fault', fault: undefined };
  }
  if (next === 'u') {
    if (chars[at + 2] === '{') {
      const close = chars.indexOf('}', at + 3);
      return close === -1
        ? { kind: 'fault', fault: undefined }
        : { length: close - at + 1, kind: 'ordinary' };
    }
    return chars.slice(at + 2, at + 6).every((char) => HEX.test(char)) &&
      chars.length >= at + 6
      ? { length: 6, kind: 'ordinary' }
      : { kind: 'fault', fault: undefined };
  }
  // Backreferences, named or numbered, are read as valid here: whether the
  // group they name exists is a fault of another kind.
  if (!inClass && /^[1-9]$/.test(next)) {
    let end = at + 2;
    while (/^\d$/.test(chars[end] ?? '')) end += 1;
    return { length: end - at, kind: 'ordinary' };
  }
  if (!inClass && next === 'k' && chars[at + 2] === '<') {
    const close = chars.indexOf('>', at + 3);
    return close === -1
      ? { kind: 'fault', fault: undefined }
      : { length: close - at + 1, kind: 'ordinary' };
  }
  // Outside Unicode mode, a digit after a backslash that is not a
  // backreference is an octal escape, not the digit itself.
  if (/^\d$/.test(next)) return { kind: 'fault', fault: undefined };
  if (!inClass && next === 'A') {
    return {
      kind: 'fault',
      fault: { kind: 'anchor', escape: '\\A', edge: 'start', anchor: '^' },
    };
  }
  if (!inClass && (next === 'Z' || next === 'z')) {
    return {
      kind: 'fault',
      fault: { kind: 'anchor', escape: `\\${next}`, edge: 'end', anchor: '$' },
    };
  }
  if (/^[a-zA-Z]$/.test(next)) {
    return {
      kind: 'fault',
      fault: { kind: 'letterEscape', escape: `\\${next}` },
    };
  }
  if (!inClass && isBoundaryCharacter(next)) {
    return {
      kind: 'fault',
      fault: {
        kind: 'boundaryEscape',
        escape: `\\${next}`,
        character: next,
        ...BOUNDARIES[next],
      },
    };
  }
  // Any other character after a backslash stands for itself outside Unicode
  // mode, which refuses the backslash, and in each kind of regular expression
  // that researchers copy from (see `UnicodeModeFault`).
  return {
    kind: 'fault',
    fault: { kind: 'escape', escape: `\\${next}`, character: next },
  };
};

/**
 * The first part of `source` that Unicode mode refuses, where it is one of
 * the faults that `UnicodeModeFault` names; read only for a source that
 * compiles without flags and not in Unicode mode.
 */
export const unicodeModeFault = (
  source: string,
): UnicodeModeFault | undefined => {
  const chars = Array.from(source);
  let at = 0;
  while (at < chars.length) {
    const char = chars[at];
    if (char === '\\') {
      const escape = readEscape(chars, at, false);
      if (escape.kind === 'fault') return escape.fault;
      at += escape.length;
      continue;
    }
    if (char === '[') {
      const end = readClass(chars, at);
      if (end.kind === 'fault') return end.fault;
      at = end.next;
      continue;
    }
    if (char === ']' || char === '}') {
      return { kind: 'loneBracket', bracket: char };
    }
    if (char === '{') {
      const rest = chars.slice(at).join('');
      const quantifier = QUANTIFIER.exec(rest);
      // `{,3}` is a quantifier in Python: escaping the brace would match it.
      if (quantifier === null && OPEN_QUANTIFIER.test(rest)) return undefined;
      if (quantifier === null) return { kind: 'loneBracket', bracket: '{' };
      at += Array.from(quantifier[0]).length;
      continue;
    }
    at += 1;
  }
  return undefined;
};

/**
 * Reads the square brackets that open at `at`, to the position after them,
 * or the fault in them.
 */
const readClass = (
  chars: readonly string[],
  open: number,
):
  | Readonly<{ kind: 'read'; next: number }>
  | Readonly<{ kind: 'fault'; fault: UnicodeModeFault | undefined }> => {
  let at = open + 1;
  if (chars[at] === '^') at += 1;
  // A "]" first in square brackets is a member of them in other kinds of
  // regular expression (`[^]]` is anything but "]"), but in JavaScript it
  // closes them, and a later "]" is then a lone "]", which a backslash before
  // it would not make what the researcher meant.
  if (chars[at] === ']') return { kind: 'fault', fault: undefined };
  // Each atom of the class: where it starts and ends, and whether it is a
  // shorthand character class, which cannot end a range.
  const atom = (
    from: number,
  ):
    | Readonly<{ end: number; classEscape: boolean }>
    | Readonly<{ fault: UnicodeModeFault | undefined }> => {
    // Square brackets in square brackets are a set of their own in other
    // kinds of regular expression: a POSIX class (`[:alpha:]`), or a union
    // or an intersection in Java and Ruby (`[a-z&&[^aeiou]]`). In
    // JavaScript the "[" is a member, the "]" that closes the inner set ends
    // the square brackets, and the next is a lone "]".
    if (chars[from] === '[') return { fault: undefined };
    if (chars[from] !== '\\') return { end: from + 1, classEscape: false };
    const escape = readEscape(chars, from, true);
    if (escape.kind === 'fault') return { fault: escape.fault };
    return {
      end: from + escape.length,
      classEscape: escape.kind === 'classEscape',
    };
  };
  while (at < chars.length && chars[at] !== ']') {
    const first = atom(at);
    if ('fault' in first) return { kind: 'fault', fault: first.fault };
    const dash = first.end;
    if (
      chars[dash] === '-' &&
      dash + 1 < chars.length &&
      chars[dash + 1] !== ']'
    ) {
      const second = atom(dash + 1);
      if ('fault' in second) return { kind: 'fault', fault: second.fault };
      if (first.classEscape || second.classEscape) {
        const start = chars.slice(at, dash).join('');
        const end = chars.slice(dash + 1, second.end).join('');
        return {
          kind: 'fault',
          fault: {
            kind: 'classRange',
            range: `${start}-${end}`,
            fixed: `${start}\\-${end}`,
          },
        };
      }
      at = second.end;
      continue;
    }
    at = first.end;
  }
  return { kind: 'read', next: at + 1 };
};
