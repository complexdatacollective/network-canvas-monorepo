import {
  ArrowRightLeft,
  Check,
  Pencil,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  useId,
  useMemo,
  useRef,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type LocaleCoverage,
  localizationCoverageOf,
} from '@codaco/protocol-builder-core/derived/translationRows';
import {
  needsFallbackLanguage,
  sortByLanguageName,
  SUPPLIED_LANGUAGES,
} from '@codaco/protocol-validation';

import { useLanguageName } from '../display/useLanguageName.ts';
import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import { ReadOnlyReason, useReadOnlyReason } from '../host/ReadOnlyReason.tsx';
import { describeLanguage } from './languageChoices.ts';
import {
  type OpenStageDraft,
  type ReturnFocus,
  useLanguageActions,
} from './useLanguageActions.tsx';

const messages = defineMessages({
  defaultLanguage: {
    id: 'protocolBuilder.languages.languageList.defaultLanguage',
    defaultMessage: 'Default language',
    description:
      'Label of the list above the protocol languages that chooses which of them is the default.',
  },
  defaultLanguageHint: {
    id: 'protocolBuilder.languages.languageList.defaultLanguageHint',
    defaultMessage:
      'Participants see this language wherever there is no translation in a language they use.',
    description:
      'Hint under the list that chooses the protocol’s default language, saying what the default language does.',
  },
  fallbackLanguage: {
    id: 'protocolBuilder.languages.languageList.fallbackLanguage',
    defaultMessage: 'Fallback language',
    description:
      'Label of the list, under the default language, that chooses the protocol’s fallback language. It is shown only while the protocol’s default language is one Network Canvas has no built-in wording in (for example Swahili or Mexican Spanish). It lists the languages Network Canvas has built-in wording in.',
  },
  fallbackLanguageHint: {
    id: 'protocolBuilder.languages.languageList.fallbackLanguageHint',
    defaultMessage:
      'Network Canvas has no built-in wording in {language}. When an update adds text to the interview, such as a new message, this protocol has no translation of it, and participants see that text in the language you choose here.',
    description:
      'Hint under the list that chooses the protocol’s fallback language, saying when participants see that language. Built-in wording is the text Network Canvas supplies, such as button labels and messages. language is the name of the protocol’s default language, for example “Swahili”.',
  },
  fallbackLanguagePlaceholder: {
    id: 'protocolBuilder.languages.languageList.fallbackLanguagePlaceholder',
    defaultMessage: 'Choose a language…',
    description:
      'Placeholder of the list that chooses the protocol’s fallback language, shown while none has been chosen.',
  },
  fallbackLanguageRequired: {
    id: 'protocolBuilder.languages.languageList.fallbackLanguageRequired',
    defaultMessage:
      'Choose a fallback language. The protocol can’t be downloaded until you do.',
    description:
      'Error shown under the list that chooses the protocol’s fallback language while none has been chosen.',
  },
  addLanguages: {
    id: 'protocolBuilder.languages.languageList.addLanguages',
    defaultMessage: 'Add languages',
    description: 'Button that opens the dialog for adding languages.',
  },
  openTable: {
    id: 'protocolBuilder.languages.languageList.openTable',
    defaultMessage: 'Open translation table',
    description:
      'Link under the list of protocol languages to the translation table, which shows every participant-facing localized string beside its translation into each language.',
  },
  defaultBadge: {
    id: 'protocolBuilder.languages.languageList.defaultBadge',
    defaultMessage: 'Default',
    description: 'Badge marking the default language of a protocol.',
  },
  changeLanguage: {
    id: 'protocolBuilder.languages.languageList.changeLanguage',
    defaultMessage: 'Change {language} to a different language',
    description:
      'Accessible name and tooltip of the button, with a two-way arrows icon, in a protocol language’s row. It opens a dialog that records the translations written in that language as another language, for translations recorded under the wrong one. language is the language name.',
  },
  editTranslations: {
    id: 'protocolBuilder.languages.languageList.editTranslations',
    defaultMessage: 'Edit {language} translations',
    description:
      'Accessible name and tooltip of the edit button, with a pencil icon, in a protocol language’s row. It opens the translation table showing that language beside the default language, where its translations can be written and changed. language is the language name.',
  },
  coverage: {
    id: 'protocolBuilder.languages.languageList.coverage',
    defaultMessage:
      '{translated, number} of {total, plural, one {# string} other {# strings}} translated',
    description:
      'How much of a protocol is translated into one language. total is the number of localized strings in the protocol.',
  },
  noText: {
    id: 'protocolBuilder.languages.languageList.noText',
    defaultMessage: 'There is nothing to translate yet.',
    description: 'Shown instead of translation progress in an empty protocol.',
  },
  missingBadge: {
    id: 'protocolBuilder.languages.languageList.missingBadge',
    defaultMessage: 'Missing translations',
    description:
      'Badge on a protocol language that some localized strings have not been translated into yet.',
  },
  defaultNote: {
    id: 'protocolBuilder.languages.languageList.defaultNote',
    defaultMessage:
      'To remove the default language, make another language the default first.',
    description:
      'Tooltip and accessible description of the unavailable delete button of the default language, saying why it cannot be removed.',
  },
  strandedNote: {
    id: 'protocolBuilder.languages.languageList.strandedNote',
    defaultMessage:
      '{count, plural, one {# string has a translation only in {language}. Translate it into another language before removing {language}.} other {# strings have a translation only in {language}. Translate them into another language before removing {language}.}}',
    description:
      'Tooltip and accessible description of the unavailable delete button of a language, saying why it cannot be removed: some localized strings have no translation in another language.',
  },
});

