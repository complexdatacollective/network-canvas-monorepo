import { ArrowRightLeft, Check, Plus, Trash2 } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';

import { Alert } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type CurrentProtocol,
  type LocaleTag,
  needsFallbackLanguage,
  sortByLanguageName,
  SUPPLIED_LANGUAGES,
  suppliedBaseLanguage,
} from '@codaco/protocol-validation';

import { describeLanguage, getLanguageChoices } from './languageChoices.ts';
import { DISPLAY_LOCALE, languageName } from './languageNaming.ts';
import { chosenLanguages, LanguagePicker } from './LanguagePicker.tsx';
import {
  addLocales,
  changeLocale,
  removalImpactIn,
  removeLocale,
  setDefaultLocale,
  setFallbackLocale,
} from './localeOperations.ts';
import type { LocalizationCoverage } from './translationRows.ts';
import { useLanguageChange } from './useProtocolLanguages.ts';

const byName = (locales: readonly LocaleTag[]) =>
  sortByLanguageName(locales, languageName, DISPLAY_LOCALE);

type ReturnFocus = () => HTMLElement | null;

export default function LanguagesPanel({
  protocol,
  coverage,
  readOnly,
  unsavedTranslations,
  onEditLanguage,
}: Readonly<{
  protocol: CurrentProtocol;
  coverage: LocalizationCoverage;
  readOnly: boolean;
  unsavedTranslations: boolean;
  onEditLanguage: (locale: LocaleTag) => void;
}>) {
  const { openDialog, confirm } = useDialog();
  const { announce } = useAccessibilityAnnouncements();
  const change = useLanguageChange();
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState('');
  const { locales, defaultLocale, fallbackLocale } = protocol.localization;
  const sorted = useMemo(() => byName(locales), [locales]);
  const fallbackChoices = useMemo(() => byName(SUPPLIED_LANGUAGES), []);

  const refusedForDrafts = () => {
    if (!unsavedTranslations) return false;
    const message =
      'Save or discard the changes in the translation table before changing the protocol’s languages.';
    setNotice(message);
    announce(message);
    return true;
  };

  const run = async (
    operation: Parameters<typeof change>[0],
    done: string,
  ): Promise<string | undefined> => {
    if (refusedForDrafts()) return undefined;
    const problem = await change(operation);
    setNotice(problem ?? '');
    announce(problem ?? done);
    return problem;
  };

  const available = () =>
    getLanguageChoices(DISPLAY_LOCALE).filter(
      (choice) => !locales.includes(choice.locale),
    );

  const offerBaseLanguages = async (chosen: readonly LocaleTag[]) => {
    const added: LocaleTag[] = [];
    const offered = new Set<LocaleTag>([...locales, ...chosen]);
    for (const locale of chosen) {
      const baseLocale = suppliedBaseLanguage(locale);
      if (baseLocale === undefined || offered.has(baseLocale)) continue;
      offered.add(baseLocale);
      const language = languageName(locale);
      const base = languageName(baseLocale);
      const accepted = await confirm({
        title: `Also add ${base}?`,
        description: `Network Canvas has built-in wording, such as button labels and the closing screen, in ${base} but not in ${language}. If you also add ${base}, participants using ${language} see the ${base} wording wherever you haven’t written your own.`,
        confirmLabel: `Add ${base}`,
        cancelLabel: `Don’t add ${base}`,
        onConfirm: () => undefined,
      });
      if (accepted === true) added.push(baseLocale);
    }
    return added;
  };

  const addLanguages = async () => {
    if (readOnly || refusedForDrafts()) return;
    const values = await openDialog({
      type: 'form',
      title: 'Add languages',
      description:
        'Participants can take the interview in any of the protocol’s languages. Until you translate the wording into a new language, participants who use it see the closest translation available instead.',
      submitLabel: 'Add languages',
      finalFocus: addButtonRef,
      children: (
        <LanguagePicker
          label="Languages"
          choices={available()}
          unavailable={locales}
        />
      ),
    });
    if (!values) return;
    const chosen = chosenLanguages(values);
    if (chosen.length === 0) return;
    const all = [...chosen, ...(await offerBaseLanguages(chosen))];
    await run(
      (current) => addLocales(current, all),
      `Added ${new Intl.ListFormat(DISPLAY_LOCALE).format(all.map(languageName))}.`,
    );
  };

  const changeLanguage = async (from: LocaleTag, returnFocus: ReturnFocus) => {
    if (readOnly || refusedForDrafts()) return;
    const language = languageName(from);
    const values = await openDialog({
      type: 'form',
      title: `Change ${language} to a different language`,
      description: `Use this when the wording recorded as ${language} is really written in another language. Everything recorded as ${language} is recorded as the language you choose instead. Wording you wrote or changed moves as it is, without being translated or deleted. Built-in wording you haven’t changed becomes Network Canvas’s version of it in the language you choose. Any built-in wording that Network Canvas doesn’t have in that language is removed, and you’ll need to write it.`,
      submitLabel: 'Change language',
      finalFocus: () => returnFocus(),
      children: (
        <LanguagePicker
          single
          label="Language"
          choices={available()}
          unavailable={locales}
        />
      ),
    });
    if (!values) return;
    const [to] = chosenLanguages(values);
    if (to === undefined) return;
    await run(
      (current) => changeLocale(current, from, to),
      `${language} is now recorded as ${languageName(to)}.`,
    );
  };

  const removeLanguage = async (
    locale: LocaleTag,
    returnFocus: ReturnFocus,
  ) => {
    if (readOnly || refusedForDrafts()) return;
    const language = languageName(locale);
    const { translationCount } = removalImpactIn(protocol, locale);
    const sure = await confirm({
      title: `Remove ${language}?`,
      description: `${
        translationCount === 0
          ? `There are no ${language} translations yet, so nothing will be deleted.`
          : translationCount === 1
            ? `The 1 translation written in ${language} will be deleted.`
            : `All ${translationCount} translations written in ${language} will be deleted.`
      } Participants will no longer be able to choose this language.`,
      confirmLabel: 'Remove language',
      intent: 'destructive',
      finalFocus: () => returnFocus() ?? addButtonRef.current,
      onConfirm: () => undefined,
    });
    if (sure !== true) return;
    await run(
      (current) => removeLocale(current, locale),
      `Removed ${language}.`,
    );
  };

  const coverageOf = new Map(
    coverage.locales.map((entry) => [entry.locale, entry]),
  );
  const lacksChooser =
    locales.length > 1 &&
    !protocol.stages.some((stage) => stage.type === 'LanguageChooser');

  return (
    <section
      aria-labelledby="languages-heading"
      className="flex flex-col gap-4"
    >
      <Heading id="languages-heading" level="h3" margin="none">
        Protocol languages
      </Heading>
      {locales.length > 1 ? (
        <>
          <Paragraph margin="none">
            Participants can take the interview in any of these languages. Where
            something is not translated, they see the first of the following
            languages that has a translation:
          </Paragraph>
          <ol className="m-0 list-decimal ps-6">
            <li>
              Their own language: the one they chose, or the one their browser
              or device is set to.
            </li>
            <li>
              A closely related language, such as Brazilian Portuguese for a
              participant using European Portuguese.
            </li>
            <li>Another language their browser or device lists.</li>
            <li>The protocol’s default language.</li>
            <li>Any other language that has a translation.</li>
          </ol>
        </>
      ) : (
        <Paragraph margin="none">
          Participants take the interview in this language. Add more languages
          to let them choose one.
        </Paragraph>
      )}
      {lacksChooser && (
        <Alert variant="info">
          The protocol has no language chooser stage, so each interview opens in
          the protocol language that best matches the participant’s browser. Add
          a language chooser stage to let participants pick one.
        </Alert>
      )}
      {notice !== '' && <Alert variant="destructive">{notice}</Alert>}
      {locales.length > 1 && (
        <UnconnectedField
          name="default-language"
          label="Default language"
          hint="Participants see this language wherever there is no translation in a language they use. REDCap’s answer choices use the wording in this language."
          component={NativeSelectField}
          disabled={readOnly}
          options={sorted.map((locale) => ({
            value: locale,
            label: languageName(locale),
          }))}
          value={defaultLocale}
          onChange={(locale) => {
            if (typeof locale === 'string' && locale !== defaultLocale)
              void run(
                (current) => setDefaultLocale(current, locale),
                `${languageName(locale)} is now the default language.`,
              );
          }}
        />
      )}
      {needsFallbackLanguage(defaultLocale) && (
        <UnconnectedField
          name="fallback-language"
          label="Fallback language"
          hint={`Network Canvas has no built-in wording in ${languageName(defaultLocale)}. When an update adds wording to the interview, such as a new message, this protocol has no translation of it, and participants see that wording in the language you choose here.`}
          component={NativeSelectField}
          disabled={readOnly}
          required
          placeholder={
            fallbackLocale === undefined ? 'Choose a language…' : undefined
          }
          options={fallbackChoices.map((locale) => ({
            value: locale,
            label: languageName(locale),
          }))}
          value={fallbackLocale}
          errors={
            fallbackLocale === undefined
              ? [
                  'Choose a fallback language. The interview cannot be published until you do.',
                ]
              : undefined
          }
          showErrors={fallbackLocale === undefined}
          onChange={(locale) => {
            if (typeof locale === 'string')
              void run(
                (current) => setFallbackLocale(current, locale),
                `${languageName(locale)} is now the fallback language.`,
              );
          }}
        />
      )}
      <ul className="divide-outline m-0 flex list-none flex-col divide-y p-0">
        {sorted.map((locale) => {
          const entry = coverageOf.get(locale);
          return (
            <LanguageRow
              key={locale}
              locale={locale}
              isDefault={locale === defaultLocale}
              translated={entry?.translated ?? 0}
              missing={entry?.missing ?? 0}
              total={coverage.total}
              strandedCount={
                removalImpactIn(protocol, locale).strandedStrings.length
              }
              readOnly={readOnly}
              onEdit={() => onEditLanguage(locale)}
              onChange={(returnFocus) =>
                void changeLanguage(locale, returnFocus)
              }
              onRemove={(returnFocus) =>
                void removeLanguage(locale, returnFocus)
              }
            />
          );
        })}
      </ul>
      <div>
        <Button
          ref={addButtonRef}
          icon={<Plus aria-hidden />}
          aria-disabled={readOnly || undefined}
          data-nc="add-languages"
          onClick={() => void addLanguages()}
        >
          Add languages
        </Button>
      </div>
    </section>
  );
}

