import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import {
  markdownElementsFor,
  type MarkdownBlockImages,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import {
  type BlockMarkdown,
  DynamicMessageSummary,
} from '@codaco/protocol-builder/fields/dynamicText/DynamicMessageSummary';
import type { DynamicMessageSite } from '@codaco/protocol-builder/fields/dynamicText/messageSite';
import {
  fallbackDependsOnBrowser,
  resolveDeclaredTranslation,
  resolveTranslation,
} from '@codaco/protocol-builder/localization/localizedText';
import {
  type ContextualBinding,
  getLocaleMetadata,
  interfaceTextValueContext,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  messageShowsValues,
  messageText,
  sortByLanguageName,
} from '@codaco/protocol-validation';
import { LineInParagraph } from '~/components/LineInParagraph';
import { useLanguageName } from '~/components/Localization/useLanguageName';

import SummaryContext from './SummaryContext';

const messages = defineMessages({
  defaultLanguage: {
    id: 'architect.protocolSummary.translations.defaultLanguage',
    defaultMessage: 'Default',
    description:
      'Badge beside the protocol’s default language in the printable protocol summary: in the list of the protocol’s languages on its cover, and beside each text, which the summary lists in every protocol language.',
  },
  notTranslated: {
    id: 'architect.protocolSummary.translations.notTranslated',
    defaultMessage: 'Not translated yet. Participants see it in {language}.',
    description:
      'Shown in the printable protocol summary beside a language that a text has no translation in, when participants using that language are certain to see it in another language instead: a closely related language, such as Brazilian Portuguese for European Portuguese, or the only language the text is written in. language is that language’s name.',
  },
  notTranslatedUnlessBrowserLists: {
    id: 'architect.protocolSummary.translations.notTranslatedUnlessBrowserLists',
    defaultMessage:
      'Not translated yet. Participants see it in {language}, unless their browser also lists a language that has a translation.',
    description:
      'Shown in the printable protocol summary beside a language that a text has no translation in, nor in a closely related language. Participants using that language see the text in another language their web browser lists, when the text has a translation in one, and otherwise in language: the protocol’s default language, or failing that another of its languages.',
  },
});

const languageAttributes = (locale: LocaleTag) => ({
  lang: locale,
  dir: getLocaleMetadata(locale).direction,
});

// The language of the translation being drawn, for what is drawn inside it
// in the interface's words (a file placed in a page) and has protocol text
// of its own to mark.
const TranslationLanguageContext = createContext<LocaleTag | undefined>(
  undefined,
);

/**
 * `lang` and `dir` of the translation being drawn, for protocol text drawn
 * inside something that is itself in the interface's language; nothing
 * outside a translation.
 */
export const useTranslationLanguage = () => {
  const locale = useContext(TranslationLanguageContext);
  return locale === undefined ? {} : languageAttributes(locale);
};

/** The language of the translation being drawn; undefined outside one. */
export const useTranslationLocale = () =>
  useContext(TranslationLanguageContext);

/** How a field of a form is drawn where its form's text places it. */
type FieldSummary = (fieldId: string) => ReactNode;

type SummaryTextProps = {
  value: LocalizedString | undefined;
};

/**
 * How a text is written: plain, or markdown of one line or of several. One
 * line is drawn with what the editor offers for one line (bold and italics),
 * as the interview draws it.
 */
type Format = 'plain' | 'markdown-line' | 'markdown-lines';

/** How markdown that holds files as blocks is drawn where it shows values. */
const blockMarkdownWith = (
  blockImages: MarkdownBlockImages | undefined,
): BlockMarkdown | undefined =>
  blockImages === undefined
    ? undefined
    : { allowedElements: markdownElementsFor(false), blockImages };

/** Whether the protocol has more than one language. */
export const useMultilingualSummary = () => {
  const { protocol } = useContext(SummaryContext);
  return protocol.localization.locales.length > 1;
};

/** The protocol's languages, alphabetical by the name the reader sees. */
export const useSummaryLanguages = () => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const { protocol } = useContext(SummaryContext);
  return sortByLanguageName(
    protocol.localization.locales,
    languageName,
    intl.locale,
  );
};

/**
 * Resolves protocol text in the protocol's default language, falling back
 * exactly as the interview does for a participant who chose that language.
 */
export const useDefaultLanguageText = () => {
  const { protocol } = useContext(SummaryContext);
  return useCallback(
    (value: LocalizedString | undefined) =>
      resolveDeclaredTranslation(value, protocol.localization),
    [protocol.localization],
  );
};

/**
 * Protocol text in the default language, marked with the language of the
 * translation shown. For text that names something whose every translation the
 * summary lists where it is defined: a stage named in the contents, say.
 */
