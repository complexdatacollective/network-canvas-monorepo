import {
  isEmailAddress,
  SHORTEST_EMAIL_ADDRESS,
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
 * asks; and each pattern is compiled without flags and tested against the
 * whole answer, so an unanchored one matches anywhere in it.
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
    expression = new RegExp(source);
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
 * anchor in the middle is read more loosely than the interview reads it) is
 * passed over for the next one that does, so `count` is how many candidates
 * there are rather than a promise of that many distinct values.
 */
export type TextFormatDraw =
  | { kind: 'unsatisfiable' }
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

/** How many candidates are tried before a draw gives up on finding a value. */
const CANDIDATE_ATTEMPTS = 256;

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
  if (floor > top) return { kind: 'unsatisfiable' };

  const options: Candidates[] = [];
  if (email === true) {
    const address = emailCandidates(floor, top, maxLength, preferred);
    if (address !== undefined) options.push(address);
  }
  const [first] = patterns;
  if (first !== undefined) {
    options.push(...patternCandidates(first, floor, top, preferred));
  }

  for (const option of options) {
    const witness = firstSatisfying(option, 0n, satisfies);
    if (witness === undefined) continue;

    const count = option.count;
    return {
      kind: 'drawable',
      count:
        count > BigInt(Number.MAX_SAFE_INTEGER)
          ? Number.MAX_SAFE_INTEGER
          : Number(count),
      valueAt: (index) =>
        firstSatisfying(option, BigInt(index) % count, satisfies) ?? witness,
    };
  }

  return { kind: 'unsatisfiable' };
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
): Candidates | undefined {
  const wanted = maxLength === undefined ? EMAIL_DEFAULT_LENGTH : preferred;
  const length = Math.min(top, Math.max(floor, wanted));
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
 * to the one plain text is drawn at first.
 *
 * The expression is tested against the whole answer and matches anywhere in
 * it unless it is anchored. An expression open at its end is drawn as its
 * match followed by filler, and one open only at its start as filler followed
 * by its match, so that a pattern matching only short strings still reaches
 * the length plain text is drawn at; the match alone comes after, for an
 * expression whose anchors this reading mistook.
 */
function patternCandidates(
  source: string,
  floor: number,
  top: number,
  preferred: number,
): Candidates[] {
  if (floor > PATTERN_LENGTH_LIMIT) return [];
  const parsed = parsePattern(source);
  if (parsed === undefined) return [];

  const wanted = Math.max(floor, Math.min(preferred, PATTERN_PREFERRED_LIMIT));
  const limit = Math.min(top, wanted + PATTERN_LENGTH_REACH);
  const filler: Pattern = {
    kind: 'repeat',
    item: { kind: 'chars', chars: TEXT_ALPHABET.split('') },
    min: 0,
    max: Infinity,
  };
  const openAtStart = !source.startsWith('^');
  const openAtEnd = !/(^|[^\\])(\\\\)*\$$/.test(source);
  const shapes: Pattern[] = [
    ...(openAtEnd ? [{ kind: 'seq', items: [parsed, filler] } as const] : []),
    ...(openAtStart && !openAtEnd
      ? [{ kind: 'seq', items: [filler, parsed] } as const]
      : []),
    parsed,
  ];

  // Longest first up to the preferred length, then longer.
  const lengths: number[] = [];
  for (let length = Math.min(wanted, limit); length >= floor; length--) {
    lengths.push(length);
  }
  for (let length = wanted + 1; length <= limit; length++) {
    lengths.push(length);
  }

  return shapes.flatMap((shape): Candidates[] => {
    const counter = new PatternCounter(limit);
    const counts = counter.counts(shape);
    const byLength = lengths.flatMap((length) => {
      const count = counts[length] ?? 0n;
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

const range = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, offset) =>
    String.fromCharCode(from + offset),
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

class PatternReader {
  private position = 0;
  private groups = 0;
  private readonly named = new Map<string, number>();
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  read(): Pattern {
    const pattern = this.alternation();
    if (this.position !== this.source.length) {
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
    return this.source.charAt(this.position + offset);
  }

  private next(): string {
    const char = this.source.charAt(this.position);
    this.position += 1;
    return char;
  }

  private startsWith(text: string): boolean {
    return this.source.startsWith(text, this.position);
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
      this.position < this.source.length &&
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
      const match = /^\{(\d+)(,(\d*))?\}/.exec(
        this.source.slice(this.position),
      );
      if (match === null) return undefined;
      this.position += match[0].length;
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
        const end = this.source.indexOf('>', this.position);
        if (end === -1) throw new Error('Unterminated group name');
        this.named.set(this.source.slice(this.position + 2, end), capture);
        this.position = end + 1;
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
      const end = this.source.indexOf('>', this.position);
      if (end !== -1) {
        const name = this.source.slice(this.position + 2, end);
        this.position = end + 1;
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
        const hex = /^[0-9a-fA-F]{2}/.exec(this.source.slice(this.position));
        if (hex === null) return ['x'];
        this.position += 2;
        return [String.fromCharCode(Number.parseInt(hex[0], 16))];
      }
      case 'u': {
        const hex = /^[0-9a-fA-F]{4}/.exec(this.source.slice(this.position));
        if (hex === null) return ['u'];
        this.position += 4;
        return [String.fromCharCode(Number.parseInt(hex[0], 16))];
      }
      case '':
        throw new Error('Trailing backslash');
      default:
        return [char];
    }
  }

  /** The characters a `[…]` class matches, after its opening bracket. */
  private characterClass(): string[] {
    const negated = this.peek() === '^';
    if (negated) this.next();

    const members: string[] = [];
    const add = (chars: readonly string[]) => {
      for (const char of chars) {
        if (!members.includes(char)) members.push(char);
      }
    };

    while (this.peek() !== ']') {
      if (this.position >= this.source.length) {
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
        if (end.length === 1 && from !== undefined && to !== undefined) {
          add(classRange(from.charCodeAt(0), to.charCodeAt(0)));
        } else {
          add([...start, '-', ...end]);
        }
        continue;
      }
      add(start);
    }
    this.next();

    if (!negated) return members;
    const excluded = new Set(members);
    return PRINTABLE.filter((char) => !excluded.has(char));
  }

  private classAtom(): string[] {
    const char = this.next();
    return char === '\\' ? this.escapedChars(true) : [char];
  }
}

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
    const code = char.charCodeAt(0);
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

/**
 * How many ways a pattern can produce a string of each length up to `limit`,
 * and the string produced in each of those ways.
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
    if (pattern.kind === 'chars') return pattern.chars[Number(index)] ?? '';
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
      if (this.limit >= 1) vector[1] = BigInt(pattern.chars.length);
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