type ProtocolLanguagesProps = {
  /** A stage open in the stage editor, which every change has to reach too. */
  draft?: OpenStageDraft;
};

/**
 * The protocol's languages and every change that can be made to them, for
 * whichever page shows them.
 */
export const ProtocolLanguages = (props: ProtocolLanguagesProps) => (
  <ReadOnlyReason>
    <LanguageControls {...props} />
  </ReadOnlyReason>
);

type LanguageSelectProps = Omit<
  ComponentProps<typeof UnconnectedField<typeof NativeSelectField>>,
  'component' | 'onChange'
> &
  Readonly<{ onChoose: (locale: string) => void }>;

/**
 * A list of languages. A native list cannot be read-only, and a disabled one
 * cannot have focus. While the protocol can only be read, the list therefore
 * has focus and says why, but does not open or change.
 */
const LanguageSelect = ({ hint, onChoose, ...props }: LanguageSelectProps) => {
  const readOnly = useReadOnlyReason();
  return (
    <Tooltip disabled={readOnly === undefined}>
      <TooltipTrigger
        render={
          // Spaced from what follows as a field is (`fieldSpacingVariants`).
          <div className="not-last:mb-8">
            <UnconnectedField
              {...props}
              component={NativeSelectField}
              hint={
                <>
                  {hint}
                  {readOnly !== undefined && (
                    <span className="sr-only"> {readOnly.text}</span>
                  )}
                </>
              }
              {...(readOnly !== undefined && {
                'aria-disabled': true,
                'className': 'cursor-not-allowed opacity-50',
                'onMouseDown': (event: MouseEvent<HTMLSelectElement>) => {
                  event.preventDefault();
                  event.currentTarget.focus();
                },
                'onKeyDown': (event: KeyboardEvent<HTMLSelectElement>) => {
                  if (event.key !== 'Tab') event.preventDefault();
                },
              })}
              onChange={(locale) => {
                if (readOnly === undefined && typeof locale === 'string') {
                  onChoose(locale);
                }
              }}
            />
          </div>
        }
      />
      <TooltipContent className="max-w-64">{readOnly?.text}</TooltipContent>
    </Tooltip>
  );
};

