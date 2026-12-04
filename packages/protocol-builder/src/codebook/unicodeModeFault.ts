/**
 * Why Unicode mode refuses a regular expression that is valid without it,
 * where the reason is one of the common ones that a researcher can fix by
 * changing one part of the expression:
 *
 * - `escape`: a backslash that neither begins an escape (such as `\d`) nor
 *   comes before a character that has a special meaning, such as `\-`
 *   outside square brackets or `\@`. Write the character alone.
 * - `classRange`: a range in square brackets that begins or ends with a
 *   shorthand character class, such as `[\w-.]`. Write `\-` to match a hyphen.
 * - `loneBracket`: a `{` or `}` that is not part of a quantifier, or a `]`
 *   that does not close square brackets.
 *
 * Undefined where the first part that Unicode mode refuses is something else,
 * such as `\p` without a property name in braces.
 */
export type UnicodeModeFault =
  | Readonly<{ kind: 'escape'; escape: string; character: string }>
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
const HEX = /^[\da-fA-F]$/;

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
  // Any other character after a backslash stands for itself outside Unicode
  // mode, which refuses the backslash.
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
      const quantifier = QUANTIFIER.exec(chars.slice(at).join(''));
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
  // Each atom of the class: where it starts and ends, and whether it is a
  // shorthand character class, which cannot end a range.
  const atom = (
    from: number,
  ):
    | Readonly<{ end: number; classEscape: boolean }>
    | Readonly<{ fault: UnicodeModeFault | undefined }> => {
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
