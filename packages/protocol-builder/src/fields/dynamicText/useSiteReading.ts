import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import type {
  Codebook,
  ConditionRole,
  DynamicValueSiteContext,
  Functions,
  LocaleTag,
} from '@codaco/protocol-validation';

import {
  conditionAboutChoices,
  conditionIn,
  type ConditionSubject,
} from '../../localization/conditionText.ts';
import { resolveTranslation } from '../../localization/localizedText.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import { ruleReadingOf } from '../../rules/conditionScope.ts';
import { shortConditionSentence } from '../../rules/shortRuleSentence.ts';
import { namingFor, type ValueNaming } from './valueNaming.ts';

type SiteReading = Readonly<{
  naming: ValueNaming;
  /** A translatable string of the protocol in `locale`, with its fallback. */
  labelText: (label: unknown) => string;
  /** What the rules of a condition can be asked of here. */
  aboutChoices: readonly ConditionRole[];
  /**
   * The rules of the condition `conditionId` as one short phrase, or empty for
   * one with none.
   */
  conditionSentence: (conditionId: string) => string;
}>;

/**
 * How a text is read where it is, in the language `locale`: what its values are
 * called, and what each of its conditions says. An editor and a summary of the
 * same text (`useEditorEnvironment`, `DynamicMessageSummary`) both read it here.
 */
export function useSiteReading({
  context,
  codebook,
  subject,
  conditions,
  functions,
  locale,
}: Readonly<{
  context: DynamicValueSiteContext;
  codebook: Readonly<Codebook> | undefined;
  /** What the rules of the conditions are about. */
  subject: ConditionSubject;
  /** The conditions and the uses of functions that the text's owner declares. */
  conditions: Readonly<Record<string, unknown>>;
  functions: Functions;
  locale: LocaleTag;
}>): SiteReading {
  const intl = useAppIntl();
  const appDirection = useAppDirection();
  const { localization } = useEditingLanguage();
  const labelTranslation = (label: unknown) =>
    label === undefined
      ? { text: '' }
      : resolveTranslation(label, localization, locale);
  const naming = namingFor(intl, {
    // The functions as the owner declares them now, which the site may not
    // have: those of a definition that is being edited are not in the codebook.
    context: { ...context, functions },
    codebook,
    conditions,
    labelText: labelTranslation,
    interfaceLanguage: { lang: intl.locale, dir: appDirection },
  });
  const aboutChoices = conditionAboutChoices(context, subject);
  return {
    naming,
    labelText: (label) => labelTranslation(label).text,
    aboutChoices,
    conditionSentence: (conditionId) => {
      const condition = conditionIn(conditions, conditionId);
      return shortConditionSentence(
        intl,
        condition,
        ruleReadingOf(
          { codebook, aboutChoices, functionRules: { functions, naming } },
          condition.about,
          { localization, locale },
        ),
      );
    },
  };
}
