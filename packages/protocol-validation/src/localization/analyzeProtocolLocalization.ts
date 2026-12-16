import { wordingPresent } from '../schemas/9/protocol-wording.ts';
import type { Protocol } from '../schemas/index.ts';
import { collectLocalizedStrings } from '../utils/collectLocalizedStrings.ts';
import { localesPlacingFieldText } from './formFieldLocales.ts';
import type { LocaleTag } from './localeTag.ts';
import {
  emptiedSelectVersions,
  type MissingSelectVersion,
  missingSelectVersions,
} from './messageStructure.ts';
import { resolveLocalizedString } from './resolveLocalizedString.ts';

/**
 * What a language lacks of a participant-facing string:
 * - `missing-translation`: any translation at all, so a participant who
 *   selected it is shown `fallbackLocale`'s;
 * - `missing-version`: versions of logic that the default language's text
 *   gives and this language's text, which chooses by the same value, does
 *   not (`missingSelectVersions`). Its text is shown, without them, and
 *   needs translating again;
 * - `untranslated-version`: versions of this language's logic that it
 *   leaves empty while the default language's matching version has words
 *   (`emptiedSelectVersions`): a translation that started from the default
 *   language's logic and is not finished. Reported only where no version is
 *   missing, so a text is counted once.
 */
export type ProtocolLocalizationWarning =
  | Readonly<{
      code: 'missing-translation';
      path: readonly (string | number)[];
      locale: LocaleTag;
      isDefaultLocale: boolean;
      fallbackLocale: LocaleTag;
    }>
  | Readonly<{
      code: 'missing-version';
      path: readonly (string | number)[];
      locale: LocaleTag;
      isDefaultLocale: false;
      /** The language whose text is shown: this one. */
      fallbackLocale: LocaleTag;
      versions: readonly MissingSelectVersion[];
    }>
  | Readonly<{
      code: 'untranslated-version';
      path: readonly (string | number)[];
      locale: LocaleTag;
      isDefaultLocale: false;
      /** The language whose text is shown: this one. */
      fallbackLocale: LocaleTag;
      versions: readonly MissingSelectVersion[];
    }>;

type Path = readonly (string | number)[];

/** What of a protocol decides which languages a string is expected in. */
type LocalizedProtocol = Readonly<{
  localization: Readonly<{
    defaultLocale: LocaleTag;
    locales: readonly LocaleTag[];
  }>;
}>;

/**
 * The languages a localized string at `path` is expected to have a
 * translation in. A missing translation is reported only in these; the
 * translation table shows the string as not used in any other language.
 * A form field's question and hint are expected in the languages whose form
 * document places the field (`localesPlacingFieldText`); every other string,
 * the text of a codebook entity type's dynamic attributes and of a node
 * type's own Label among them, in all of the protocol's languages.
 */
export const expectedLocalesOf = (
  path: Path,
  protocol: LocalizedProtocol,
): readonly LocaleTag[] =>
  localesPlacingFieldText(path, protocol, protocol.localization) ??
  protocol.localization.locales;

/**
 * Every declared language each participant-facing string lacks, with the
 * language a participant who selected it sees instead when their browser lists
 * no other language that has the string; and every language whose logic
 * lacks versions that the default language's logic gives
 * (`missing-version`) or leaves empty versions that it has words in
 * (`untranslated-version`). Missing translations never make a
 * protocol invalid, so this is separate from `validateProtocol`. A string is
 * expected only in the languages that `expectedLocalesOf` gives: a form field
 * that a language's form does not place lacks nothing in that language.
 *
 * `fallbackLocale` comes from the runtime resolver itself, so the coverage an
 * author is shown is exactly what the interview renders.
 *
 * The protocol is read with every text it shows written out, with a stand-in
 * for Network Canvas's wording wherever it has words (`wordingPresent`): only
 * which languages a text has words in is read here, never the words. A text
 * Network Canvas words lacks a language only where neither the protocol nor
 * Network Canvas has wording for it, and it counts whether or not the
 * protocol holds any wording of its own for it. So a
 * stored protocol and the same protocol as an editor holds it give the same
 * answer.
 */
export function analyzeProtocolLocalization(
  protocol: Protocol<9>,
): readonly ProtocolLocalizationWarning[] {
  const { localization } = protocol;
  const hits = collectLocalizedStrings(
    wordingPresent.withSuppliedWording(protocol),
  );
  return hits.flatMap((hit) => {
    const expected = expectedLocalesOf(hit.path, protocol);
    const missing = expected.filter(
      (locale) => !Object.hasOwn(hit.value, locale),
    );
    // A string with no declared translation at all is a validation error,
    // and the resolver cannot pick a fallback for it.
    if (
      localization.locales.every((locale) => !Object.hasOwn(hit.value, locale))
    ) {
      return [];
    }
    const missingTranslations = missing.map(
      (locale): ProtocolLocalizationWarning => ({
        code: 'missing-translation',
        path: hit.path,
        locale,
        isDefaultLocale: locale === localization.defaultLocale,
        fallbackLocale: resolveLocalizedString(hit.value, localization, [
          locale,
        ]).locale,
      }),
    );
    // Logic is only in text that shows values.
    const source = hit.value[localization.defaultLocale];
    const missingVersions =
      hit.dynamicValues === undefined || source === undefined
        ? []
        : expected.flatMap((locale): ProtocolLocalizationWarning[] => {
            const translation = hit.value[locale];
            if (
              locale === localization.defaultLocale ||
              translation === undefined
            ) {
              return [];
            }
            const versions = missingSelectVersions(source, translation);
            if (versions.length > 0) {
              return [
                {
                  code: 'missing-version',
                  path: hit.path,
                  locale,
                  isDefaultLocale: false,
                  fallbackLocale: locale,
                  versions,
                },
              ];
            }
            const emptied = emptiedSelectVersions(source, translation);
            return emptied.length === 0
              ? []
              : [
                  {
                    code: 'untranslated-version',
                    path: hit.path,
                    locale,
                    isDefaultLocale: false,
                    fallbackLocale: locale,
                    versions: emptied,
                  },
                ];
          });
    return [...missingTranslations, ...missingVersions];
  });
}
