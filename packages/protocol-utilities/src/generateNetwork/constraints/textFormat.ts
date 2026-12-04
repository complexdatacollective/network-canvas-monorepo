import {
  isEmailAddress,
  SHORTEST_EMAIL_ADDRESS,
  textPatternExpression,
} from '@codaco/protocol-validation';

import type { VariableConstraints } from './types.ts';

/**
 * The symbols a distinct text value is written in. Every count of text values
 * (`valueSpaceSize`) and every draw that walks them (`distinctText`) reads
 * this one alphabet.
 */
export const TEXT_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Encode `seq` in base `TEXT_ALPHABET.length` and pad it to exactly `length`
 * characters, so distinct sequence numbers give distinct strings that still
 * fit a tight length budget. A suffix would break an exact-length rule such
 * as `minLength: 24, maxLength: 24`.
 */
export function distinctText(seq: number, length: number): string {
  const base = TEXT_ALPHABET.length;
  let remaining = seq;
  let encoded = '';
  do {
    encoded = TEXT_ALPHABET.charAt(remaining % base) + encoded;
    remaining = Math.floor(remaining / base);
  } while (remaining > 0);

  if (encoded.length >= length) return encoded.slice(-length);
  return TEXT_ALPHABET.charAt(0).repeat(length - encoded.length) + encoded;
}

/**
 * The rule a text answer breaks among `email` and `pattern`, if any.
 *
 * Read the way the interview's validators read them: each applies only to an
 * answer, so blank text is left to `required`; `email` asks what `z.email()`
 * asks; and each pattern is compiled as every reader compiles it
 * (`textPatternExpression`, in Unicode mode) and tested against the whole
 * answer, so an unanchored one matches anywhere in it.
 */
export function textFormatRuleBroken(
  value: string,
  constraints: Pick<VariableConstraints, 'email' | 'patterns'>,
): 'email' | 'pattern' | undefined {
  if (value.trim() === '') return undefined;
  if (constraints.email === true && !isEmailAddress(value)) return 'email';
  for (const source of constraints.patterns ?? []) {
    if (!compiled(source).test(value)) return 'pattern';
  }
  return undefined;
}

const compiledPatterns = new Map<string, RegExp>();
const compiled = (source: string): RegExp => {
  let expression = compiledPatterns.get(source);
  if (expression === undefined) {
    expression = textPatternExpression(source);
    compiledPatterns.set(source, expression);
  }
  return expression;
};

/**
 * How a variable with an `email` or `pattern` rule is drawn: from a space of
 * `count` candidates that `valueAt` walks in order. An email address is drawn
 * at one length, as other text is; a pattern at every length it can match
 * within the length rules, the length nearest the one other text is drawn at
 * first.
 *
 * Every value `valueAt` returns satisfies the variable's text rules. A
 * candidate that does not (a pattern with a lookahead, a backreference or an
 * anchor in the middle is read more loosely than the interview reads it, and
 * a pattern is placed in an address in more ways than give one) is passed
 * over. `count` is how many distinct values the candidates give: exact where
 * there are few candidates, and estimated from the share of the first ones
 * that are values where there are many. Indices walked in order from 0, as a
 * unique draw walks them, give distinct values (`SCAN_REACH`).
 */
export type TextFormatDraw =
  /**
   * The length rules permit no length: a minimum above the maximum, or a
   * maximum shorter than the shortest email address. No rule about the shape
   * of the answer is involved.
   */
  | { kind: 'noLength' }
  /** Lengths are permitted, but the draw found no value that meets every rule. */
  | { kind: 'unmatched' }
  | {
      kind: 'drawable';
      count: number;
      valueAt: (index: number) => string;
    };

/** The lengths a text value may be drawn at, as `valueSpace` reads them. */
export type TextDrawLengths = {
  /** The length a text value with no format is drawn at. */
  preferred: number;
  /** The longest text value generation materialises. */
  ceiling: number;
};

/** The length an email address is drawn at when nothing caps it. */
const EMAIL_DEFAULT_LENGTH = 24;

/**
 * The domains an address is drawn at. Reserved for documentation (RFC 2606)
 * where the length allows it; the shortest that leaves a one-character local
 * part where it does not.
 */
const EMAIL_DOMAINS = ['example.com', 'b.cd'] as const;

/**
 * How far past its preferred length a pattern's draw looks for a length the
 * pattern can match, and the longest length it reads a pattern at. Both keep
 * the counting below cheap; neither is a length a participant would type.
 */
const PATTERN_LENGTH_REACH = 64;
const PATTERN_PREFERRED_LIMIT = 64;
const PATTERN_LENGTH_LIMIT = 1024;

/**
 * How many candidates are tried before a draw gives up on finding a value,
 * and how many of a draw's first candidates are read to see what share of
 * them are values.
 */
const CANDIDATE_ATTEMPTS = 256;

/**
 * How many distinct values a draw finds, in order, for the indices walked
 * from 0 (`valueAt`), and how many candidates in a row it passes over before
 * it stops looking for the next one. An index past those is drawn from the
 * candidate at that index, or the next value after it.
 */
const SCAN_REACH = 1024;
const SCAN_MISSES = 4096;

const greatestCommonDivisor = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a, b];
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
};

/**
 * The step that walks the `count` strings of one length in an order that
 * jumps across them (`index * step`, wrapping): a step near the golden ratio
 * of `count` and sharing no factor with it, so that every string is reached
 * once and the first is the same as in the plain order. Strings next to each
 * other in the plain order differ only in their last characters, and a
 * pattern whose lookaheads ask for a capital letter and a digit anywhere in
 * the answer (`(?=.*[A-Z])(?=.*\d)`) can pass over hundreds of them in a
 * row; strings taken across the whole space differ in every character.
 */
const strideFor = (count: bigint): bigint => {
  if (count <= 2n) return 1n;
  // 2^64 divided by the golden ratio.
  let step = ((count * 0x9e3779b97f4a7c15n) >> 64n) | 1n;
  while (greatestCommonDivisor(step, count) !== 1n) step += 2n;
  return step;
};

const drawCache = new Map<string, TextFormatDraw>();
const DRAW_CACHE_LIMIT = 256;

/**
 * How a value satisfying the variable's `email` and `pattern` rules is drawn,
 * or `undefined` when it declares neither.
 */
export function textFormatDraw(
  constraints: VariableConstraints,
  lengths: TextDrawLengths,
): TextFormatDraw | undefined {
  const { email, patterns = [], minLength, maxLength } = constraints;
  if (email !== true && patterns.length === 0) return undefined;

  const key = JSON.stringify([
    email === true,
    patterns,
    minLength,
    maxLength,
    lengths,
  ]);
  const cached = drawCache.get(key);
  if (cached !== undefined) return cached;

  const draw = planDraw(constraints, lengths);
  if (drawCache.size >= DRAW_CACHE_LIMIT) drawCache.clear();
  drawCache.set(key, draw);
  return draw;
}

type Candidates = {
  count: bigint;
  candidateAt: (index: bigint) => string;
};

