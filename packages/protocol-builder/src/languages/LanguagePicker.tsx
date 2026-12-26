import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import ComboboxField from '@codaco/fresco-ui/form/fields/Combobox/Combobox';
import type { ComboboxOption } from '@codaco/fresco-ui/form/fields/Combobox/shared';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import { describableLocale, type LocaleTag } from '@codaco/protocol-validation';

import { describeLanguage, type LanguageChoice } from './languageChoices.ts';

const messages = defineMessages({
  otherLanguages: {
    id: 'protocolBuilder.languages.languageActions.otherLanguages',
    defaultMessage: '{count, plural, one {# other} other {# others}}',
    description:
      'Last item of the list of chosen languages when the rest do not fit, as in "English, Spanish and 4 others". The list joins it with "and". count is how many chosen languages are not named.',
  },
  chooseLanguages: {
    id: 'protocolBuilder.languages.languageActions.chooseLanguages',
    defaultMessage: 'Choose languages',
    description: 'Placeholder of a list of languages to choose several from.',
  },
  searchLanguages: {
    id: 'protocolBuilder.languages.languageActions.searchLanguages',
    defaultMessage: 'Search languages or type a language code',
    description:
      'Placeholder of the search box in the list of languages. A language that is not in the list can be added by typing its language code, such as "haw" or "es-419".',
  },
  noLanguagesFound: {
    id: 'protocolBuilder.languages.languageActions.noLanguagesFound',
    defaultMessage: 'No language matches your search.',
    description: 'Shown when a language search finds nothing.',
  },
  chooseAtLeastOne: {
    id: 'protocolBuilder.languages.languageActions.chooseAtLeastOne',
    defaultMessage: 'Choose at least one language.',
    description:
      'Error when a dialog that asks for languages is submitted with none chosen.',
  },
  languageOption: {
    id: 'protocolBuilder.languages.languageActions.languageOption',
    defaultMessage: '{name} ({tag})',
    description:
      'One entry in a list of languages. name is the language name in the interface language; tag is its language code, such as "de" or "pt-BR".',
  },
});

export const languageOptionText = (
  intl: IntlShape,
  { name, locale }: LanguageChoice,
) => intl.formatMessage(messages.languageOption, { name, tag: locale });

type ChoiceOf = (option: ComboboxOption) => LanguageChoice | undefined;

const renderLanguageOption = (choiceOf: ChoiceOf, intl: IntlShape) =>
  function LanguageOption(option: ComboboxOption) {
    const choice = choiceOf(option);
    if (!choice) return null;
    return (
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span>{languageOptionText(intl, choice)}</span>
          {choice.autonym !== choice.name && (
            <span
              lang={choice.locale}
              dir={choice.direction}
              className="text-current/70"
            >
              {choice.autonym}
            </span>
          )}
        </span>
      </span>
    );
  };

/**
 * The chosen languages' names, as many as fit the closed list's width, then a
 * count of the rest: "English, Spanish and 4 others". Measured rather than a
 * fixed count, because names and the list's width both vary.
 */
