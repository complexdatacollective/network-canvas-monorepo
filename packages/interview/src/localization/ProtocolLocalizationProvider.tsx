'use client';

import { invariant } from 'es-toolkit';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { ContentLocaleProvider } from '@codaco/fresco-ui/form/ContentLocale';
import { messages as booleanFieldMessages } from '@codaco/fresco-ui/form/fields/Boolean';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import {
  defaultNodeLabelMessage,
  dynamicMessageParts,
  type DynamicValueState,
  type InterfaceText,
  type LocaleMetadata,
  type LocaleTag,
  type LocalizationDeclaration,
  type LocalizedString,
  resolveAddedText,
  type ResolvedLocalizedString,
  resolveLocalizedString,
  resolveProtocolLocale,
  selectProtocolLocale,
  sortByLanguageName,
} from '@codaco/protocol-validation';

import { useDynamicValueSources } from '../dynamicValues/DynamicValueScope';
import {
  type DynamicTextPart,
  type DynamicValueFormatters,
  type DynamicValueSources,
  resolveDynamicText,
} from '../dynamicValues/resolveDynamicText';
import { SUPPLIED_WORDING } from '../wording/suppliedWording';
import { contentFormatFor, resolveContentLocale } from './contentFormat';
import {
  createLocalizedMessageFormatter,
  type LocalizedMessageFormatter,
  type LocalizedMessageValues,
} from './messageFormatter';

/**
 * `resolveLocalizedString`, reading text with no translation in any of the
 * protocol's languages as empty rather than as an error. Only a protocol still
 * being written holds such text: wording Network Canvas supplies, in a
 * language it has none in, before the researcher writes it, which Architect
 * previews. A protocol like that cannot be downloaded, so no participant
 * meets it.
 */
const resolveText = (
  value: LocalizedString,
  localization: LocalizationDeclaration,
  resolutionOrder: readonly [LocaleTag, ...string[]],
): ResolvedLocalizedString =>
  localization.locales.some((locale) => Object.hasOwn(value, locale))
    ? resolveLocalizedString(value, localization, resolutionOrder)
    : {
        text: '',
        locale: resolutionOrder[0],
        selectedLocale: resolutionOrder[0],
        usedFallback: true,
        matchedBy: 'any',
      };

type ProtocolLocalizationState = Readonly<{
  locale: LocaleTag;
  /** The interview language, then the browser's: the order text falls back in. */
  resolutionOrder: readonly [LocaleTag, ...string[]];
  metadata: LocaleMetadata;
  options: readonly LocaleMetadata[];
  setLocale: (locale: LocaleTag) => void;
  localization: LocalizationDeclaration;
  format: LocalizedMessageFormatter;
}>;

const ProtocolLocalizationContext =
  createContext<ProtocolLocalizationState | null>(null);

/**
 * The protocol's interface text: Network Canvas's wording that its author
 * rewords. Given by `InterfaceTextOverlay`, which shows it in place of the
 * interview's own messages.
 */
const ProtocolInterfaceTextContext = createContext<InterfaceText | undefined>(
  undefined,
);

/** Gives the protocol's interface text to the text that `children` show. */
export function ProtocolInterfaceTextProvider({
  interfaceText,
  children,
}: {
  interfaceText: InterfaceText | undefined;
  children: ReactNode;
}) {
  return (
    <ProtocolInterfaceTextContext.Provider value={interfaceText}>
      {children}
    </ProtocolInterfaceTextContext.Provider>
  );
}

const useProtocolLocalizationState = () => {
  const state = useContext(ProtocolLocalizationContext);
  invariant(
    state,
    'Protocol localization is only available inside a ProtocolLocalizationProvider',
  );
  return state;
};

/** The options describe each declared locale once, in any order. */
function assertOptionsMatchDeclaration(
  localization: LocalizationDeclaration,
  localeOptions: readonly LocaleMetadata[],
) {
  const described = new Set(localeOptions.map((option) => option.locale));
  const matches =
    localeOptions.length === localization.locales.length &&
    described.size === localeOptions.length &&
    localization.locales.every((locale) => described.has(locale));
  if (!matches) {
    throw new Error(
      `localeOptions must describe each of the protocol's declared locales once (declared: ${localization.locales.join(', ')}; received: ${localeOptions.map((option) => option.locale).join(', ')}). Derive them with getLocaleMetadata.`,
    );
  }
}