function LanguageRow({
  locale,
  isDefault,
  translated,
  missing,
  total,
  strandedCount,
  readOnly,
  onEdit,
  onChange,
  onRemove,
}: Readonly<{
  locale: LocaleTag;
  isDefault: boolean;
  translated: number;
  missing: number;
  total: number;
  strandedCount: number;
  readOnly: boolean;
  onEdit: () => void;
  onChange: (returnFocus: ReturnFocus) => void;
  onRemove: (returnFocus: ReturnFocus) => void;
}>) {
  const changeRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const reasonId = useId();
  const own = describeLanguage(locale, DISPLAY_LOCALE);
  const language = own.name;
  const blocked = readOnly
    ? 'The protocol was saved in another window. Reload this page to edit it.'
    : isDefault
      ? 'To remove the default language, make another language the default first.'
      : strandedCount > 0
        ? `${strandedCount === 1 ? '1 string has' : `${strandedCount} strings have`} a translation only in ${language}. Translate ${strandedCount === 1 ? 'it' : 'them'} into another language before removing ${language}.`
        : null;

  return (
    <li
      className="flex flex-wrap items-start gap-4 py-4"
      data-language={locale}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold">{language}</span>
          {own.autonym !== language && (
            <span lang={locale} dir={own.direction} className="text-current/70">
              {own.autonym}
            </span>
          )}
          <Badge render={<span />} size="sm" appearance="outline" mono>
            {locale}
          </Badge>
          {isDefault && (
            <Badge render={<span />} size="sm" tone="primary">
              Default
            </Badge>
          )}
          {total > 0 && missing > 0 && (
            <Badge render={<span />} size="sm" tone="warning">
              Missing translations
            </Badge>
          )}
        </div>
        {total === 0 ? (
          <Paragraph emphasis="muted" margin="none">
            There is nothing to translate yet.
          </Paragraph>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="w-40">
              <ProgressBar
                orientation="horizontal"
                percentProgress={(translated / total) * 100}
                nudge={false}
                tone="info"
                label={`${language} translation progress`}
              />
            </div>
            <span className="flex items-center gap-1 text-sm">
              {translated === total && (
                <Check aria-hidden className="text-success size-4 shrink-0" />
              )}
              {translated} of {total} {total === 1 ? 'string' : 'strings'}{' '}
              translated
            </span>
          </div>
        )}
      </div>
      <Button size="sm" variant="text" onClick={onEdit}>
        Edit {language} translations
      </Button>
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              ref={changeRef}
              variant="text"
              aria-label={`Change ${language} to a different language`}
              aria-disabled={readOnly || undefined}
              icon={<ArrowRightLeft aria-hidden />}
              onClick={() => onChange(() => changeRef.current)}
            />
          }
        />
        <TooltipContent side="inline-start" className="max-w-64">
          Change {language} to a different language
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <IconButton
              ref={removeRef}
              variant="text"
              aria-label={`Remove ${language}`}
              aria-disabled={blocked !== null || undefined}
              aria-describedby={blocked === null ? undefined : reasonId}
              icon={<Trash2 aria-hidden />}
              onClick={() => {
                if (blocked === null) onRemove(() => removeRef.current);
              }}
            />
          }
        />
        <TooltipContent side="inline-start" className="max-w-64">
          {blocked ?? `Remove ${language}`}
        </TooltipContent>
      </Tooltip>
      {blocked !== null && (
        <span id={reasonId} hidden>
          {blocked}
        </span>
      )}
    </li>
  );
}
