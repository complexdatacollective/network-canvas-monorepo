import { describe, expect, it } from 'vitest';

import {
  type UnicodeModeFault,
  unicodeModeFault,
} from '../unicodeModeFault.ts';

/**
 * Which of the two changes to follow where a refusal names two, one for each
 * reading of the part in other kinds of regular expression
 * (`boundaryEscape`): the position that it matches in R, grep and sed, or the
 * character that it matches in PCRE, Python and Java.
 */
type Reading = 'position' | 'character';

/**
 * The expression after the change that a refusal advises, or null where the
 * refusal advises none.
 */
const advised = (
  source: string,
  fault: UnicodeModeFault,
  reading: Reading,
): string | null => {
  if (fault.kind === 'escape')
    return source.replace(fault.escape, fault.character);
  if (fault.kind === 'boundaryEscape')
    return source.replace(
      fault.escape,
      reading === 'position' ? fault.replacement : fault.character,
    );
  if (fault.kind === 'anchor')
    return source.replace(fault.escape, fault.anchor);
  if (fault.kind === 'classRange')
    return source.replace(fault.range, fault.fixed);
  return null;
};

const compilesInUnicodeMode = (source: string): boolean => {
  try {
    return new RegExp(source, 'u') instanceof RegExp;
  } catch {
    return false;
  }
};

/** Follows every change that the refusals advise, until none is refused. */
const followAdvice = (
  source: string,
  reading: Reading = 'position',
): string => {
  let next = source;
  for (let step = 0; step < 10 && !compilesInUnicodeMode(next); step += 1) {
    const fault = unicodeModeFault(next);
    if (fault === undefined) throw new Error(`no fault named in ${next}`);
    const changed = advised(next, fault, reading);
    if (changed === null) throw new Error(`no change advised in ${next}`);
    next = changed;
  }
  return next;
};

describe('the change that a Unicode mode refusal advises', () => {
  // Each expression as a researcher meant it, in the kind of regular
  // expression that it was written for, with answers it accepts and refuses.
  it.each([
    {
      source: String.raw`\A[a-z]+\z`,
      accepts: ['abc'],
      refuses: ['abc1', 'Aabcz'],
    },
    {
      source: String.raw`\A\d{5}\Z`,
      accepts: ['12345'],
      refuses: ['A12345Z', '1234'],
    },
    {
      source: String.raw`^\d{3}\-\d{4}$`,
      accepts: ['555-1234'],
      refuses: ['5551234'],
    },
    { source: String.raw`^a\@b$`, accepts: ['a@b'], refuses: ['ab'] },
    // No kind of regular expression gives "\<" in square brackets a
    // position to match.
    { source: String.raw`^[\<]$`, accepts: ['<'], refuses: ['a'] },
    {
      source: String.raw`^[\w-\.]+$`,
      accepts: ['a-b.c'],
      refuses: ['a b'],
    },
  ])('keeps what $source means', ({ source, accepts, refuses }) => {
    expect(compilesInUnicodeMode(source)).toBe(false);
    const fixed = new RegExp(followAdvice(source), 'u');
    for (const answer of accepts) expect(fixed.test(answer)).toBe(true);
    for (const answer of refuses) expect(fixed.test(answer)).toBe(false);
  });

  // `\<` and `\>` mark the start and the end of a word in R's default kind
  // of regular expression and in grep and sed, and `\`` and `\'` the start
  // and the end of the text in grep and sed; in PCRE, Python and Java each
  // matches the character itself. Whichever the researcher meant, one of the
  // two changes named keeps it.
  it.each<{
    source: string;
    reading: Reading;
    accepts: string[];
    refuses: string[];
  }>([
    {
      source: String.raw`\<[A-Z]{2}\d{4}\>`,
      reading: 'position',
      accepts: ['AB1234', 'code AB1234 here'],
      refuses: ['XAB1234', 'AB12345'],
    },
    {
      source: String.raw`^\<word\>$`,
      reading: 'position',
      accepts: ['word'],
      refuses: ['<word>'],
    },
    // A word in R, grep and sed is made of the letters of any alphabet, so
    // the start and the end of "sí" and "Élise" are those of a word.
    {
      source: String.raw`^\<(sí|no)\>$`,
      reading: 'position',
      accepts: ['sí', 'no'],
      refuses: ['si no', '<sí>'],
    },
    {
      source: String.raw`\<Élise\>`,
      reading: 'position',
      accepts: ['Élise', 'chez Élise ici', 'Παύλος Élise'],
      refuses: ['Élises', 'aÉlise', 'Élise_', 'Élise2'],
    },
    {
      source: String.raw`^\<b\>$`,
      reading: 'character',
      accepts: ['<b>'],
      refuses: ['b'],
    },
    {
      source: String.raw`\`\d{5}\'`,
      reading: 'position',
      accepts: ['12345'],
      refuses: ['123456', 'a12345'],
    },
    {
      source: String.raw`^O\'Brien$`,
      reading: 'character',
      accepts: ["O'Brien"],
      refuses: ['OBrien'],
    },
  ])(
    'keeps what $source means where it matches a $reading',
    ({ source, reading, accepts, refuses }) => {
      expect(compilesInUnicodeMode(source)).toBe(false);
      const fixed = new RegExp(followAdvice(source, reading), 'u');
      for (const answer of accepts) expect(fixed.test(answer)).toBe(true);
      for (const answer of refuses) expect(fixed.test(answer)).toBe(false);
    },
  );

  // Writing the letter alone, or a backslash before the brace or bracket,
  // would match characters where another kind of regular expression meant
  // something else.
  it.each([
    {
      source: String.raw`^\h+$`,
      fault: { kind: 'letterEscape', escape: '\\h' },
    },
    {
      source: String.raw`^\Qa.b\E$`,
      fault: { kind: 'letterEscape', escape: '\\Q' },
    },
    {
      source: String.raw`^[\A]$`,
      fault: { kind: 'letterEscape', escape: '\\A' },
    },
    { source: String.raw`^a{,3}$`, fault: undefined },
    { source: String.raw`^[[:alpha:]]+$`, fault: undefined },
    // A "]" first in square brackets is one of them in PCRE, Python, TRE,
    // grep and sed: anything but "]", and "]" or a lowercase letter.
    { source: String.raw`^[^]]+$`, fault: undefined },
    { source: String.raw`^[]a-z]+$`, fault: undefined },
    { source: String.raw`^[]]$`, fault: undefined },
    // Square brackets in square brackets: an intersection and a union in
    // Java and Ruby.
    { source: String.raw`^[a-z&&[^aeiou]]+$`, fault: undefined },
    { source: String.raw`^[a-c[x-z]]+$`, fault: undefined },
  ])('advises no change for $source', ({ source, fault }) => {
    expect(compilesInUnicodeMode(source)).toBe(false);
    expect(unicodeModeFault(source)).toEqual(fault);
  });
});
