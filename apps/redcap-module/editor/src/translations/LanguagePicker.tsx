import { useCallback, useMemo } from 'react';

import Field from '@codaco/fresco-ui/form/Field/Field';
import ComboboxField from '@codaco/fresco-ui/form/fields/Combobox/Combobox';
import type { ComboboxOption } from '@codaco/fresco-ui/form/fields/Combobox/shared';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import { describableLocale, type LocaleTag } from '@codaco/protocol-validation';

import { describeLanguage, type LanguageChoice } from './languageChoices.ts';
import { DISPLAY_LOCALE } from './languageNaming.ts';

type ChoiceOf = (option: ComboboxOption) => LanguageChoice | undefined;

const renderLanguageOption = (choiceOf: ChoiceOf) =>
  function LanguageOption(option: ComboboxOption) {
    const choice = choiceOf(option);
    if (!choice) return null;
    return (
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span>
          {choice.name} ({choice.locale})
        </span>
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
    );
  };

const renderChosenNames = (choiceOf: ChoiceOf) =>
  function ChosenNames(selected: ComboboxOption[]) {
    if (selected.length === 0) return null;
    return (
      <span className="block truncate">
        {new Intl.ListFormat(DISPLAY_LOCALE, { type: 'conjunction' }).format(
          selected.flatMap((option) => choiceOf(option)?.name ?? []),
        )}
      </span>
    );
  };

export const chosenLanguages = (
  values: Readonly<Record<string, FieldValue>>,
): LocaleTag[] => {
  const { languages } = values;
  return (Array.isArray(languages) ? languages : []).filter(
    (locale): locale is LocaleTag => typeof locale === 'string',
  );
};

export function LanguagePicker({
  label,
  choices,
  unavailable,
  single = false,
}: Readonly<{
  label: string;
  choices: readonly LanguageChoice[];
  unavailable: readonly LocaleTag[];
  single?: boolean;
}>) {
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
        label: [choice.name, choice.autonym, choice.locale].join(' '),
      })),
    [choices],
  );
  const choiceOf = useCallback<ChoiceOf>(
    (option) =>
      choicesByLocale.get(option.value) ??
      (typeof option.value === 'string'
        ? describeLanguage(option.value, DISPLAY_LOCALE)
        : undefined),
    [choicesByLocale],
  );
  const optionFromSearch = useCallback(
    (search: string): ComboboxOption | undefined => {
      const locale = describableLocale(search);
      if (
        locale === undefined ||
        choicesByLocale.has(locale) ||
        unavailable.includes(locale)
      )
        return undefined;
      const { name, autonym } = describeLanguage(locale, DISPLAY_LOCALE);
      return { value: locale, label: [name, autonym, locale].join(' ') };
    },
    [choicesByLocale, unavailable],
  );
  return (
    <Field<typeof ComboboxField>
      name="languages"
      label={label}
      component={ComboboxField}
      initialValue={[]}
      options={options}
      optionFromSearch={optionFromSearch}
      renderOption={renderLanguageOption(choiceOf)}
      renderValue={renderChosenNames(choiceOf)}
      single={single}
      placeholder={single ? 'Choose a language' : 'Choose languages'}
      searchPlaceholder="Search languages or type a language code"
      emptyMessage="No language matches your search."
      showSelectAll={false}
      required={single ? 'Choose a language.' : 'Choose at least one language.'}
    />
  );
}
