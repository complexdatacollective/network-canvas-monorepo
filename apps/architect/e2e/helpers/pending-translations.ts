import {
  type MessageFormatElement,
  parse,
  TYPE,
} from '@formatjs/icu-messageformat-parser';

import ar from '../../src/locales/ar.json' with { type: 'json' };
import en from '../../src/locales/en.json' with { type: 'json' };

/** A number, in the digits of any language. */
const NUMBER = '[\\p{Nd}.,\u066B\u066C]+';

const patternOf = (elements: MessageFormatElement[]): string =>
  elements
    .map((element) => {
      switch (element.type) {
        case TYPE.literal:
          return element.value
            .replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
            .replace(/\s+/g, '\\s+');
        case TYPE.pound:
        case TYPE.number:
          return NUMBER;
        case TYPE.plural:
        case TYPE.select:
          return `(?:${Object.values(element.options)
            .map(({ value }) => patternOf(value))
            .join('|')})`;
        case TYPE.tag:
          return patternOf(element.children);
        case TYPE.argument:
        case TYPE.date:
        case TYPE.time:
          break;
      }
      return '(.+?)';
    })
    .join('');

/**
 * The source of a regular expression for the wording of a message, whatever
 * its values are. A group matches each value, except numbers.
 */
export const messagePattern = (message: string): string =>
  patternOf(parse(message));

/**
 * The English wording of every message that has no Arabic translation yet, for
 * `auditArabicPage`. Architect shows them in English until the translation
 * pass before a release (see "Write English only" in the root CLAUDE.md).
 * There is none where complete translations are required, as they are for a
 * release.
 */
export const pendingArabicTranslations = (): string[] =>
  process.env.REQUIRE_COMPLETE_TRANSLATIONS === 'true'
    ? []
    : Object.entries(en)
        .filter(([id]) => !(id in ar))
        .map(([, { defaultMessage }]) => messagePattern(defaultMessage));