/**
 * Decides which language the interview shows, for all of its text, from the
 * languages the protocol declares: the participant's stated preference when
 * there is one (made on a Language Chooser stage, or stated by the host),
 * otherwise the first of the browser's languages the protocol declares,
 * otherwise the protocol's default. This is the interview's only language
 * negotiation: the protocol's interface text stands in for the interview's
 * built-in messages (see `InterfaceTextOverlay`). Without a
 * stated preference the choice is made afresh on every load. A text with no
 * translation in that language falls back to the browser's other languages,
 * then to the protocol's default (see `resolveLocalizedString`).
 *
 * Labels and directions come from the host's `localeOptions`, never from
 * `Intl.DisplayNames` here: display names vary between JavaScript runtimes, so
 * deriving them again would make a server render and its hydration disagree.
 */
export function ProtocolLocalizationProvider({
  localization,
  localeOptions,
  requestedLocales,
  localePreference,
  onLocalePreferenceChange,
  children,
}: {
  localization: LocalizationDeclaration;
  localeOptions: readonly LocaleMetadata[];
  requestedLocales: readonly string[];
  /** The participant's stated preference, or null to follow the browser. */
  localePreference: LocaleTag | null;
  onLocalePreferenceChange: (locale: LocaleTag) => void;
  children: ReactNode;
}) {
  // The interview's one language choice: the participant's stated preference
  // first, then the browser's languages.
  const locale = useMemo(
    () =>
      resolveProtocolLocale(localePreference, requestedLocales, localization),
    [localePreference, requestedLocales, localization],
  );

  const options = useMemo(() => {
    assertOptionsMatchDeclaration(localization, localeOptions);
    return sortByLanguageName(localeOptions, (option) => option.label, locale);
  }, [localization, localeOptions, locale]);

  // A stated preference only chooses the interview language: the browser's
  // languages still come next for text that has no translation in it.
  const resolutionOrder = useMemo(
    (): readonly [LocaleTag, ...string[]] => [locale, ...requestedLocales],
    [locale, requestedLocales],
  );

  const metadata = options.find((option) => option.locale === locale);
  invariant(metadata, `No locale option describes "${locale}"`);

  const setLocale = useCallback(
    (next: LocaleTag) => {
      invariant(
        localization.locales.includes(next),
        `"${next}" is not one of the protocol's declared locales`,
      );
      onLocalePreferenceChange(next);
    },
    [localization, onLocalePreferenceChange],
  );

  const [format] = useState(createLocalizedMessageFormatter);

  const value = useMemo(
    () => ({
      locale,
      resolutionOrder,
      metadata,
      options,
      setLocale,
      localization,
      format,
    }),
    [
      locale,
      resolutionOrder,
      metadata,
      options,
      setLocale,
      localization,
      format,
    ],
  );

  return (
    <ProtocolLocalizationContext.Provider value={value}>
      <ContentLocaleProvider locale={locale}>{children}</ContentLocaleProvider>
    </ProtocolLocalizationContext.Provider>
  );
}

/**
 * The language the interview shows, its presentation metadata, every
 * declared locale's metadata in alphabetical order of its name, collated for
 * the interview's language, and a setter that records the participant's
 * stated preference.
 */
export function useProtocolLocale(): Readonly<{
  locale: LocaleTag;
  metadata: LocaleMetadata;
  options: readonly LocaleMetadata[];
  setLocale: (locale: LocaleTag) => void;
}> {
  const { locale, metadata, options, setLocale } =
    useProtocolLocalizationState();
  return useMemo(
    () => ({ locale, metadata, options, setLocale }),
    [locale, metadata, options, setLocale],
  );
}

/**
 * The languages the protocol declares, for working out what Network Canvas
 * words in them (see `useStageWording`).
 */
export function useProtocolLocalization(): LocalizationDeclaration {
  return useProtocolLocalizationState().localization;
}

/**
 * The participant's languages, most preferred first: the interview language,
 * then the browser's. Text Network Canvas does not take from the protocol,
 * such as a map's place names, is matched against them.
 */
export function useProtocolLanguageOrder(): readonly [LocaleTag, ...string[]] {
  return useProtocolLocalizationState().resolutionOrder;
}

/**
 * The language the protocol's own values are written for, to format and
 * alphabetise them in: the protocol language the interview shows. Participant
 * and protocol data sit among the protocol's text, so a participant reading
 * Hungarian gets Hungarian number formats and Hungarian alphabetical order.
 * The form fields inside the interview follow it too (see
 * `ContentLocaleProvider`); only the built-in text screen readers read stays
 * in English.
 *
 * Outside a `ProtocolLocalizationProvider` (a component shown on its own) it is
 * the interface language.
 */
