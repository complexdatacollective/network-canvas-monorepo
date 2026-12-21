import { TYPE } from '@formatjs/icu-messageformat-parser';
import type { MessageFormatElement } from '@formatjs/icu-messageformat-parser';

import type { TextDirection } from '@codaco/shared-consts';

/**
 * U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE. Between
 * them a value takes the direction of its own first strong character and is
 * laid out as one unit, so it cannot reorder with the sentence around it.
 * Both are invisible format characters that screen readers do not voice.
 */
export const FIRST_STRONG_ISOLATE = '\u2068';
export const POP_DIRECTIONAL_ISOLATE = '\u2069';

/**
 * U+2066 LEFT-TO-RIGHT ISOLATE and U+2067 RIGHT-TO-LEFT ISOLATE. They isolate
 * a value as a first-strong isolate does, but give it a direction instead of
 * finding one in it. A value with no strong character of its own is isolated
 * with the one for the direction of the sentence around it (see
 * `isolatedText`).
 */
export const LEFT_TO_RIGHT_ISOLATE = '\u2066';
export const RIGHT_TO_LEFT_ISOLATE = '\u2067';

const ISOLATE_MARKS = /[\u2066-\u2069]/g;

/**
 * Formatted text without the isolates `isolateArguments` put in it, for text
 * that is used as data rather than shown: a file name, or a string searched
 * for what someone typed, which would not match across a value's edge.
 */
export const withoutIsolates = (text: string): string =>
  text.replace(ISOLATE_MARKS, '');

/**
 * Every bidi formatting character: the Arabic letter mark (U+061C), the
 * left-to-right and right-to-left marks (U+200E, U+200F), the embeddings and
 * overrides with their pop (U+202A–U+202E), and the isolates with their pop
 * (U+2066–U+2069). They change the direction text is laid out in, not what
 * it says.
 */
const BIDI_FORMATTING = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Text without any bidi formatting character, for comparing what two
 * renders say when one is in a right-to-left language and carries marks
 * the other does not (a check that a layout mirrors, say).
 */
export const withoutBidiFormatting = (text: string): string =>
  text.replace(BIDI_FORMATTING, '');

/**
 * A character that is written right to left (Hebrew, Arabic, Syriac, Thaana,
 * N'Ko and the rest of U+0590–U+08FF, their presentation forms, and the
 * right-to-left blocks beyond the BMP), or a formatting character that starts
 * right-to-left text (RLM, RLE, RLO, RLI).
 */
const RIGHT_TO_LEFT_TEXT =
  /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u200F\u202B\u202E\u2067\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/**
 * A strong character: one that has a direction of its own (Unicode bidi
 * class L, R or AL), which is what a first-strong isolate looks for. That is
 * every letter except a few modifier letters that are neutral (such as the
 * stress marks U+02C8 and U+02CC), the left-to-right, right-to-left and
 * Arabic letter marks, and every character of the right-to-left blocks except
 * combining marks, digits, and the number signs and punctuation of those
 * blocks that are neutral or count as numbers (such as the Arabic comma
 * U+060C and percent sign U+066A).
 *
 * Characters that are strong but not letters outside those blocks (digits of
 * Indic scripts, a few symbols) are not counted. A value made of them alone
 * is isolated in the direction of the sentence around it rather than its own,
 * which is the direction they are shown in anyway.
 */