const LanguageControls = ({ draft }: ProtocolLanguagesProps) => {
  const intl = useAppIntl();
  const { links } = useEditorHost();
  const readOnly = useReadOnlyReason();
  const { locales, defaultLocale, fallbackLocale } = useEditorProtocol(
    (protocol) => protocol.localization,
  );
  const coverage = useEditorProtocol(localizationCoverageOf);
  const languageName = useLanguageName();
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const {
    addLanguages,
    changeLanguage,
    removeLanguage,
    removalImpact,
    setDefaultLanguage,
    setFallbackLanguage,
  } = useLanguageActions(addButtonRef, draft);
  const sortedLocales = useMemo(
    () => sortByLanguageName(locales, languageName, intl.locale),
    [intl.locale, languageName, locales],
  );

  // The languages Network Canvas has built-in wording in, any of which can
  // be the fallback language whether or not the protocol declares it.
  const fallbackChoices = useMemo(
    () => sortByLanguageName(SUPPLIED_LANGUAGES, languageName, intl.locale),
    [intl.locale, languageName],
  );

  const coverageByLocale = useMemo(
    () => new Map(coverage.locales.map((entry) => [entry.locale, entry])),
    [coverage],
  );

  const removalImpacts = useMemo(
    () => new Map(locales.map((locale) => [locale, removalImpact(locale)])),
    [locales, removalImpact],
  );

  // The translation table belongs to the Languages page, so the stage editor
  // does not offer it.
  const showTable = draft === undefined;

  return (
    <>
      {locales.length > 1 && (
        <LanguageSelect
          name="default-language"
          label={intl.formatMessage(messages.defaultLanguage)}
          hint={intl.formatMessage(messages.defaultLanguageHint)}
          options={sortedLocales.map((locale) => ({
            value: locale,
            label: languageName(locale),
          }))}
          value={defaultLocale}
          onChoose={setDefaultLanguage}
        />
      )}
      {/* Shown with a single language too: a protocol written only in a
          language Network Canvas has no wording in needs one as well. */}
      {needsFallbackLanguage({ defaultLocale, locales }) && (
        <LanguageSelect
          name="fallback-language"
          label={intl.formatMessage(messages.fallbackLanguage)}
          hint={intl.formatMessage(messages.fallbackLanguageHint, {
            language: languageName(defaultLocale),
          })}
          required
          // Offered only until a language is chosen: a protocol that needs a
          // fallback language cannot go back to having none.
          placeholder={
            fallbackLocale === undefined
              ? intl.formatMessage(messages.fallbackLanguagePlaceholder)
              : undefined
          }
          options={fallbackChoices.map((locale) => ({
            value: locale,
            label: languageName(locale),
          }))}
          value={fallbackLocale}
          errors={
            fallbackLocale === undefined
              ? [intl.formatMessage(messages.fallbackLanguageRequired)]
              : undefined
          }
          showErrors={fallbackLocale === undefined}
          onChoose={setFallbackLanguage}
        />
      )}
      <ul className="divide-outline flex flex-col divide-y">
        {sortedLocales.map((locale) => {
          const entry = coverageByLocale.get(locale);
          if (!entry) return null;
          return (
            <LanguageRow
              key={locale}
              entry={entry}
              total={entry.total}
              strandedCount={
                removalImpacts.get(locale)?.strandedStrings.length ?? 0
              }
              onEdit={
                showTable
                  ? () =>
                      links.navigate({
                        page: 'translations',
                        missing: { kind: 'all' },
                        focusedLocale: locale,
                      })
                  : undefined
              }
              onChange={(returnFocus) => changeLanguage(locale, returnFocus)}
              onRemove={(returnFocus) => removeLanguage(locale, returnFocus)}
            />
          );
        })}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        {/* Shown with a single language too: the table is where the
            protocol's own words for the interface, such as its error
            message, are edited. */}
        {showTable && (
          <Button asChild color="primary" icon={<Table2 aria-hidden />}>
            <links.Link
              place={{ page: 'translations', missing: { kind: 'all' } }}
            >
              {intl.formatMessage(messages.openTable)}
            </links.Link>
          </Button>
        )}
        <Tooltip disabled={readOnly === undefined}>
          <TooltipTrigger
            render={
              <Button
                ref={addButtonRef}
                icon={<Plus aria-hidden />}
                aria-disabled={readOnly !== undefined || undefined}
                aria-describedby={readOnly?.id}
                onClick={() => {
                  if (readOnly === undefined) void addLanguages();
                }}
              >
                {intl.formatMessage(messages.addLanguages)}
              </Button>
            }
          />
          <TooltipContent className="max-w-64">{readOnly?.text}</TooltipContent>
        </Tooltip>
      </div>
    </>
  );
};

type LanguageRowProps = {
  entry: LocaleCoverage;
  total: number;
  strandedCount: number;
  /** Opens the translation table on this language, where it is offered. */
  onEdit?: () => void;
  onChange: (returnFocus: ReturnFocus) => Promise<void>;
  onRemove: (returnFocus: ReturnFocus) => Promise<void>;
};