export const FittedNames = ({ names }: { names: readonly string[] }) => {
  const intl = useAppIntl();
  const boxRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [named, setNamed] = useState(names.length);

  const summary = useCallback(
    (count: number) =>
      intl.formatList(
        count >= names.length
          ? names
          : [
              ...names.slice(0, count),
              intl.formatMessage(messages.otherLanguages, {
                count: names.length - count,
              }),
            ],
        { type: 'conjunction' },
      ),
    [intl, names],
  );

  useLayoutEffect(() => {
    const box = boxRef.current;
    const measure = measureRef.current;
    if (!box || !measure) return undefined;
    const fit = () => {
      const width = box.clientWidth;
      // At least one name is shown; if even that is too long it truncates.
      let count = names.length;
      while (count > 1) {
        measure.textContent = summary(count);
        if (measure.offsetWidth <= width) break;
        count -= 1;
      }
      measure.textContent = '';
      setNamed(count);
    };
    let cancelled = false;
    fit();
    // Web fonts change glyph widths after first paint without resizing the
    // field, so measure again once they load.
    void document.fonts?.ready.then(() => {
      if (!cancelled) fit();
      return undefined;
    });
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [names.length, summary]);

  return (
    <span ref={boxRef} className="relative block truncate">
      {summary(named)}
      <span
        ref={measureRef}
        aria-hidden
        className="invisible absolute inset-s-0 top-0 whitespace-nowrap"
      />
    </span>
  );
};

// Null when nothing is chosen, so the trigger shows its placeholder.
const renderChosenNames = (choiceOf: ChoiceOf) =>
  function ChosenNames(selected: ComboboxOption[]) {
    if (selected.length === 0) return null;
    const names = selected.flatMap((option) => choiceOf(option)?.name ?? []);
    // Keyed by the names, so a new list is measured afresh from all of them.
    return <FittedNames key={names.join('\n')} names={names} />;
  };

/** The languages chosen in a `LanguagePicker`, from the form's values. */
export const chosenLanguages = (
  values: Record<string, FieldValue>,
): LocaleTag[] => {
  const { languages } = values;
  return (Array.isArray(languages) ? languages : []).filter(
    (locale): locale is LocaleTag => typeof locale === 'string',
  );
};

const NONE_UNAVAILABLE: readonly LocaleTag[] = [];

type LanguagePickerProps = {
  label: string;
  hint?: string;
  choices: readonly LanguageChoice[];
  /**
   * Languages that are already taken, such as a protocol's own. A language
   * typed into the search box is not offered when it is one of these or one of
   * `choices`.
   */
  unavailable?: readonly LocaleTag[];
  initialValue: LocaleTag[];
  /** Choose one language rather than several. */
  single?: boolean;
  /** Shown while nothing is chosen. Defaults to the text for several. */
  placeholder?: string;
  /** The error when nothing is chosen. Defaults to the text for several. */
  requiredMessage?: string;
};

/**
 * A searchable list of languages to choose several from, or one with `single`. The closed list names
 * the chosen languages, so they are visible without opening it. A language
 * code typed into the search box (`haw`, `es-419`) is offered as well when it
 * names a language that is not in `choices`. Read the result with
 * `chosenLanguages(values)`.
 */
export const LanguagePicker = ({
  label,
  hint,
  choices,
  unavailable = NONE_UNAVAILABLE,
  initialValue,
  single = false,
  placeholder,
  requiredMessage,
}: LanguagePickerProps) => {
  const intl = useAppIntl();
  const choicesByLocale = useMemo(
    () =>
      new Map<string | number, LanguageChoice>(
        choices.map((choice) => [choice.locale, choice]),
      ),
    [choices],
  );
  const options = useMemo(
    () =>
      choices.map((choice) => ({
        value: choice.locale,
        // Search matches the name in either language and the code.
        label: [choice.name, choice.autonym, choice.locale].join(' '),
      })),
    [choices],
  );
  // A language typed rather than listed is described when it is chosen, so
  // it is shown like any other.
  const choiceOf = useCallback<ChoiceOf>(
    (option) =>
      choicesByLocale.get(option.value) ??
      (typeof option.value === 'string'
        ? describeLanguage(option.value, intl.locale)
        : undefined),
    [choicesByLocale, intl.locale],
  );
  const optionFromSearch = useCallback(
    (search: string): ComboboxOption | undefined => {
      const locale = describableLocale(search);
      if (
        locale === undefined ||
        choicesByLocale.has(locale) ||
        unavailable.includes(locale)
      ) {
        return undefined;
      }
      const { name, autonym } = describeLanguage(locale, intl.locale);
      return { value: locale, label: [name, autonym, locale].join(' ') };
    },
    [choicesByLocale, intl.locale, unavailable],
  );
  return (
    <Field<typeof ComboboxField>
      name="languages"
      label={label}
      hint={hint}
      component={ComboboxField}
      initialValue={initialValue}
      options={options}
      optionFromSearch={optionFromSearch}
      renderOption={renderLanguageOption(choiceOf, intl)}
      renderValue={renderChosenNames(choiceOf)}
      single={single}
      placeholder={placeholder ?? intl.formatMessage(messages.chooseLanguages)}
      searchPlaceholder={intl.formatMessage(messages.searchLanguages)}
      emptyMessage={intl.formatMessage(messages.noLanguagesFound)}
      showSelectAll={false}
      required={
        requiredMessage ?? intl.formatMessage(messages.chooseAtLeastOne)
      }
    />
  );
};