export const DefaultLanguageText = ({ value }: SummaryTextProps) => {
  const resolved = useDefaultLanguageText()(value);
  if (!resolved) return null;
  return <span {...languageAttributes(resolved.lang)}>{resolved.text}</span>;
};

export const DefaultLanguageBadge = () => {
  const intl = useAppIntl();
  return (
    <Badge render={<span />} size="sm" tone="primary">
      {intl.formatMessage(messages.defaultLanguage)}
    </Badge>
  );
};

/**
 * What the text of the stage being summarized can show, for text that shows
 * values the interview fills in. Undefined outside a stage.
 */
export const SummaryDynamicValuesContext = createContext<
  DynamicMessageSite | undefined
>(undefined);

/**
 * One translation. Text that shows values reads with each value as a pill,
 * and its logic as the versions it chooses between.
 */
const TranslationText = ({
  text,
  format,
  locale,
  site,
  blockImages,
  fieldSummary,
}: {
  text: string;
  format: Format;
  locale: LocaleTag;
  /** What the text can show, where it is not the stage's text. */
  site: DynamicMessageSite | undefined;
  blockImages: MarkdownBlockImages | undefined;
  fieldSummary?: FieldSummary;
}) => {
  const stageSite = useContext(SummaryDynamicValuesContext);
  const dynamicSite = site ?? stageSite;
  // The text of a form places its fields, which only the summary of text
  // with values draws; it is never drawn as plain markdown.
  if (
    dynamicSite !== undefined &&
    (fieldSummary !== undefined || messageShowsValues(text))
  ) {
    return (
      <LineInParagraph singleLine={format === 'markdown-line'}>
        <DynamicMessageSummary
          message={text}
          markdown={format !== 'plain'}
          multiline={format === 'markdown-lines'}
          blockMarkdown={blockMarkdownWith(blockImages)}
          locale={locale}
          site={dynamicSite}
          fieldSummary={fieldSummary}
        />
      </LineInParagraph>
    );
  }
  const literal = messageText(text);
  // The words go to the renderer as they are stored, as the interview gives
  // them to it and as text with values reaches it above: the stored markdown
  // is already escaped by whatever wrote it, so rewriting it here could only
  // make the summary read differently from the participant's screen (a file
  // whose address is written between angle brackets read as its source).
  return format !== 'plain' ? (
    <LineInParagraph singleLine={format === 'markdown-line'}>
      <RenderMarkdown
        allowedElements={markdownElementsFor(format !== 'markdown-lines')}
        blockImages={blockImages}
        render={<span />}
      >
        {literal}
      </RenderMarkdown>
    </LineInParagraph>
  ) : (
    literal
  );
};

/** One translation, its language known to what is drawn inside it. */
const TranslationContent = (props: ComponentProps<typeof TranslationText>) => (
  <TranslationLanguageContext.Provider value={props.locale}>
    <TranslationText {...props} />
  </TranslationLanguageContext.Provider>
);

/**
 * What participants using `locale` see in place of the missing translation:
 * only a closely related language, or the only translation there is, is
 * certain, since Architect cannot know which other languages a browser lists.
 */
const MissingTranslation = ({
  value,
  locale,
}: {
  value: LocalizedString;
  locale: LocaleTag;
}) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const { protocol } = useContext(SummaryContext);
  const shown = resolveTranslation(value, protocol.localization, locale);
  if (shown.lang === undefined) return null;
  return (
    <span className="text-current/65 italic">
      {intl.formatMessage(
        fallbackDependsOnBrowser(value, protocol.localization, shown)
          ? messages.notTranslatedUnlessBrowserLists
          : messages.notTranslated,
        { language: languageName(shown.lang) },
      )}
    </span>
  );
};