const LanguageRow = ({
  entry,
  total,
  strandedCount,
  onEdit,
  onChange,
  onRemove,
}: LanguageRowProps) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const readOnly = useReadOnlyReason();
  const changeButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  const removalReasonId = useId();
  const { locale, isDefault, translated, missing } = entry;
  const isComplete = total > 0 && translated === total;
  const language = languageName(locale);
  const own = describeLanguage(locale, intl.locale);
  const removalBlockedReason = isDefault
    ? intl.formatMessage(messages.defaultNote)
    : strandedCount > 0
      ? intl.formatMessage(messages.strandedNote, {
          count: strandedCount,
          language,
        })
      : null;
  const cannotRemove = readOnly?.text ?? removalBlockedReason;

  return (
    <li className="flex items-start gap-4 py-5">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-lg font-semibold">{language}</span>
          {own.autonym !== language && (
            <span
              lang={own.locale}
              dir={own.direction}
              className="text-current/70"
            >
              {own.autonym}
            </span>
          )}
          <Badge render={<span />} size="sm" appearance="outline" mono>
            {locale}
          </Badge>
          {isDefault && (
            <Badge render={<span />} size="sm" tone="primary">
              {intl.formatMessage(messages.defaultBadge)}
            </Badge>
          )}
          {total > 0 && missing > 0 && (
            <Badge render={<span />} size="sm" tone="warning">
              {intl.formatMessage(messages.missingBadge)}
            </Badge>
          )}
        </div>
        {total === 0 ? (
          <Paragraph emphasis="muted" margin="none">
            {intl.formatMessage(messages.noText)}
          </Paragraph>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="w-40">
              <ProgressBar
                orientation="horizontal"
                percentProgress={(translated / total) * 100}
                nudge={false}
                tone="info"
                // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text
                label={`${language} translation progress`}
              />
            </div>
            <span className="flex items-center gap-1 text-sm">
              {isComplete && (
                <Check aria-hidden className="text-success size-4 shrink-0" />
              )}
              {intl.formatMessage(messages.coverage, { translated, total })}
            </span>
          </div>
        )}
      </div>
      {onEdit && (
        <Tooltip>
          <TooltipTrigger
            render={
              <IconButton
                variant="text"
                aria-label={intl.formatMessage(messages.editTranslations, {
                  language,
                })}
                icon={<Pencil aria-hidden />}
                onClick={onEdit}
              />
            }
          />
          <TooltipContent side="inline-start" className="max-w-64">
            {intl.formatMessage(messages.editTranslations, { language })}
          </TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              ref={changeButtonRef}
              variant="text"
              aria-label={intl.formatMessage(messages.changeLanguage, {
                language,
              })}
              icon={<ArrowRightLeft aria-hidden />}
              aria-disabled={readOnly !== undefined || undefined}
              aria-describedby={readOnly?.id}
              onClick={() => {
                if (readOnly !== undefined) return;
                void onChange(() => changeButtonRef.current);
              }}
            />
          }
        />
        <TooltipContent side="inline-start" className="max-w-64">
          {readOnly?.text ??
            intl.formatMessage(messages.changeLanguage, { language })}
        </TooltipContent>
      </Tooltip>
      {/* An unavailable button stays focusable (aria-disabled rather than
          disabled), so its reason reaches keyboard and pointer users as a
          tooltip and screen readers as its description. */}
      <Tooltip disabled={cannotRemove === null}>
        <TooltipTrigger
          render={
            <IconButton
              ref={removeButtonRef}
              variant="text"
              aria-label={`Remove ${language}`}
              lang="en"
              aria-disabled={cannotRemove !== null || undefined}
              aria-describedby={
                readOnly?.id ??
                (removalBlockedReason === null ? undefined : removalReasonId)
              }
              icon={<Trash2 aria-hidden />}
              onClick={() => {
                if (cannotRemove !== null) return;
                void onRemove(() => removeButtonRef.current);
              }}
            />
          }
        />
        {cannotRemove !== null && (
          <TooltipContent side="inline-start" className="max-w-64">
            {cannotRemove}
          </TooltipContent>
        )}
      </Tooltip>
      {removalBlockedReason !== null && (
        <span id={removalReasonId} hidden>
          {removalBlockedReason}
        </span>
      )}
    </li>
  );
};
