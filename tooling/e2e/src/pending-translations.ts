import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  type MessageFormatElement,
  parse,
  TYPE,
} from '@formatjs/icu-messageformat-parser';

const REPOSITORY = path.resolve(import.meta.dirname, '../../..');

/** The message of an `en.json` entry, or nothing for anything else. */
const defaultMessageOf = (entry: unknown): string | undefined => {
  if (typeof entry !== 'object' || entry === null) return undefined;
  const message: unknown = Reflect.get(entry, 'defaultMessage');
  return typeof message === 'string' ? message : undefined;
};

const catalogAt = (file: string): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  return typeof parsed === 'object' && parsed !== null
    ? Object.fromEntries(Object.entries(parsed))
    : {};
};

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
 * The patterns (`messagePattern`) of the English messages, in every catalog of
 * the repository, that have no translation into `locale` yet and are therefore
 * shown in English. English is written first and translated in a separate pass
 * before a release, so they are not faults of a page until complete
 * translations are required (`REQUIRE_COMPLETE_TRANSLATIONS`, as the catalog
 * guards read it): then there are none.
 */
export const pendingTranslations = (locale: string): string[] => {
  if (process.env.REQUIRE_COMPLETE_TRANSLATIONS === 'true') return [];
  return globSync('{apps,packages}/*/src/locales/en.json', {
    cwd: REPOSITORY,
  }).flatMap((file) => {
    const english = path.join(REPOSITORY, file);
    const translated = path.join(path.dirname(english), `${locale}.json`);
    if (!existsSync(translated)) return [];
    const translations = catalogAt(translated);
    return Object.entries(catalogAt(english)).flatMap(([id, entry]) => {
      const message = defaultMessageOf(entry);
      return message === undefined || Object.hasOwn(translations, id)
        ? []
        : [messagePattern(message)];
    });
  });
};