/** Every translation of a text, one protocol language per row. */
const Translations = ({
  value,
  format,
  site,
  blockImages,
  fieldSummary,
}: {
  value: LocalizedString;
  format: Format;
  site: DynamicMessageSite | undefined;
  blockImages: MarkdownBlockImages | undefined;
  fieldSummary: FieldSummary | undefined;
}) => {
  const languageName = useLanguageName();
  const { protocol } = useContext(SummaryContext);
  const locales = useSummaryLanguages();

  return (
    <dl className="m-0 flex flex-col gap-2">
      {locales.map((locale) => {
        const message = value[locale];
        return (
          // The language and its text wrap onto two lines where the column is
          // too narrow for both, such as in a table cell.
          <div
            key={locale}
            className="flex break-inside-avoid flex-wrap items-baseline gap-x-4 gap-y-0.5"
          >
            <dt className="flex w-40 flex-none flex-wrap items-center gap-1 text-xs font-semibold text-current/70">
              {languageName(locale)}
              {locale === protocol.localization.defaultLocale && (
                <DefaultLanguageBadge />
              )}
            </dt>
            {message === undefined ? (
              <dd className="m-0 min-w-[min(12rem,100%)] flex-1">
                <MissingTranslation value={value} locale={locale} />
              </dd>
            ) : (
              <dd
                {...languageAttributes(locale)}
                className="m-0 min-w-[min(12rem,100%)] flex-1"
              >
                <TranslationContent
                  text={message}
                  format={format}
                  locale={locale}
                  site={site}
                  blockImages={blockImages}
                  fieldSummary={fieldSummary}
                />
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
};

/**
 * Protocol text as the summary shows it: plainly, marked with its language, in
 * a protocol with one language, and otherwise in every protocol language. A
 * text with no translation in any declared language reads as absent.
 */
const LocalizedText = ({
  value,
  format,
  site,
  blockImages,
  fieldSummary,
}: SummaryTextProps & {
  format: Format;
  site?: DynamicMessageSite;
  blockImages?: MarkdownBlockImages;
  fieldSummary?: FieldSummary;
}) => {
  const multilingual = useMultilingualSummary();
  const resolved = useDefaultLanguageText()(value);
  if (!resolved || value === undefined) return null;
  const text = value[resolved.lang];
  if (text === undefined) return null;
  if (multilingual) {
    return (
      <Translations
        value={value}
        format={format}
        site={site}
        blockImages={blockImages}
        fieldSummary={fieldSummary}
      />
    );
  }
  return (
    <span {...languageAttributes(resolved.lang)}>
      <TranslationContent
        text={text}
        format={format}
        locale={resolved.lang}
        site={site}
        blockImages={blockImages}
        fieldSummary={fieldSummary}
      />
    </span>
  );
};

/**
 * One translation of a text written in markdown of one line, for something
 * drawn inside a translation of another text (a field of a form): what
 * participants using `locale` read, or that it is not translated yet.
 */
export const SummaryLineIn = ({
  value,
  locale,
}: SummaryTextProps & { locale: LocaleTag }) => {
  const text = value?.[locale];
  if (value === undefined) return null;
  if (text === undefined) {
    return <MissingTranslation value={value} locale={locale} />;
  }
  return (
    <span {...languageAttributes(locale)}>
      <TranslationContent
        text={text}
        format="markdown-line"
        locale={locale}
        site={undefined}
        blockImages={undefined}
      />
    </span>
  );
};

export const SummaryText = ({ value }: SummaryTextProps) => (
  <LocalizedText value={value} format="plain" />
);

export const SummaryMarkdown = ({
  value,
  multiline = false,
  blockImages,
  fieldSummary,
}: SummaryTextProps & {
  /** Whether the text's field holds several lines, as its schema declares. */
  multiline?: boolean;
  /** How a file the text holds as a block is drawn; without it, it is not. */
  blockImages?: MarkdownBlockImages;
  /** For the text of a form: how each field that it places is drawn. */
  fieldSummary?: FieldSummary;
}) => (
  <LocalizedText
    value={value}
    format={multiline ? 'markdown-lines' : 'markdown-line'}
    blockImages={blockImages}
    fieldSummary={fieldSummary}
  />
);

/**
 * How built-in wording is written and the contextual attributes that it can
 * show, as the protocol schema declares them (`collectLocalizedStrings`), so
 * the summary shows it as the stage editor and the translation table do.
 */
export type SummaryWordingSite = Readonly<{
  format: LocalizedStringFormat;
  lines: LocalizedTextLines;
  contextualValues?: ContextualBinding;
}>;

/**
 * Built-in wording: what a stage shows, which can show the stage's values
 * and its contextual attributes, or interface text (`interfaceText`), which
 * belongs to no stage and shows only its contextual attributes and the
 * interview attributes.
 */
export const SummaryWording = ({
  value,
  wording,
  interfaceText = false,
}: SummaryTextProps & {
  wording: SummaryWordingSite | undefined;
  interfaceText?: boolean;
}) => {
  const stageSite = useContext(SummaryDynamicValuesContext);
  const { protocol } = useContext(SummaryContext);
  const contextual = wording?.contextualValues;
  const site: DynamicMessageSite | undefined = interfaceText
    ? { context: interfaceTextValueContext(contextual, protocol.codebook) }
    : stageSite === undefined || contextual === undefined
      ? stageSite
      : { ...stageSite, context: { ...stageSite.context, contextual } };
  const format: Format =
    wording?.format !== 'markdown'
      ? 'plain'
      : wording.lines === 'multiple'
        ? 'markdown-lines'
        : 'markdown-line';
  return <LocalizedText value={value} format={format} site={site} />;
};