const STRONG_TEXT =
  /(?![\u02B9\u02BA\u02C6-\u02CF\u02EC\u0374\u2E2F\uA67F\uA717-\uA71F\uA788])\p{L}|[\u200E\u200F]|(?![\p{M}\p{Nd}\u0600-\u060A\u060C\u060E\u060F\u066A-\u066C\u06DD\u06DE\u06E9\u07F6-\u07F9\u08E2\uFB29\uFD3E\uFD3F\uFDFD\u{1091F}\u{10B39}-\u{10B3F}\u{10E60}-\u{10E7E}\u{1EEF0}\u{1EEF1}])[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/**
 * An isolate (LRI, RLI or FSI) with its pop and no other isolate inside it,
 * so that removing these one level at a time removes nested isolates too.
 */
const INNERMOST_ISOLATE = /[\u2066-\u2068][^\u2066-\u2069]*\u2069/gu;

/**
 * `value` without the text that is inside an isolate, isolates included. An
 * isolate that is not closed in `value` is kept, because it is not closed
 * before the words that follow the value either.
 */
const outsideIsolates = (value: string): string => {
  let rest = value;
  let previous;
  do {
    previous = rest;
    rest = rest.replace(INNERMOST_ISOLATE, '');
  } while (rest !== previous);
  return rest;
};

/**
 * The isolate that opens `value` where it has to be isolated to keep its place
 * in a sentence written in `direction`, and `undefined` where it does not.
 *
 * In a right-to-left sentence every value has to be: a Latin value that ends
 * in punctuation ("team-b!") has the punctuation moved to its other end, and
 * one that ends in a number ("Wave 2") can trade places with a number beside
 * it. In a left-to-right sentence only a value with right-to-left text in it
 * can reorder, so a value with none is left exactly as it is — which is what
 * keeps English output unchanged byte for byte.
 *
 * Text that is already isolated (between an isolate and its pop) is laid out
 * as one unit whatever it contains, so only the text outside the isolates
 * counts: a value that is one whole isolate is not isolated again, and in a
 * left-to-right sentence a value whose only right-to-left text is isolated
 * already, such as a list of isolated names, is left as it is.
 *
 * A value with a strong character outside its isolates opens with a
 * first-strong isolate, so it is shown in its own direction. A value with
 * none, such as a number or a message made only of other values that are
 * each isolated (Arabic words a function rule as "{function} {comparison}"),
 * has no direction of its own for a first-strong isolate to find,
 * which would then show it left to right. It opens with the isolate for the
 * sentence's direction instead, so that in a right-to-left sentence its parts
 * are read from right to left.
 */
const openingIsolate = (
  value: string,
  direction: TextDirection,
): string | undefined => {
  const outside = outsideIsolates(value);
  if (
    outside === '' ||
    (direction === 'ltr' && !RIGHT_TO_LEFT_TEXT.test(outside))
  ) {
    return undefined;
  }
  if (STRONG_TEXT.test(outside)) return FIRST_STRONG_ISOLATE;
  return direction === 'rtl' ? RIGHT_TO_LEFT_ISOLATE : LEFT_TO_RIGHT_ISOLATE;
};

/**
 * `value` isolated where it has to be to keep its place in a sentence written
 * in `direction` (the rule that a message applies to the values it is given),
 * and unchanged otherwise. Its isolate is a first-strong one when `value` has
 * a direction of its own, and one in `direction` when it does not (see
 * `openingIsolate`).
 */
export const isolatedText = (
  value: string,
  direction: TextDirection,
): string => {
  const opening = openingIsolate(value, direction);
  return opening === undefined
    ? value
    : `${opening}${value}${POP_DIRECTIONAL_ISOLATE}`;
};

/**
 * `standIn` isolated as `text` would be by `isolatedText`: with the isolate
 * that `text` opens with, or not at all where `text` needs none. For a
 * stand-in (a marker, say) that is formatted in the place of `text` and later
 * replaced by it. A stand-in has no direction of its own, so isolated as
 * itself it would be given the sentence's direction, and `text` would then be
 * shown in that direction rather than its own.
 */
export const isolatedInPlaceOf = (
  standIn: string,
  text: string,
  direction: TextDirection,
): string => {
  const opening = openingIsolate(text, direction);
  return opening === undefined
    ? standIn
    : `${opening}${standIn}${POP_DIRECTIONAL_ISOLATE}`;
};

/**
 * The `dir` for an element that isolates `value` in a sentence written in
 * `direction`, where an app shows a value of a message or an item of a list
 * as an element (a `<bdi>`, say) rather than as text between isolate
 * characters. It is the direction of the isolate that `isolatedText` would
 * open `value` with, so the element lays the value out as the text does:
 * `auto` for a first-strong isolate, and `rtl` or `ltr` for a value with no
 * direction of its own, such as "3+" or "1-2", which a `<bdi>` without a
 * `dir` would show left to right in a right-to-left sentence.
 *
 * Where `isolatedText` leaves `value` as it is, the value is laid out in the
 * direction of the sentence, so that is the element's direction too.
 *
 * Only a value inside a sentence needs this. A value shown on its own (a
 * heading, a cell of a table, an entry in a list of links) has no sentence
 * around it, and keeps `dir="auto"`.
 */
export const isolateDirection = (
  value: string,
  direction: TextDirection,
): 'auto' | TextDirection => {
  const opening = openingIsolate(value, direction);
  if (opening === FIRST_STRONG_ISOLATE) return 'auto';
  if (opening === RIGHT_TO_LEFT_ISOLATE) return 'rtl';
  if (opening === LEFT_TO_RIGHT_ISOLATE) return 'ltr';
  return direction;
};

/**
 * The arguments in `values` whose text has to be isolated in a sentence
 * written in `direction`, each name with the isolate that opens its value (as
 * `isolatedText` chooses it). Only text is isolated: a number, a date or a
 * time is formatted by Intl for the locale and has no direction of its own to
 * protect, and a rich value (a React node, a tag's function) is markup the
 * caller placed, not text.
 */
export function isolatedArgumentNames(
  values: Readonly<Record<string, unknown>> | undefined,
  direction: TextDirection,
): ReadonlyMap<string, string> {
  const isolates = new Map<string, string>();
  if (values === undefined) return isolates;
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== 'string') continue;
    const opening = openingIsolate(value, direction);
    if (opening !== undefined) isolates.set(name, opening);
  }
  return isolates;
}

const isolateMark = (value: string): MessageFormatElement => ({
  type: TYPE.literal,
  value,
});

/**
 * Wraps every plain `{name}` placeholder for an argument in `isolates` in the
 * isolate given for it and its pop, wherever it sits: at the top level, in a
 * plural or select arm, or inside a rich-text tag (whose chunks then carry
 * the isolate characters with them).
 *
 * The message is rewritten rather than its values, because a value can also
 * choose a `select` arm, and a wrapped value would match none of them. Only
 * plain placeholders are wrapped: `{name, select, …}` and `{n, plural, …}`
 * choose words rather than show the value, and `{n, number}`, `{d, date}` and
 * `{t, time}` are formatted by Intl.
 */
export function isolateArguments(
  elements: readonly MessageFormatElement[],
  isolates: ReadonlyMap<string, string>,
): MessageFormatElement[] {
  return elements.flatMap((element): MessageFormatElement[] => {
    switch (element.type) {
      case TYPE.argument: {
        const opening = isolates.get(element.value);
        return opening === undefined
          ? [element]
          : [
              isolateMark(opening),
              element,
              isolateMark(POP_DIRECTIONAL_ISOLATE),
            ];
      }
      case TYPE.select:
      case TYPE.plural:
        return [
          {
            ...element,
            options: Object.fromEntries(
              Object.entries(element.options).map(([key, option]) => [
                key,
                { ...option, value: isolateArguments(option.value, isolates) },
              ]),
            ),
          },
        ];
      case TYPE.tag:
        return [
          {
            ...element,
            children: isolateArguments(element.children, isolates),
          },
        ];
      case TYPE.literal:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
      case TYPE.pound:
      default:
        return [element];
    }
  });
}