export function useContentLocale(): string {
  const interfaceLocale = useAppIntl().locale;
  const protocolLocale = useContext(ProtocolLocalizationContext)?.locale;
  return resolveContentLocale(protocolLocale, interfaceLocale);
}

/**
 * The language the interview shows, best fitted to the languages a host
 * translates its own text into, for host text shown inside the Shell: a
 * protocol in es-MX gets a host's es. `fallback` when none fits.
 */
export function useContentLocaleIn<const T extends string>(
  supported: readonly T[],
  fallback: T,
): T {
  const fitted = selectProtocolLocale([useContentLocale()], {
    locales: supported,
    defaultLocale: fallback,
  });
  return supported.find((locale) => locale === fitted) ?? fallback;
}

/**
 * Protocol-authored text as the interview shows it. Where the text shows
 * dynamic values, `text` is the natural sentence with each value written in,
 * and `parts` says where each value sits, for a renderer that marks them out.
 */
export type ResolvedProtocolText = ResolvedLocalizedString &
  Readonly<{ parts?: readonly DynamicTextPart[] }>;

/**
 * Resolves protocol-authored strings for the interview language, falling back
 * to the browser's other languages, then to the protocol's default. `text` is
 * the formatted message, in the locale the text is actually written in.
 *
 * Inside a stage, text that shows the stage's dynamic values reads the
 * version its values choose, with the values written in the interview
 * language (see `resolveDynamicText`). The result is never stored: it is
 * resolved afresh against the live interview each time.
 */
export function useResolveLocalizedString(): (
  value: LocalizedString,
) => ResolvedProtocolText {
  const sources = useDynamicValueSources();
  const resolveIn = useResolveLocalizedStringIn();
  return useCallback(
    (value: LocalizedString) => resolveIn(value, sources),
    [resolveIn, sources],
  );
}

/**
 * `useResolveLocalizedString` with the dynamic values given rather than read
 * where it is called, for text resolved for somewhere else: a dialog about
 * one node, opened from an event (see `withDynamicValueEntities`).
 */
export function useResolveLocalizedStringIn(): (
  value: LocalizedString,
  sources: DynamicValueSources | null,
) => ResolvedProtocolText {
  const resolve = useResolveLocalizedStringWhereLocalized();
  invariant(
    resolve,
    'Protocol localization is only available inside a ProtocolLocalizationProvider',
  );
  return resolve;
}

/**
 * `useResolveLocalizedStringIn`, or null outside a
 * `ProtocolLocalizationProvider`: for something shown both inside an
 * interview and on its own, such as a node, which then shows what it would
 * without the protocol's text.
 */
function useResolveLocalizedStringWhereLocalized():
  | ((
      value: LocalizedString,
      sources: DynamicValueSources | null,
    ) => ResolvedProtocolText)
  | null {
  const state = useContext(ProtocolLocalizationContext);
  const { formatters } = useTextFormatting();
  return useMemo(() => {
    if (state === null) return null;
    const { localization, resolutionOrder, format } = state;
    return (value: LocalizedString, sources: DynamicValueSources | null) => {
      const resolved = resolveText(value, localization, resolutionOrder);
      if (sources !== null) {
        const dynamic = resolveDynamicText(
          resolved.text,
          resolved.locale,
          sources,
          formatters,
        );
        if (dynamic !== undefined) {
          return { ...resolved, text: dynamic.text, parts: dynamic.parts };
        }
      }
      return { ...resolved, text: format(resolved.locale, resolved.text) };
    };
  }, [state, formatters]);
}

/** What is shown in place of an encrypted answer that is not decrypted yet. */
const LOCKED_VALUE = '🔒';

/**
 * The translation of `value` in `locale`, or else its first one, with the
 * language it is in.
 */
const anyTranslation = (
  value: LocalizedString,
  locale: LocaleTag,
): Readonly<{ text: string; locale: LocaleTag }> => {
  if (Object.hasOwn(value, locale)) {
    return { text: value[locale] ?? '', locale };
  }
  const [first] = Object.entries(value);
  return first === undefined
    ? { text: '', locale }
    : { text: first[1], locale: first[0] };
};

/** The languages of the default Label outside an interview: English only. */
const ENGLISH_ONLY: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

type DefaultNodeLabelMessage = ReturnType<
  DynamicValueFormatters['defaultNodeLabel']
>;