function planDraw(
  constraints: VariableConstraints,
  { preferred, ceiling }: TextDrawLengths,
): TextFormatDraw {
  const { email, patterns = [], minLength, maxLength } = constraints;
  const satisfies = (value: string): boolean =>
    value.length >= (minLength ?? 0) &&
    value.length <= (maxLength ?? ceiling) &&
    value.trim() !== '' &&
    textFormatRuleBroken(value, constraints) === undefined;

  const floor = Math.max(
    1,
    minLength ?? 0,
    email === true ? SHORTEST_EMAIL_ADDRESS.length : 0,
  );
  const top = Math.min(maxLength ?? ceiling, ceiling);
  if (floor > top) return { kind: 'noLength' };

  // A value is drawn from the strings of one rule (an address, or the
  // matches of one pattern) and must meet every other rule as well, so it
  // is drawn only at a length that every pattern can match. A pattern that
  // asks for ten digits joined to one that asks for any number of them
  // (`sameAs`) is drawn at ten, from either pattern.
  const fits = lengthsEveryPatternMatches(
    patterns,
    Math.min(top, PATTERN_LENGTH_LIMIT + PATTERN_LENGTH_REACH),
  );
  const options: Candidates[] = [];
  if (email === true) {
    const address = emailCandidates(floor, top, maxLength, preferred, fits);
    if (address !== undefined) options.push(address);
  }
  for (const pattern of patterns) {
    options.push(
      ...patternCandidates(
        pattern,
        floor,
        top,
        preferred,
        email === true,
        fits,
      ),
    );
  }

  const sampled = options.flatMap((option) => {
    const sample = sampleOf(option, satisfies);
    return sample === undefined ? [] : [{ option, ...sample }];
  });
  // The first option most of whose candidates are values; where none is,
  // the one that gives the most values.
  const chosen =
    sampled.find(({ values, tried }) => values * 2n >= tried) ??
    sampled.reduce<(typeof sampled)[number] | undefined>(
      (best, entry) =>
        best === undefined || entry.estimate > best.estimate ? entry : best,
      undefined,
    );
  if (chosen === undefined) return { kind: 'unmatched' };

  const { option, witness, estimate } = chosen;
  const found: string[] = [];
  const seen = new Set<string>();
  let scanned = 0n;
  const scan = (index: number): string | undefined => {
    let misses = 0;
    while (
      found.length <= index &&
      scanned < option.count &&
      misses < SCAN_MISSES
    ) {
      const candidate = option.candidateAt(scanned);
      scanned += 1n;
      if (!seen.has(candidate) && satisfies(candidate)) {
        seen.add(candidate);
        found.push(candidate);
        misses = 0;
      } else {
        misses += 1;
      }
    }
    return found[index];
  };

  return {
    kind: 'drawable',
    count:
      estimate > BigInt(Number.MAX_SAFE_INTEGER)
        ? Number.MAX_SAFE_INTEGER
        : Number(estimate),
    valueAt: (index) =>
      (index < SCAN_REACH ? scan(index) : undefined) ??
      firstSatisfying(option, BigInt(index) % option.count, satisfies) ??
      witness,
  };
}

/**
 * How many of the option's first candidates were read (`tried`), how many
 * distinct values they gave, the first of them, and how many distinct values
 * the whole option is estimated to give at that share; `undefined` where
 * none of them is a value.
 */
function sampleOf(
  { count, candidateAt }: Candidates,
  satisfies: (value: string) => boolean,
):
  | { tried: bigint; values: bigint; witness: string; estimate: bigint }
  | undefined {
  const most = BigInt(CANDIDATE_ATTEMPTS);
  const tried = count < most ? count : most;
  const values = new Set<string>();
  let witness: string | undefined;
  for (let index = 0n; index < tried; index++) {
    const candidate = candidateAt(index);
    if (values.has(candidate) || !satisfies(candidate)) continue;
    values.add(candidate);
    witness ??= candidate;
  }
  if (witness === undefined) return undefined;
  const share = BigInt(values.size);
  return { tried, values: share, witness, estimate: (count * share) / tried };
}

