import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { dynamicValueNameFor } from '../schemas/9/dynamic-value-names.ts';
import { wordingPresent } from '../schemas/9/protocol-wording.ts';
import type { Protocol } from '../schemas/index.ts';
import {
  collectLocalizedStrings,
  type LocalizedStringHit,
} from '../utils/collectLocalizedStrings.ts';
import { codebookOwnerOf } from '../utils/textOwners.ts';
import { isOwnTextOf, textPlaceOf } from '../utils/textPlace.ts';
import {
  localesShowingCodebookDynamicAttribute,
  localesShowingDynamicAttribute,
} from './dynamicAttributeLocales.ts';
import { localesPlacingFieldText } from './formFieldLocales.ts';
import type { LocaleTag } from './localeTag.ts';
import {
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
 *   needs translating again.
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
    }>;

type Path = readonly (string | number)[];

/** What of a protocol decides which languages a string is expected in. */
type LocalizedProtocol = Readonly<{
  localization: Readonly<{
    defaultLocale: LocaleTag;
    locales: readonly LocaleTag[];
  }>;
}>;

// The localized strings of a protocol, read once for each protocol object:
// Architect's translation table asks for every row.
const hitsByProtocol = new WeakMap<object, readonly LocalizedStringHit[]>();
const hitsOf = (protocol: object): readonly LocalizedStringHit[] => {
  const known = hitsByProtocol.get(protocol);
  if (known !== undefined) return known;
  const hits = collectLocalizedStrings(protocol);
  hitsByProtocol.set(protocol, hits);
  return hits;
};

const expectedLocalesFrom = (
  path: Path,
  protocol: LocalizedProtocol,
  hits: () => readonly LocalizedStringHit[],
): readonly LocaleTag[] => {
  const place = textPlaceOf(path);
  if (place.kind !== 'dynamicAttributeWording') {
    return (
      localesPlacingFieldText(path, protocol, protocol.localization) ??
      protocol.localization.locales
    );
  }
  const codebookOwner = codebookOwnerOf(place.owner);
  if (codebookOwner !== undefined) {
    return localesShowingCodebookDynamicAttribute(
      protocol,
      { ...codebookOwner, id: place.id },
      hits(),
      protocol.localization,
    );
  }
  // LEGACY(W3-E): a stage's own dynamic attribute, or a node type label's.
  const ownTexts = hits().filter((hit) =>
    isOwnTextOf(textPlaceOf(hit.path), place.owner),
  );
  const definitions = valueAtPath(protocol, [
    ...place.owner,
    'dynamicAttributes',
  ]);
  return localesShowingDynamicAttribute(
    dynamicValueNameFor({ kind: 'dynamicAttribute', id: place.id }),
    ownTexts,
    protocol,
    protocol.localization,
    isRecord(definitions) ? definitions : {},
  );
};

/**
 * The languages a localized string at `path` is expected to have a
 * translation in. A missing translation is reported only in these; the
 * translation table shows the string as not used in any other language.
 * - A form field's question and hint: the languages whose form document
 *   places the field (`localesPlacingFieldText`).
 * - A node type's Label: every language of the protocol.
 * - A codebook entity type's other dynamic attributes: the languages in
 *   which a text shows it, as a participant reading each language sees the
 *   text (`localesShowingCodebookDynamicAttribute`). LEGACY(W3-E): a stage's
 *   own, those in which a text of the stage shows it
 *   (`localesShowingDynamicAttribute`).
 * - Every other string: all of the protocol's languages.
 */
export const expectedLocalesOf = (
  path: Path,
  protocol: LocalizedProtocol,
): readonly LocaleTag[] =>
  expectedLocalesFrom(path, protocol, () => hitsOf(protocol));

/**
 * Every declared language each participant-facing string lacks, with the
 * language a participant who selected it sees instead when their browser lists
 * no other language that has the string; and every language whose logic
 * lacks versions that the default language's logic gives
 * (`missing-version`). Missing translations never make a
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
    const expected = expectedLocalesFrom(hit.path, protocol, () => hits);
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
            return versions.length === 0
              ? []
              : [
                  {
                    code: 'missing-version',
                    path: hit.path,
                    locale,
                    isDefaultLocale: false,
                    fallbackLocale: locale,
                    versions,
                  },
                ];
          });
    return [...missingTranslations, ...missingVersions];
  });
}