/**
 * The message of the default Label for text in each language, worked out
 * once for each language by `messageIn` and then kept: every node's Label
 * reads it.
 */
const keptByLocale = (
  messageIn: (locale: LocaleTag) => DefaultNodeLabelMessage,
): ((locale: LocaleTag) => DefaultNodeLabelMessage) => {
  const kept = new Map<LocaleTag, DefaultNodeLabelMessage>();
  return (locale) => {
    if (!kept.has(locale)) kept.set(locale, messageIn(locale));
    return kept.get(locale);
  };
};

/**
 * How text writes the values it shows, and the language it is read in: the
 * interview language, with values in its formats and the protocol's
 * wording, inside a `ProtocolLocalizationProvider`; the interface language
 * outside one (a component shown on its own), with each protocol text read
 * in it, or else in the first language it is written in.
 *
 * An encrypted answer that is not decrypted yet shows the lock. The default
 * Label is Network Canvas's wording (the interview's message
 * `interview.runtime.defaultNodeLabel`), shown as the protocol words it: its
 * own rewording (the interface text that `InterfaceTextOverlay` gives), else
 * Network Canvas's wording in the language of the text, else Network
 * Canvas's wording in the protocol's fallback language (see
 * `defaultNodeLabelMessage`). Outside an interview it is the English
 * message.
 */
export function useTextFormatting(): Readonly<{
  locale: LocaleTag;
  formatters: DynamicValueFormatters;
}> {
  const state = useContext(ProtocolLocalizationContext);
  const interfaceText = useContext(ProtocolInterfaceTextContext);
  const intl = useAppIntl();
  return useMemo(() => {
    const shared = {
      booleanWords: {
        yes: intl.formatMessage(booleanFieldMessages.yes),
        no: intl.formatMessage(booleanFieldMessages.no),
      },
      encryptedValue: () => LOCKED_VALUE,
    };
    if (state === null) {
      const { locale } = intl;
      const english = defaultNodeLabelMessage({
        interfaceText: undefined,
        localization: ENGLISH_ONLY,
        suppliedWording: SUPPLIED_WORDING,
        locale: 'en',
      });
      return {
        locale,
        formatters: {
          ...shared,
          format: contentFormatFor(locale),
          resolveLabel: (label: LocalizedString) =>
            getMarkdownLabelText(anyTranslation(label, locale).text),
          versionOf: (wording: LocalizedString, textLocale: LocaleTag) => {
            const shown = anyTranslation(wording, textLocale);
            return { message: shown.text, locale: shown.locale };
          },
          defaultNodeLabel: () => english,
        },
      };
    }
    const { localization, resolutionOrder, format, locale } = state;
    return {
      locale,
      formatters: {
        ...shared,
        format: contentFormatFor(locale),
        resolveLabel: (label: LocalizedString) => {
          const option = resolveText(label, localization, resolutionOrder);
          // An option's label is markdown; a value is only ever text.
          return getMarkdownLabelText(format(option.locale, option.text));
        },
        // A translatable string that text shows as a value, in the language
        // of the text that shows it when it has one there, else as any
        // protocol text falls back.
        versionOf: (wording: LocalizedString, textLocale: LocaleTag) => {
          const shown = resolveText(wording, localization, [
            textLocale,
            ...resolutionOrder,
          ]);
          return { message: shown.text, locale: shown.locale };
        },
        defaultNodeLabel: keptByLocale((textLocale) =>
          defaultNodeLabelMessage({
            interfaceText,
            localization,
            suppliedWording: SUPPLIED_WORDING,
            locale: textLocale,
          }),
        ),
      },
    };
  }, [state, interfaceText, intl]);
}

/**
 * The translation of protocol text that the interview shows, as it is
 * written: the message, unformatted, and the language it is in. For text
 * that is read before it is shown (a document's logic blocks and fields;
 * see `ContentDocument`).
 */
export function useResolveLocalizedSource(): (
  value: LocalizedString,
) => Readonly<{ text: string; locale: LocaleTag }> {
  const { localization, resolutionOrder } = useProtocolLocalizationState();
  return useCallback(
    (value: LocalizedString) => {
      const { text, locale } = resolveText(
        value,
        localization,
        resolutionOrder,
      );
      return { text, locale };
    },
    [localization, resolutionOrder],
  );
}

export function useLocalizedString(
  value: LocalizedString,
): ResolvedProtocolText {
  const resolve = useResolveLocalizedString();
  return useMemo(() => resolve(value), [resolve, value]);
}