function firstSatisfying(
  { count, candidateAt }: Candidates,
  start: bigint,
  satisfies: (value: string) => boolean,
): string | undefined {
  const most = BigInt(CANDIDATE_ATTEMPTS);
  const attempts = count < most ? count : most;
  for (let offset = 0n; offset < attempts; offset++) {
    const candidate = candidateAt((start + offset) % count);
    if (satisfies(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Addresses of one length, told apart by their local part, which is written
 * in the distinct-text alphabet: `0a3k@example.com`.
 */
function emailCandidates(
  floor: number,
  top: number,
  maxLength: number | undefined,
  preferred: number,
  fits: (length: number) => boolean,
): Candidates | undefined {
  const wanted = maxLength === undefined ? EMAIL_DEFAULT_LENGTH : preferred;
  const length = nearestFitting(
    Math.min(top, Math.max(floor, wanted)),
    floor,
    top,
    fits,
  );
  if (length === undefined) return undefined;
  const domain = EMAIL_DOMAINS.find(
    (candidate) => length - 1 - candidate.length >= 1,
  );
  if (domain === undefined) return undefined;

  const localLength = length - 1 - domain.length;
  return {
    count: BigInt(TEXT_ALPHABET.length) ** BigInt(localLength),
    candidateAt: (index) =>
      `${distinctText(Number(index), localLength)}@${domain}`,
  };
}

/**
 * Strings that the pattern's regular expression matches, the length closest
 * to the one plain text is drawn at first, from the shortest length the
 * pattern can match: a pattern that asks for a long answer ("at least 50
 * words") is drawn at the length it asks for, not refused for want of one
 * near the length of plain text.
 *
 * The expression is tested against the whole answer and matches anywhere in
 * it unless it is anchored. An expression open at its end is drawn as its
 * match followed by filler, and one open only at its start as filler followed
 * by its match, so that a pattern matching only short strings still reaches
 * the length plain text is drawn at; the match alone comes after, for an
 * expression whose anchors this reading mistook.
 *
 * Where the answer must also be an email address (`email`), the match is
 * first drawn inside an address. A match that has no "@" is drawn after an
 * address's local part and "@" (and a domain label, with or without a dot)
 * where the expression is open at its start, as a rule on the domain such as
 * `\.edu$` asks; and before "@" and a domain where it is open at its end, as
 * a rule on the local part does. A match that has the "@" is drawn as the
 * middle of the address: after more of the local part where the expression
 * is open at its start, and before a domain where it is open at its end, as
 * `^s\d{7}@` asks. An expression whose match may or may not have the "@"
 * (`.edu$`, whose `.` may be one) is drawn both ways.
 */
function patternCandidates(
  source: string,
  floor: number,
  top: number,
  preferred: number,
  email: boolean,
  fits: (length: number) => boolean,
): Candidates[] {
  if (floor > PATTERN_LENGTH_LIMIT) return [];
  const parsed = parsePattern(source);
  if (parsed === undefined) return [];

  const filler = word(TEXT_ALPHABET.split(''), 0);
  const { openAtStart, openAtEnd } = openEnds(source);
  const inAddress: Pattern[] = [];
  if (email) {
    const part = word(TEXT_ALPHABET.split(''), 1);
    const at: Pattern = { kind: 'chars', chars: ['@'] };
    const dot: Pattern = { kind: 'chars', chars: ['.'] };
    const domain = seq(part, dot, word(LOWER, 2));
    if (canProduce(parsed, '@')) {
      inAddress.push(
        seq(openAtStart ? filler : EMPTY, parsed, openAtEnd ? domain : EMPTY),
      );
    }
    if (!mustProduce(parsed, '@')) {
      if (openAtStart) {
        inAddress.push(
          seq(part, at, parsed),
          seq(part, at, part, parsed),
          seq(part, at, part, dot, parsed),
        );
      }
      if (openAtEnd) inAddress.push(seq(parsed, at, domain));
    }
  }
  const shapes: Pattern[] = [
    ...inAddress,
    ...(openAtEnd ? [seq(parsed, filler)] : []),
    ...(openAtStart && !openAtEnd ? [seq(filler, parsed)] : []),
    parsed,
  ];

  return shapes.flatMap((shape): Candidates[] => {
    // The counting reads a backreference as empty, so an answer drawn from a
    // shape that has one can be longer than the length it is counted at.
    // Neither the Minimum length rule nor a pattern (`fits`) rules out a
    // length of such a shape: each answer is tested against them as it is
    // drawn. The shape is walked from the same length as any other, then at
    // the shorter lengths. The Maximum length rule still limits the walk, as
    // no answer is shorter than the length it is counted at.
    const countedAtItsLength = !hasBackreference(shape);
    const shapeFits = countedAtItsLength ? fits : () => true;
    const shortest = shortestMatch(shape);
    const start = nearestFitting(
      Math.max(floor, shortest),
      Math.max(floor, shortest),
      Math.min(top, PATTERN_LENGTH_LIMIT),
      shapeFits,
      'up',
    );
    if (start === undefined) return [];
    const wanted = Math.max(
      start,
      Math.min(preferred, PATTERN_PREFERRED_LIMIT),
    );
    const limit = Math.min(top, wanted + PATTERN_LENGTH_REACH);
    // Longest first up to the preferred length, then longer.
    const lengths: number[] = [];
    for (let length = Math.min(wanted, limit); length >= start; length--) {
      lengths.push(length);
    }
    for (let length = wanted + 1; length <= limit; length++) {
      lengths.push(length);
    }
    if (!countedAtItsLength) {
      for (let length = start - 1; length >= shortest; length--) {
        lengths.push(length);
      }
    }

    const counter = new PatternCounter(limit);
    const counts = counter.counts(shape);
    const byLength = lengths.flatMap((length) => {
      const count = shapeFits(length) ? (counts[length] ?? 0n) : 0n;
      return count === 0n ? [] : [{ length, count }];
    });
    const count = byLength.reduce((total, entry) => total + entry.count, 0n);
    if (count === 0n) return [];
    const strides = byLength.map((entry) => strideFor(entry.count));
    return [
      {
        count,
        candidateAt: (index) => {
          let remaining = index;
          for (const [at, entry] of byLength.entries()) {
            if (remaining < entry.count) {
              const stride = strides[at] ?? 1n;
              return counter.draw(
                shape,
                entry.length,
                (remaining * stride) % entry.count,
              );
            }
            remaining -= entry.count;
          }
          return '';
        },
      },
    ];
  });
}

/**
 * Whether the expression matches anywhere in the answer at its start and at
 * its end, read from its anchors: one that does not begin with `^` is open
 * at its start, and one that does not end with an unescaped `$` is open at
 * its end.
 */
function openEnds(
  source: string,
): Readonly<{ openAtStart: boolean; openAtEnd: boolean }> {
  return {
    openAtStart: !source.startsWith('^'),
    openAtEnd: !/(^|[^\\])(\\\\)*\$$/.test(source),
  };
}

/**
 * The length from `from` that `fits`, between `low` and `high`: `from`
 * itself, or the closest one to it, the shorter first; with `'up'`, only
 * lengths from `from` upwards. Undefined where none does.
 */
function nearestFitting(
  from: number,
  low: number,
  high: number,
  fits: (length: number) => boolean,
  direction: 'both' | 'up' = 'both',
): number | undefined {
  for (
    let offset = 0;
    from - offset >= low || from + offset <= high;
    offset++
  ) {
    const shorter = from - offset;
    if (direction === 'both' && shorter >= low && shorter <= high) {
      if (fits(shorter)) return shorter;
    }
    const longer = from + offset;
    if (offset > 0 || direction === 'up') {
      if (longer >= low && longer <= high && fits(longer)) return longer;
    }
  }
  return undefined;
}

/**
 * Whether an answer of a given length can match every pattern, as far as
 * `limit`; a length past `limit` is taken to fit, since no pattern is drawn
 * that long. Each pattern is read as it is tested, against the whole answer
 * (`openEnds`), so an expression open at an end matches any longer answer
 * as well, and its lookaheads at the start limit the length of the answer
 * (`leadingLookaheadLengths`). A pattern that cannot be read rules out no
 * length. A pattern that has a backreference, whose length the counting does
 * not follow, rules out lengths only by those lookaheads, which read the
 * whole answer whatever the rest of the expression has; and a shape with a
 * backreference is not drawn at the lengths that this allows, since the
 * length it is counted at is not the length of its answers
 * (`patternCandidates`).
 */
function lengthsEveryPatternMatches(
  patterns: readonly string[],
  limit: number,
): (length: number) => boolean {
  const masks: bigint[] = [];
  for (const source of patterns) {
    const parsed = parsePattern(source);
    if (parsed === undefined) continue;
    masks.push(...leadingLookaheadLengths(source, parsed, limit));
    const lengths = producibleLengths(parsed, limit);
    if (lengths === undefined) continue;
    const { openAtStart, openAtEnd } = openEnds(source);
    if (!openAtStart && !openAtEnd) {
      masks.push(lengths);
      continue;
    }
    // Open at an end: any answer at least as long as some match.
    const shortest = lowestBit(lengths);
    masks.push(
      shortest === undefined
        ? 0n
        : lengthMask(limit) & ~((1n << BigInt(shortest)) - 1n),
    );
  }
  if (masks.length === 0) return () => true;
  const every = masks.reduce((all, mask) => all & mask);
  return (length) =>
    length > limit || length < 0 || ((every >> BigInt(length)) & 1n) === 1n;
}

/**
 * The lengths of answer, as bits from 0 to `limit`, that each lookahead at
 * the start of an anchored expression allows: the usual way to limit the
 * length of an answer within the expression, as in `^(?=.{3,10}$)\w+$` (3 to
 * 10 characters) or `^(?!.{9})[A-Z0-9]+$` (fewer than 9). The reading of the
 * expression itself takes a lookahead to match nothing (`PatternReader`), so
 * without these the draw would walk lengths that the expression refuses.
 *
 * A lookahead `(?=X)` asks the answer to start with a match of `X`: where
 * `X` ends with `$`, the whole answer matches it, and its lengths are those
 * of `X`; otherwise the answer is at least as long as the shortest match. A
 * lookahead `(?!X)` rules out a length only where every answer of that
 * length starts with a match of `X`, which is true of a run of any
 * characters, such as `.{9}`; any other `X` can be avoided at any length, and
 * rules out none.
 *
 * These rule out no length: a lookahead that cannot be read, one whose body
 * has a backreference, one that is repeated, one after the start of the
 * expression, every lookahead of an expression that has an alternative at
 * its top (`^(?=.{3}$)a|b`, whose lookahead asks nothing of an answer that
 * matches `b`), and every lookahead of an expression that can match a
 * character outside the Basic Multilingual Plane, which the lookahead counts
 * as one character and the length of the answer as two. Every candidate is
 * still tested against the real expression.
 */
function leadingLookaheadLengths(
  source: string,
  expression: Pattern,
  limit: number,
): bigint[] {
  if (!source.startsWith('^') || producesPairs(expression)) return [];
  const chars = Array.from(source);
  const { groups, alternative } = topLevelOf(chars);
  if (alternative) return [];

  const masks: bigint[] = [];
  let at = 1;
  for (const { open, close } of groups) {
    if (open !== at) break;
    const kind = chars.slice(open + 1, open + 3).join('');
    if (kind !== '?=' && kind !== '?!') break;
    if (/^[*+?{]/.test(chars[close + 1] ?? '')) break;
    at = close + 1;
    const bodyChars = chars.slice(open + 3, close);
    const body = bodyChars.join('');
    const parsed = parsePattern(body);
    if (parsed === undefined) continue;
    const lengths = producibleLengths(parsed, limit);
    if (lengths === undefined) continue;
    const shortest = lowestBit(lengths);
    // The lengths from the shortest match up, or none where it has none.
    const fromShortest =
      shortest === undefined
        ? 0n
        : lengthMask(limit) & ~((1n << BigInt(shortest)) - 1n);
    const wholeAnswer =
      !openEnds(body).openAtEnd && !topLevelOf(bodyChars).alternative;
    const starts = wholeAnswer ? lengths : fromShortest;
    if (kind === '?=') {
      masks.push(starts);
    } else if (matchesAnyCharacters(parsed)) {
      masks.push(lengthMask(limit) & ~starts);
    }
  }
  return masks;
}

/**
 * The groups that open outside every other group, where each opens and
 * closes, and whether there is an alternative (`|`) outside every group.
 * Escapes and square brackets are passed over. Every group of an expression
 * that leaves a group open is left out.
 */
function topLevelOf(chars: readonly string[]): {
  groups: { open: number; close: number }[];
  alternative: boolean;
} {
  const groups: { open: number; close: number }[] = [];
  const opened: number[] = [];
  let alternative = false;
  for (let at = 0; at < chars.length; at++) {
    const char = chars[at];
    if (char === '\\') {
      at++;
    } else if (char === '[') {
      at++;
      while (at < chars.length && chars[at] !== ']') {
        if (chars[at] === '\\') at++;
        at++;
      }
    } else if (char === '(') {
      opened.push(at);
    } else if (char === ')') {
      const open = opened.pop();
      if (open !== undefined && opened.length === 0) {
        groups.push({ open, close: at });
      }
    } else if (char === '|' && opened.length === 0) {
      alternative = true;
    }
  }
  return { groups: opened.length > 0 ? [] : groups, alternative };
}

/**
 * Whether every string that `pattern` can be as long as is one of its
 * matches: a run of `.` (which matches every character that an answer is
 * drawn from), repeated or in sequence.
 */
function matchesAnyCharacters(pattern: Pattern): boolean {
  if (pattern.kind === 'empty') return true;
  if (pattern.kind === 'chars') return pattern.chars === PRINTABLE;
  if (pattern.kind === 'repeat' || pattern.kind === 'group') {
    return matchesAnyCharacters(pattern.item);
  }
  if (pattern.kind === 'seq') return pattern.items.every(matchesAnyCharacters);
  return false;
}

/**
 * Whether `pattern` can produce a character outside the Basic Multilingual
 * Plane, which is two UTF-16 code units long.
 */
function producesPairs(pattern: Pattern): boolean {
  if (pattern.kind === 'chars')
    return charsOfLength(pattern.chars, 2).length > 0;
  if (pattern.kind === 'repeat' || pattern.kind === 'group') {
    return producesPairs(pattern.item);
  }
  if (pattern.kind === 'seq') return pattern.items.some(producesPairs);
  if (pattern.kind === 'alt') return pattern.options.some(producesPairs);
  return false;
}

/** The lengths from 0 to `limit`, as bits of one number. */
const lengthMask = (limit: number): bigint => (1n << BigInt(limit + 1)) - 1n;

/** The shortest length in `lengths`, if it has one. */
function lowestBit(lengths: bigint): number | undefined {
  if (lengths === 0n) return undefined;
  let at = 0;
  while (((lengths >> BigInt(at)) & 1n) === 0n) at++;
  return at;
}

/**
 * The lengths of answer that are `a` followed by `b`, as far as `limit`:
 * bit `n` is set where some length in `a` and some length in `b` add up to
 * `n`.
 */
function followedBy(a: bigint, b: bigint, limit: number): bigint {
  const mask = lengthMask(limit);
  let result = 0n;
  let rest = b;
  for (let shift = 0n; rest !== 0n; shift++, rest >>= 1n) {
    if ((rest & 1n) === 1n) result |= (a << shift) & mask;
  }
  return result;
}

/** `lengths` followed by itself `times` times in all (`times` of 0 is 0). */
function repeated(lengths: bigint, times: number, limit: number): bigint {
  let result = 1n;
  let square = lengths;
  let left = times;
  while (left > 0) {
    if (left % 2 === 1) result = followedBy(result, square, limit);
    left = Math.floor(left / 2);
    if (left > 0) square = followedBy(square, square, limit);
  }
  return result;
}

/**
 * The lengths, as bits from 0 to `limit`, of the strings that the pattern
 * produces, as `PatternCounter` reads it (a character is one or two UTF-16
 * code units long); undefined where the pattern has a backreference, which
 * the counting reads as empty.
 */
function producibleLengths(
  pattern: Pattern,
  limit: number,
): bigint | undefined {
  if (pattern.kind === 'backreference') return undefined;
  if (pattern.kind === 'empty') return 1n;
  if (pattern.kind === 'group') return producibleLengths(pattern.item, limit);
  if (pattern.kind === 'chars') {
    let lengths = 0n;
    for (const length of [1, 2]) {
      if (length <= limit && charsOfLength(pattern.chars, length).length > 0) {
        lengths |= 1n << BigInt(length);
      }
    }
    return lengths;
  }
  if (pattern.kind === 'alt') {
    let lengths = 0n;
    for (const option of pattern.options) {
      const optionLengths = producibleLengths(option, limit);
      if (optionLengths === undefined) return undefined;
      lengths |= optionLengths;
    }
    return lengths;
  }
  if (pattern.kind === 'seq') {
    let lengths = 1n;
    for (const item of pattern.items) {
      const itemLengths = producibleLengths(item, limit);
      if (itemLengths === undefined) return undefined;
      lengths = followedBy(lengths, itemLengths, limit);
    }
    return lengths;
  }
  const item = producibleLengths(pattern.item, limit);
  if (item === undefined) return undefined;
  // Past `limit` copies that are not empty, every length up to `limit` that
  // more copies give is already given.
  const extra = Math.min(pattern.max - pattern.min, limit);
  return followedBy(
    repeated(item, Math.min(pattern.min, limit + 1), limit),
    repeated(item | 1n, extra, limit),
    limit,
  );
}

/** A run of at least `min` of `chars`, as many as the length allows. */
const word = (chars: readonly string[], min: number): Pattern => ({
  kind: 'repeat',
  item: { kind: 'chars', chars },
  min,
  max: Infinity,
});

const seq = (...items: Pattern[]): Pattern => ({ kind: 'seq', items });

/** Whether some string that `pattern` produces contains `char`. */
function canProduce(pattern: Pattern, char: string): boolean {
  if (pattern.kind === 'chars') return pattern.chars.includes(char);
  if (pattern.kind === 'seq') {
    return pattern.items.some((item) => canProduce(item, char));
  }
  if (pattern.kind === 'alt') {
    return pattern.options.some((option) => canProduce(option, char));
  }
  if (pattern.kind === 'repeat') {
    return pattern.max > 0 && canProduce(pattern.item, char);
  }
  if (pattern.kind === 'group') return canProduce(pattern.item, char);
  // An empty part produces nothing, and a backreference repeats its group,
  // which is read on its own.
  return false;
}

/** Whether every string that `pattern` produces contains `char`. */
function mustProduce(pattern: Pattern, char: string): boolean {
  if (pattern.kind === 'chars') {
    return pattern.chars.length === 1 && pattern.chars[0] === char;
  }
  if (pattern.kind === 'seq') {
    return pattern.items.some((item) => mustProduce(item, char));
  }
  if (pattern.kind === 'alt') {
    return pattern.options.every((option) => mustProduce(option, char));
  }
  if (pattern.kind === 'repeat') {
    return pattern.min > 0 && mustProduce(pattern.item, char);
  }
  if (pattern.kind === 'group') return mustProduce(pattern.item, char);
  return false;
}

/** Whether `pattern` has a backreference. */
function hasBackreference(pattern: Pattern): boolean {
  if (pattern.kind === 'backreference') return true;
  if (pattern.kind === 'seq') return pattern.items.some(hasBackreference);
  if (pattern.kind === 'alt') return pattern.options.some(hasBackreference);
  if (pattern.kind === 'repeat' || pattern.kind === 'group') {
    return hasBackreference(pattern.item);
  }
  return false;
}

/**
 * The fewest characters a string that `pattern` produces can have, or
 * `Infinity` where it produces none (an empty character class). A
 * backreference is counted as empty, as the counting below reads it.
 */
function shortestMatch(pattern: Pattern): number {
  if (pattern.kind === 'empty' || pattern.kind === 'backreference') return 0;
  if (pattern.kind === 'chars') {
    return Math.min(...pattern.chars.map((char) => char.length));
  }
  if (pattern.kind === 'group') return shortestMatch(pattern.item);
  if (pattern.kind === 'seq') {
    return pattern.items.reduce(
      (total, item) => total + shortestMatch(item),
      0,
    );
  }
  if (pattern.kind === 'alt') {
    return Math.min(...pattern.options.map(shortestMatch));
  }
  return pattern.min === 0 ? 0 : pattern.min * shortestMatch(pattern.item);
}

// ---------------------------------------------------------------------------
// Reading a regular expression
// ---------------------------------------------------------------------------

/**
 * The part of a regular expression that decides which strings it matches:
 * characters, sequences, alternatives, repetition and capturing groups.
 * Assertions (anchors, word boundaries, lookarounds) match no characters
 * here, and a backreference repeats what its group captured without being
 * counted, which reads them more loosely than the interview does; every
 * candidate is tested against the real expression before it is used.
 */
type Pattern =
  | { kind: 'chars'; chars: readonly string[] }
  | { kind: 'empty' }
  | { kind: 'seq'; items: readonly Pattern[] }
  | { kind: 'alt'; options: readonly Pattern[] }
  | { kind: 'repeat'; item: Pattern; min: number; max: number }
  | { kind: 'group'; index: number; item: Pattern }
  | { kind: 'backreference'; group: number | string };

/** The characters from code point `from` to `to`, both included. */
const range = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, offset) =>
    String.fromCodePoint(from + offset),
  );

const LOWER = range(97, 122);
const DIGITS = range(48, 57);
const UPPER = range(65, 90);
/**
 * Printable ASCII other than the space, letters first so that the earliest
 * candidates read as words. A dot and a negated class draw from these.
 */
const PRINTABLE = [
  ...LOWER,
  ...DIGITS,
  ...UPPER,
  ...range(33, 126).filter((char) => !/[a-zA-Z0-9]/.test(char) && char !== ' '),
];
const WORD = [...LOWER, ...DIGITS, ...UPPER, '_'];
const WORD_SET = new Set(WORD);
const DIGIT_SET = new Set(DIGITS);

/**
 * How many characters of a class range are listed: a wider range keeps its
 * printable members and the first characters of the range, up to this many.
 */
const CLASS_RANGE_LIMIT = 512;

const EMPTY: Pattern = { kind: 'empty' };

const parsedPatterns = new Map<string, Pattern | undefined>();

function parsePattern(source: string): Pattern | undefined {
  if (parsedPatterns.has(source)) return parsedPatterns.get(source);
  let parsed: Pattern | undefined;
  try {
    parsed = new PatternReader(source).read();
  } catch {
    parsed = undefined;
  }
  parsedPatterns.set(source, parsed);
  return parsed;
}

/**
 * Reads the expression one character at a time, as Unicode mode reads it: a
 * character outside the Basic Multilingual Plane (`😀`, or `\u{1F600}`) is
 * one character, not two halves of one.
 */
class PatternReader {
  private position = 0;
  private groups = 0;
  private readonly named = new Map<string, number>();
  private readonly chars: readonly string[];

  constructor(source: string) {
    this.chars = Array.from(source);
  }

  read(): Pattern {
    const pattern = this.alternation();
    if (this.position !== this.chars.length) {
      throw new Error(`Unexpected "${this.peek()}"`);
    }
    return this.resolveNames(pattern);
  }

  /** Named backreferences, read as the number of the group they name. */
  private resolveNames(pattern: Pattern): Pattern {
    if (pattern.kind === 'backreference') {
      return typeof pattern.group === 'string'
        ? { kind: 'backreference', group: this.named.get(pattern.group) ?? 0 }
        : pattern;
    }
    if (pattern.kind === 'seq') {
      return {
        kind: 'seq',
        items: pattern.items.map((item) => this.resolveNames(item)),
      };
    }
    if (pattern.kind === 'alt') {
      return {
        kind: 'alt',
        options: pattern.options.map((option) => this.resolveNames(option)),
      };
    }
    if (pattern.kind === 'repeat' || pattern.kind === 'group') {
      return { ...pattern, item: this.resolveNames(pattern.item) };
    }
    return pattern;
  }

  private peek(offset = 0): string {
    return this.chars[this.position + offset] ?? '';
  }

  private next(): string {
    const char = this.peek();
    this.position += 1;
    return char;
  }

  /** What is left of the expression, from the next character. */
  private rest(): string {
    return this.chars.slice(this.position).join('');
  }

  private startsWith(text: string): boolean {
    return this.rest().startsWith(text);
  }

  /** Moves past `text`, which the rest of the expression starts with. */
  private skip(text: string) {
    this.position += Array.from(text).length;
  }

  /** The text from the next character up to `char`, or `undefined`. */
  private textBefore(char: string, from = 0): string | undefined {
    const end = this.chars.indexOf(char, this.position + from);
    return end === -1
      ? undefined
      : this.chars.slice(this.position + from, end).join('');
  }

  private alternation(): Pattern {
    const options = [this.sequence()];
    while (this.peek() === '|') {
      this.next();
      options.push(this.sequence());
    }
    return options.length === 1 && options[0] !== undefined
      ? options[0]
      : { kind: 'alt', options };
  }

  private sequence(): Pattern {
    const items: Pattern[] = [];
    while (
      this.position < this.chars.length &&
      this.peek() !== '|' &&
      this.peek() !== ')'
    ) {
      items.push(this.quantified());
    }
    return { kind: 'seq', items };
  }

  private quantified(): Pattern {
    const item = this.atom();
    const bounds = this.quantifier();
    if (bounds === undefined) return item;
    // A lazy quantifier matches the same strings as a greedy one.
    if (this.peek() === '?') this.next();
    return { kind: 'repeat', item, ...bounds };
  }

  private quantifier(): { min: number; max: number } | undefined {
    const char = this.peek();
    if (char === '*') {
      this.next();
      return { min: 0, max: Infinity };
    }
    if (char === '+') {
      this.next();
      return { min: 1, max: Infinity };
    }
    if (char === '?') {
      this.next();
      return { min: 0, max: 1 };
    }
    if (char === '{') {
      const match = /^\{(\d+)(,(\d*))?\}/.exec(this.rest());
      if (match === null) return undefined;
      this.skip(match[0]);
      const min = Number(match[1]);
      const max =
        match[2] === undefined
          ? min
          : match[3] === undefined || match[3] === ''
            ? Infinity
            : Number(match[3]);
      return { min, max };
    }
    return undefined;
  }

  private atom(): Pattern {
    const char = this.next();
    switch (char) {
      case '^':
      case '$':
        return EMPTY;
      case '.':
        return { kind: 'chars', chars: PRINTABLE };
      case '(':
        return this.group();
      case '[':
        return { kind: 'chars', chars: this.characterClass() };
      case '\\':
        return this.escape();
      default:
        return { kind: 'chars', chars: [char] };
    }
  }

  private group(): Pattern {
    let assertion = false;
    let capture: number | undefined;
    if (this.startsWith('?:')) {
      this.position += 2;
    } else if (this.startsWith('?=') || this.startsWith('?!')) {
      this.position += 2;
      assertion = true;
    } else if (this.startsWith('?<=') || this.startsWith('?<!')) {
      this.position += 3;
      assertion = true;
    } else {
      this.groups += 1;
      capture = this.groups;
      if (this.startsWith('?<')) {
        const name = this.textBefore('>', 2);
        if (name === undefined) throw new Error('Unterminated group name');
        this.named.set(name, capture);
        this.skip(`?<${name}>`);
      }
    }
    const inner = this.alternation();
    if (this.next() !== ')') throw new Error('Unterminated group');
    if (assertion) return EMPTY;
    return capture === undefined
      ? inner
      : { kind: 'group', index: capture, item: inner };
  }

  private escape(): Pattern {
    const char = this.peek();
    if (char === 'b' || char === 'B') {
      this.next();
      return EMPTY;
    }
    if (/[1-9]/.test(char)) {
      let digits = '';
      while (/\d/.test(this.peek())) digits += this.next();
      return { kind: 'backreference', group: Number(digits) };
    }
    if (char === 'k' && this.peek(1) === '<') {
      const name = this.textBefore('>', 2);
      if (name !== undefined) {
        this.skip(`k<${name}>`);
        return { kind: 'backreference', group: name };
      }
    }
    return { kind: 'chars', chars: this.escapedChars(false) };
  }

  /** The characters an escape outside a group reference stands for. */
  private escapedChars(inClass: boolean): string[] {
    const char = this.next();
    switch (char) {
      case 'd':
        return DIGITS;
      case 'D':
        return PRINTABLE.filter((member) => !DIGIT_SET.has(member));
      case 'w':
        return WORD;
      case 'W':
        return PRINTABLE.filter((member) => !WORD_SET.has(member));
      case 's':
        return [' '];
      case 'S':
        return PRINTABLE;
      case 'b':
        return inClass ? ['\b'] : [];
      case 't':
        return ['\t'];
      case 'n':
        return ['\n'];
      case 'r':
        return ['\r'];
      case 'v':
        return ['\v'];
      case 'f':
        return ['\f'];
      case '0':
        return ['\0'];
      case 'c': {
        const letter = this.peek();
        if (/[a-zA-Z]/.test(letter)) {
          this.next();
          return [String.fromCharCode(letter.charCodeAt(0) % 32)];
        }
        return ['\\'];
      }
      case 'x': {
        const hex = /^[0-9a-fA-F]{2}/.exec(this.rest());
        if (hex === null) return ['x'];
        this.skip(hex[0]);
        return [String.fromCharCode(Number.parseInt(hex[0], 16))];
      }
      case 'p':
      case 'P': {
        // A Unicode property (`\p{L}`, a letter in any script), read in
        // the Unicode mode that the expression is compiled in.
        const name = /^\{([^}]+)\}/.exec(this.rest());
        if (name === null) return [char];
        this.skip(name[0]);
        return unicodePropertyChars(name[1] ?? '', char === 'P');
      }
      case 'u': {
        const point = /^\{([0-9a-fA-F]+)\}/.exec(this.rest());
        if (point !== null) {
          this.skip(point[0]);
          return [String.fromCodePoint(Number.parseInt(point[1] ?? '', 16))];
        }
        // A pair of surrogates written as two escapes is one character.
        const hex = /^([0-9a-fA-F]{4})(\\u(d[c-f][0-9a-f]{2}))?/i.exec(
          this.rest(),
        );
        if (hex === null) return ['u'];
        const high = Number.parseInt(hex[1] ?? '', 16);
        if (hex[3] !== undefined && high >= 0xd800 && high <= 0xdbff) {
          this.skip(hex[0]);
          return [String.fromCharCode(high, Number.parseInt(hex[3], 16))];
        }
        this.skip(hex[1] ?? '');
        return [String.fromCharCode(high)];
      }
      case '':
        throw new Error('Trailing backslash');
      default:
        return [char];
    }
  }

  /** The characters a `[…]` class matches, after its opening bracket. */
  private characterClass(): string[] {
    const opening = this.position;
    const negated = this.peek() === '^';
    if (negated) this.next();

    const members: string[] = [];
    const add = (chars: readonly string[]) => {
      for (const char of chars) {
        if (!members.includes(char)) members.push(char);
      }
    };

    while (this.peek() !== ']') {
      if (this.position >= this.chars.length) {
        throw new Error('Unterminated class');
      }
      const start = this.classAtom();
      if (
        start.length === 1 &&
        this.peek() === '-' &&
        this.peek(1) !== ']' &&
        this.peek(1) !== ''
      ) {
        this.next();
        const end = this.classAtom();
        const [from] = start;
        const [to] = end;
        const first = from?.codePointAt(0);
        const last = to?.codePointAt(0);
        if (end.length === 1 && first !== undefined && last !== undefined) {
          add(classRange(first, last));
        } else {
          add([...start, '-', ...end]);
        }
        continue;
      }
      add(start);
    }
    this.next();

    if (!negated) return members;
    // The characters it matches are found by the class itself: a wide range
    // inside it is listed only in part above.
    const negatedClass = new RegExp(
      `^[${this.chars.slice(opening, this.position - 1).join('')}]$`,
      'u',
    );
    return membersMatching((char) => negatedClass.test(char), PRINTABLE);
  }

  private classAtom(): string[] {
    const char = this.next();
    return char === '\\' ? this.escapedChars(true) : [char];
  }
}

/**
 * Characters to draw a Unicode property from first: printable ASCII, then
 * letters of the Latin, Greek, Cyrillic, Arabic, Devanagari and Han scripts,
 * so that a property such as `\p{L}` draws familiar letters.
 */
const UNICODE_SAMPLES = [
  ...PRINTABLE,
  ...range(0xc0, 0xff).filter((char) => char !== '×' && char !== '÷'),
  ...range(0x391, 0x3a9),
  ...range(0x3b1, 0x3c9),
  ...range(0x410, 0x44f),
  ...range(0x627, 0x64a),
  ...range(0x905, 0x939),
  ...range(0x4e00, 0x4e3f),
];

/**
 * The characters that the property `name` matches (`\p{name}`), or that it
 * does not (`\P{name}`). Throws, as the expression would not compile, where
 * `name` is no property.
 */
function unicodePropertyChars(name: string, negated: boolean): string[] {
  const property = new RegExp(`^\\${negated ? 'P' : 'p'}{${name}}$`, 'u');
  return membersMatching((char) => property.test(char), UNICODE_SAMPLES);
}

/**
 * The characters that `matches` accepts among `samples`, then among
 * `UNICODE_SAMPLES`, or, where it accepts none of them, the first characters
 * of the whole of Unicode that it accepts, up to `CLASS_RANGE_LIMIT`, control
 * characters last: a class or property is drawn from characters it really
 * matches (`\p{Script=Hangul}`, `[^\x00-\x7F]`, `\p{Emoji_Presentation}`),
 * however far they are from the samples.
 */
function membersMatching(
  matches: (char: string) => boolean,
  samples: readonly string[],
): string[] {
  for (const tier of [samples, UNICODE_SAMPLES]) {
    const sampled = tier.filter(matches);
    if (sampled.length > 0) return sampled;
  }
  for (const controls of [false, true]) {
    const found: string[] = [];
    for (
      let point = 0;
      point <= 0x10ffff && found.length < CLASS_RANGE_LIMIT;
      point++
    ) {
      // Half of a surrogate pair is never a character on its own.
      if (point >= 0xd800 && point <= 0xdfff) continue;
      const char = String.fromCodePoint(point);
      if (CONTROL.test(char) === controls && matches(char)) found.push(char);
    }
    if (found.length > 0) return found;
  }
  return [];
}

const CONTROL = /^\p{Cc}$/u;

/**
 * The characters of a class range. A range too wide to list keeps the
 * printable characters inside it, then the characters at its start, which
 * are all part of what it matches: a range of Chinese characters
 * (`[\u4e00-\u9fff]`) has no printable members, and is drawn from its
 * first characters.
 */
function classRange(from: number, to: number): string[] {
  if (to - from <= CLASS_RANGE_LIMIT) return range(from, to);
  const printable = PRINTABLE.filter((char) => {
    const code = char.codePointAt(0) ?? -1;
    return code >= from && code <= to;
  });
  const listed = new Set(printable);
  const start = range(from, from + CLASS_RANGE_LIMIT - 1).filter(
    (char) => !listed.has(char),
  );
  return [...printable, ...start].slice(0, CLASS_RANGE_LIMIT);
}

// ---------------------------------------------------------------------------
// Counting and walking the strings a pattern matches
// ---------------------------------------------------------------------------

const charsByLength = new WeakMap<readonly string[], string[][]>();

/** The characters of `chars` that are `length` UTF-16 code units long. */
function charsOfLength(chars: readonly string[], length: number): string[] {
  let byLength = charsByLength.get(chars);
  if (byLength === undefined) {
    byLength = [];
    for (const char of chars) {
      (byLength[char.length] ??= []).push(char);
    }
    charsByLength.set(chars, byLength);
  }
  return byLength[length] ?? [];
}

/**
 * How many ways a pattern can produce a string of each length up to `limit`,
 * and the string produced in each of those ways. A length is counted as the
 * interview counts it, in UTF-16 code units, so a character outside the Basic
 * Multilingual Plane (`😀`) is two long.
 *
 * A repetition counts its required copies, then any number of further copies
 * that are not empty, so a repeated part that can match nothing does not
 * count one string an unbounded number of times.
 */
class PatternCounter {
  private readonly memo = new Map<Pattern, bigint[]>();
  private readonly suffixes = new Map<Pattern, bigint[][]>();
  private readonly powers = new Map<Pattern, Map<number, bigint[]>>();
  private readonly terms = new Map<Pattern, bigint[][]>();
  private readonly captures = new Map<number, string>();

  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  counts(pattern: Pattern): bigint[] {
    const known = this.memo.get(pattern);
    if (known !== undefined) return known;
    const result = this.compute(pattern);
    this.memo.set(pattern, result);
    return result;
  }

  /**
   * The `index`th string of `length` that the pattern produces, with each
   * backreference repeating what its group produced before it.
   */
  draw(pattern: Pattern, length: number, index: bigint): string {
    this.captures.clear();
    return this.unrank(pattern, length, index);
  }

  private unrank(pattern: Pattern, length: number, index: bigint): string {
    if (pattern.kind === 'empty') return '';
    if (pattern.kind === 'backreference') {
      return this.captures.get(Number(pattern.group)) ?? '';
    }
    if (pattern.kind === 'group') {
      const captured = this.unrank(pattern.item, length, index);
      this.captures.set(pattern.index, captured);
      return captured;
    }
    if (pattern.kind === 'chars') {
      return charsOfLength(pattern.chars, length)[Number(index)] ?? '';
    }
    if (pattern.kind === 'seq') {
      return this.unrankSequence(pattern, 0, length, index);
    }
    if (pattern.kind === 'alt') {
      let remaining = index;
      for (const option of pattern.options) {
        const count = this.counts(option)[length] ?? 0n;
        if (remaining < count) return this.unrank(option, length, remaining);
        remaining -= count;
      }
      return '';
    }

    // A repetition: its required copies, then `extra` copies that are not
    // empty.
    this.counts(pattern);
    const terms = this.terms.get(pattern) ?? [];
    let remaining = index;
    for (const [extra, term] of terms.entries()) {
      const count = term[length] ?? 0n;
      if (remaining < count) {
        return this.split(
          this.power(pattern.item, pattern.min, false),
          this.power(pattern.item, extra, true),
          length,
          remaining,
          (part, at) =>
            this.unrankCopies(pattern.item, pattern.min, false, part, at),
          (part, at) => this.unrankCopies(pattern.item, extra, true, part, at),
        );
      }
      remaining -= count;
    }
    return '';
  }

  private compute(pattern: Pattern): bigint[] {
    if (pattern.kind === 'empty' || pattern.kind === 'backreference') {
      return this.unit();
    }
    if (pattern.kind === 'group') return this.counts(pattern.item);
    if (pattern.kind === 'chars') {
      const vector = this.zero();
      for (const length of [1, 2]) {
        if (length <= this.limit) {
          vector[length] = BigInt(charsOfLength(pattern.chars, length).length);
        }
      }
      return vector;
    }
    if (pattern.kind === 'alt') {
      const vector = this.zero();
      for (const option of pattern.options) {
        const counts = this.counts(option);
        for (let length = 0; length <= this.limit; length++) {
          vector[length] = (vector[length] ?? 0n) + (counts[length] ?? 0n);
        }
      }
      return vector;
    }
    if (pattern.kind === 'seq') {
      const suffixes: bigint[][] = [];
      let suffix = this.unit();
      suffixes[pattern.items.length] = suffix;
      for (let at = pattern.items.length - 1; at >= 0; at--) {
        const item = pattern.items[at];
        if (item === undefined) continue;
        suffix = this.convolve(this.counts(item), suffix);
        suffixes[at] = suffix;
      }
      this.suffixes.set(pattern, suffixes);
      return suffix;
    }

    // A repetition: its required copies, each of which may be empty, then
    // up to `max - min` further copies that are not.
    const base = this.power(pattern.item, pattern.min, false);
    const most = Math.min(pattern.max - pattern.min, this.limit);
    const terms: bigint[][] = [base];
    const total = [...base];
    for (let extra = 1; extra <= most; extra++) {
      const term = this.convolve(base, this.power(pattern.item, extra, true));
      if (term.every((count) => count === 0n)) break;
      terms.push(term);
      for (let length = 0; length <= this.limit; length++) {
        total[length] = (total[length] ?? 0n) + (term[length] ?? 0n);
      }
    }
    this.terms.set(pattern, terms);
    return total;
  }

  /** `copies` copies of `item` in a row, each non-empty if `nonEmpty`. */
  private power(item: Pattern, copies: number, nonEmpty: boolean): bigint[] {
    const key = nonEmpty ? -copies - 1 : copies;
    let cache = this.powers.get(item);
    if (cache === undefined) {
      cache = new Map();
      this.powers.set(item, cache);
    }
    const known = cache.get(key);
    if (known !== undefined) return known;

    let result: bigint[];
    if (copies === 0) {
      result = this.unit();
    } else if (copies === 1) {
      result = [...this.counts(item)];
      if (nonEmpty) result[0] = 0n;
    } else {
      const half = Math.floor(copies / 2);
      result = this.convolve(
        this.power(item, half, nonEmpty),
        this.power(item, copies - half, nonEmpty),
      );
    }
    cache.set(key, result);
    return result;
  }

  private unrankCopies(
    item: Pattern,
    copies: number,
    nonEmpty: boolean,
    length: number,
    index: bigint,
  ): string {
    if (copies === 0) return '';
    if (copies === 1) return this.unrank(item, length, index);
    const half = Math.floor(copies / 2);
    return this.split(
      this.power(item, half, nonEmpty),
      this.power(item, copies - half, nonEmpty),
      length,
      index,
      (part, at) => this.unrankCopies(item, half, nonEmpty, part, at),
      (part, at) => this.unrankCopies(item, copies - half, nonEmpty, part, at),
    );
  }

  private unrankSequence(
    pattern: Extract<Pattern, { kind: 'seq' }>,
    from: number,
    length: number,
    index: bigint,
  ): string {
    const item = pattern.items[from];
    if (item === undefined) return '';
    const rest = this.suffixes.get(pattern)?.[from + 1] ?? this.unit();
    return this.split(
      this.counts(item),
      rest,
      length,
      index,
      (part, at) => this.unrank(item, part, at),
      (part, at) => this.unrankSequence(pattern, from + 1, part, at),
    );
  }

  /**
   * The `index`th string of `length` made of a string from the first part
   * followed by one from the second, ordered by the first part's length, then
   * by the first part's string, then by the second's.
   */
  private split(
    first: readonly bigint[],
    second: readonly bigint[],
    length: number,
    index: bigint,
    unrankFirst: (length: number, index: bigint) => string,
    unrankSecond: (length: number, index: bigint) => string,
  ): string {
    let remaining = index;
    for (let head = 0; head <= length; head++) {
      const firstCount = first[head] ?? 0n;
      const secondCount = second[length - head] ?? 0n;
      const count = firstCount * secondCount;
      if (remaining < count) {
        return (
          unrankFirst(head, remaining / secondCount) +
          unrankSecond(length - head, remaining % secondCount)
        );
      }
      remaining -= count;
    }
    return '';
  }

  private convolve(a: readonly bigint[], b: readonly bigint[]): bigint[] {
    const result = this.zero();
    for (let i = 0; i <= this.limit; i++) {
      const left = a[i] ?? 0n;
      if (left === 0n) continue;
      for (let j = 0; i + j <= this.limit; j++) {
        const right = b[j] ?? 0n;
        if (right === 0n) continue;
        result[i + j] = (result[i + j] ?? 0n) + left * right;
      }
    }
    return result;
  }

  private zero(): bigint[] {
    return Array.from({ length: this.limit + 1 }, () => 0n);
  }

  private unit(): bigint[] {
    const vector = this.zero();
    vector[0] = 1n;
    return vector;
  }
}
