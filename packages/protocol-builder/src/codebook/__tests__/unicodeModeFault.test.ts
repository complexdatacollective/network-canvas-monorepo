import { describe, expect, it } from 'vitest';

import { unicodeModeRefusedPart } from '../unicodeModeFault.ts';

const compiles = (source: string, flags?: string): boolean => {
  try {
    return new RegExp(source, flags) instanceof RegExp;
  } catch {
    return false;
  }
};

/**
 * A part that the locator should find, and what to write in its place so that
 * Unicode mode no longer refuses it: by default "a", an atom that Unicode mode
 * accepts anywhere that the part could stand.
 */
type Part = Readonly<{ text: string; replacement?: string }>;

/**
 * Locates each refused part in turn and replaces it where it was found. If a
 * part is found in the wrong place, the expression is still refused after
 * the expected parts are replaced, so the test fails.
 */
const replaceRefusedParts = (source: string, parts: readonly Part[]) => {
  let next = source;
  for (const { text, replacement = 'a' } of parts) {
    const found = unicodeModeRefusedPart(next);
    expect(found?.text).toBe(text);
    if (found === undefined) return next;
    expect(next.slice(found.index, found.index + text.length)).toBe(text);
    next =
      next.slice(0, found.index) +
      replacement +
      next.slice(found.index + text.length);
  }
  return next;
};

describe('unicodeModeRefusedPart', () => {
  it.each<{ source: string; parts: Part[] }>([
    { source: String.raw`^\d{3}\-\d{4}$`, parts: [{ text: String.raw`\-` }] },
    { source: String.raw`^a\@b$`, parts: [{ text: String.raw`\@` }] },
    // A part that Unicode mode accepts in square brackets is not the one
    // that it refuses outside them.
    { source: String.raw`^[\-]\-$`, parts: [{ text: String.raw`\-` }] },
    {
      source: String.raw`\A[a-z]+\z`,
      parts: [{ text: String.raw`\A` }, { text: String.raw`\z` }],
    },
    { source: String.raw`^\h+$`, parts: [{ text: String.raw`\h` }] },
    {
      source: String.raw`\<word\>`,
      parts: [{ text: String.raw`\<` }, { text: String.raw`\>` }],
    },
    { source: String.raw`^O\'Brien$`, parts: [{ text: String.raw`\'` }] },
    { source: String.raw`\c_`, parts: [{ text: String.raw`\c` }] },
    { source: String.raw`\x4`, parts: [{ text: String.raw`\x` }] },
    {
      source: String.raw`\u{110000}`,
      parts: [{ text: String.raw`\u{110000}` }],
    },
    {
      source: String.raw`^\p{Foo}$`,
      parts: [{ text: String.raw`\p{Foo}` }],
    },
    { source: String.raw`\pL`, parts: [{ text: String.raw`\p` }] },
    { source: String.raw`\01`, parts: [{ text: String.raw`\01` }] },
    // A backreference to a group that the expression does not have.
    { source: String.raw`(a)\1\12`, parts: [{ text: String.raw`\12` }] },
    { source: String.raw`\k<x>`, parts: [{ text: String.raw`\k` }] },
    {
      source: String.raw`(?<x>a)\k<x>\-`,
      parts: [{ text: String.raw`\-` }],
    },
    // In square brackets.
    {
      source: String.raw`^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$`,
      parts: [{ text: String.raw`\w-\.` }],
    },
    { source: String.raw`^[\d-z]$`, parts: [{ text: String.raw`\d-z` }] },
    { source: String.raw`^[a-\z]$`, parts: [{ text: String.raw`\z` }] },
    { source: String.raw`^[\B]$`, parts: [{ text: String.raw`\B` }] },
    { source: String.raw`^[\c_]$`, parts: [{ text: String.raw`\c` }] },
    { source: String.raw`^[\01]$`, parts: [{ text: String.raw`\01` }] },
    { source: String.raw`^[\k<a>]$`, parts: [{ text: String.raw`\k` }] },
    // Brackets that are not part of a quantifier or of square brackets.
    {
      source: String.raw`^[A-Z]{3}}$`,
      parts: [{ text: '}', replacement: String.raw`\}` }],
    },
    {
      source: String.raw`^{[0-9]+}$`,
      parts: [
        { text: '{', replacement: String.raw`\{` },
        { text: '}', replacement: String.raw`\}` },
      ],
    },
    {
      source: String.raw`^a{,3}$`,
      parts: [
        { text: '{', replacement: String.raw`\{` },
        { text: '}', replacement: String.raw`\}` },
      ],
    },
    {
      source: String.raw`^[a-z]+]$`,
      parts: [{ text: ']', replacement: String.raw`\]` }],
    },
    // In JavaScript, square brackets end at the first "]" that does not
    // have a backslash before it.
    {
      source: String.raw`^[^]]+$`,
      parts: [{ text: ']', replacement: String.raw`\]` }],
    },
    {
      source: String.raw`^[]a-z]+$`,
      parts: [{ text: ']', replacement: String.raw`\]` }],
    },
    {
      source: String.raw`^[[:alpha:]]+$`,
      parts: [{ text: ']', replacement: String.raw`\]` }],
    },
    {
      source: String.raw`^[a-z&&[^aeiou]]+$`,
      parts: [{ text: ']', replacement: String.raw`\]` }],
    },
    // A "^" in square brackets that is not the first character in them.
    { source: String.raw`[^^-\p{L}]`, parts: [{ text: String.raw`^-\p{L}` }] },
    // Unicode mode reads a character outside the Basic Multilingual Plane,
    // such as an emoji, as one character, and so reads a surrogate pair
    // written as two escapes.
    { source: '^\\\u{1F600}+$', parts: [{ text: '\\\u{1F600}' }] },
    { source: '[\u{1F600}-\\w]', parts: [{ text: '\u{1F600}-\\w' }] },
    { source: '[\\w-\u{1F600}]', parts: [{ text: '\\w-\u{1F600}' }] },
    {
      source: '[\u{1F600}-\\uFFFF]',
      parts: [{ text: '\u{1F600}-\\uFFFF' }],
    },
    {
      source: String.raw`[\uD83D\uDE00-\uFFFF]`,
      parts: [{ text: String.raw`\uD83D\uDE00-\uFFFF` }],
    },
    // A quantifier after a lookahead, which is removed.
    { source: String.raw`(?=a)+b`, parts: [{ text: '+', replacement: '' }] },
    {
      source: String.raw`(?!a){2}?b`,
      parts: [{ text: '{2}?', replacement: '' }],
    },
  ])('finds $parts.0.text in $source', ({ source, parts }) => {
    expect(compiles(source)).toBe(true);
    expect(compiles(source, 'u')).toBe(false);
    expect(compiles(replaceRefusedParts(source, parts), 'u')).toBe(true);
  });
});