/**
 * `useLocalizedString` for a setting the stage shows only under some
 * configurations (see `StageWording`): its text, or undefined where the
 * stage does not show it.
 */
export function useOptionalLocalizedText(
  value: LocalizedString | undefined,
): string | undefined {
  const resolve = useResolveLocalizedString();
  return useMemo(
    () => (value === undefined ? undefined : resolve(value).text),
    [resolve, value],
  );
}

/**
 * `useResolveLocalizedString` for a localized message (see
 * `localizedMessage`): the translation is chosen the same way, then
 * formatted with `values` in the language it is written in, so its plural
 * rules are that language's.
 */
export function useResolveLocalizedMessage(): (
  value: LocalizedString,
  values: LocalizedMessageValues,
) => ResolvedLocalizedString {
  const { localization, resolutionOrder, format } =
    useProtocolLocalizationState();
  return useCallback(
    (value: LocalizedString, values: LocalizedMessageValues) => {
      const resolved = resolveText(value, localization, resolutionOrder);
      return {
        ...resolved,
        text: format(resolved.locale, resolved.text, values),
      };
    },
    [localization, resolutionOrder, format],
  );
}

/**
 * `useResolveLocalizedMessage` for text a correction added to the interview,
 * which no protocol holds: `wording` is Network Canvas's own, by the language
 * it is written in, and the language shown is the first the participant
 * would be shown that it has wording in, or else the protocol's fallback
 * language (see `resolveAddedText`). Undefined where there is none to show.
 */
export function useResolveAddedText(): (
  wording: Readonly<Record<LocaleTag, string>>,
  values: LocalizedMessageValues,
) => Readonly<{ text: string; locale: LocaleTag }> | undefined {
  const { localization, resolutionOrder, format } =
    useProtocolLocalizationState();
  return useCallback(
    (wording: Readonly<Record<LocaleTag, string>>, values) => {
      const resolved = resolveAddedText(wording, localization, resolutionOrder);
      return resolved === undefined
        ? undefined
        : {
            locale: resolved.locale,
            text: format(resolved.locale, resolved.text, values),
          };
    },
    [localization, resolutionOrder, format],
  );
}

/**
 * The values a message's parts are made with: a value shown as it is, a
 * number, or a list of values, shown joined as the language joins a list
 * ("Ava, Ben and Cal"), each item a value of its own.
 */
export type LocalizedMessagePartValues = Readonly<
  Record<string, string | number | readonly string[]>
>;

/**
 * A message held in `locale`, with each value it shows kept apart from
 * its words, so that it can be marked out as a value the interview filled
 * in. A select or plural is decided by the value it is on; a number a plural
 * shows is written as the language writes numbers, among the words.
 */
export const localizedMessageParts = (
  message: string,
  locale: LocaleTag,
  values: LocalizedMessagePartValues,
): readonly DynamicTextPart[] => {
  const stateOf = (name: string): DynamicValueState => {
    const shown = values[name];
    if (shown === undefined) return { missing: true };
    if (typeof shown === 'number') return { missing: false, count: shown };
    return typeof shown === 'string'
      ? { missing: false, case: shown }
      : { missing: false };
  };
  const { formatNumber } = contentFormatFor(locale);
  const lists = new Intl.ListFormat(locale, {
    type: 'conjunction',
    style: 'long',
  });
  return dynamicMessageParts(message, locale, stateOf).flatMap(
    (part): DynamicTextPart[] => {
      if (typeof part === 'string') return [part];
      const shown = values[part.argument];
      if (typeof shown === 'number') return [formatNumber(shown)];
      if (shown === undefined || typeof shown === 'string') {
        return [{ name: part.argument, text: shown ?? '' }];
      }
      return lists
        .formatToParts(shown)
        .map((item) =>
          item.type === 'element'
            ? { name: part.argument, text: item.value }
            : item.value,
        );
    },
  );
};

/**
 * `useResolveLocalizedMessage`, with each value the message shows kept apart
 * from its words (see `localizedMessageParts`).
 */
export function useResolveLocalizedMessageParts(): (
  value: LocalizedString,
  values: LocalizedMessagePartValues,
) => readonly DynamicTextPart[] {
  const { localization, resolutionOrder } = useProtocolLocalizationState();
  return useCallback(
    (value: LocalizedString, values: LocalizedMessagePartValues) => {
      const { text, locale } = resolveText(
        value,
        localization,
        resolutionOrder,
      );
      return localizedMessageParts(text, locale, values);
    },
    [localization, resolutionOrder],
  );
}
