import { IntlMessageFormat } from 'intl-messageformat';

import {
  type LocaleTag,
  type StageNameWording,
  stageNameWordingFor,
} from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../localization/localizedText.ts';

/**
 * The language a stage's proposed name is written in, and the wording it is
 * made from there.
 */
export type StageNameLanguage = Readonly<{
  locale: LocaleTag;
  wording: StageNameWording;
}>;

/**
 * The language a stage's proposed name is written in. A stage's name is one
 * plain string that is not translated, so it is proposed in the language the
 * researcher reads: the language that Architect's own interface is shown in
 * (`appLocale`). Where Network Canvas supplies no wording in that language
 * (`stageNameWordingFor`), it is proposed in the protocol's default language
 * instead. `undefined` when there is wording in neither, or when there is
 * none in the interface language and the protocol's languages are not known
 * yet: nothing is proposed, and the researcher names the stage.
 *
 * `appLocale` is left out only by a caller that has no interface language,
 * which is then given the name in the protocol's default language.
 */
export function stageNameLanguageOf(
  localization: ProtocolLocalization | undefined,
  appLocale?: LocaleTag,
): StageNameLanguage | undefined {
  for (const locale of [appLocale, localization?.defaultLocale]) {
    if (locale === undefined) continue;
    const wording = stageNameWordingFor(locale);
    if (wording !== undefined) return { locale, wording };
  }
  return undefined;
}

const parsed = new Map<LocaleTag, Map<string, IntlMessageFormat>>();

/**
 * One of the language's wording messages, with its arguments filled in. Tags
 * stay literal text, as everywhere a protocol's own messages are formatted.
 */
export function formatStageNameMessage(
  language: StageNameLanguage,
  message: string,
  values: Readonly<Record<string, string>>,
): string {
  let formats = parsed.get(language.locale);
  if (formats === undefined) {
    formats = new Map();
    parsed.set(language.locale, formats);
  }
  let format = formats.get(message);
  if (format === undefined) {
    format = new IntlMessageFormat(message, language.locale, undefined, {
      ignoreTag: true,
    });
    formats.set(message, format);
  }
  const formatted = format.format<string>(values);
  return typeof formatted === 'string' ? formatted : formatted.join('');
}
