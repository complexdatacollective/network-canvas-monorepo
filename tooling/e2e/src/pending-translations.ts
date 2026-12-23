import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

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

/**
 * The texts that a message with no translation can be drawn as, or none when
 * they cannot be told from other text: a message whose wording is fixed is
 * itself, and one that is only a count (`{n, plural, one {# issue} other {#
 * issues}}`) is each of its forms, with `#` where the number goes.
 */
export const textsOf = (message: string): string[] => {
  if (!/[{<]/.test(message)) return [message];
  const forms = /^\{\w+, plural,((?:\s*(?:=\d+|\w+) \{[^{}<]*\})+)\s*\}$/.exec(
    message,
  )?.[1];
  return forms === undefined
    ? []
    : [...forms.matchAll(/\{([^{}<]*)\}/g)].map(([, form = '']) => form);
};

/**
 * The English messages, in every catalog of the repository, that have no
 * translation into `locale` yet and are therefore shown in English. English
 * is written first and translated in a separate pass before a release, so
 * they are not faults of a page until complete translations are required
 * (`REQUIRE_COMPLETE_TRANSLATIONS`, as the catalog guards read it): then
 * there are none.
 *
 * Only a message whose whole wording is fixed, or a count, is given
 * (`textsOf`). One that contains any other value or a tag is drawn in parts
 * that cannot be told from other text.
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
        : textsOf(message);
    });
  });
};
