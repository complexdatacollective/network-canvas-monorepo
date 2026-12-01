import { useMemo, useState } from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import type { ConditionRole, LocaleTag } from '@codaco/protocol-validation';

import {
  asConditionDraft,
  type ConditionDraft,
  conditionAboutChoices,
  conditionCodebook,
  conditionSentence,
} from '../../localization/conditionText.ts';
import {
  type DynamicValueChoice,
  dynamicValueChoices,
} from '../../localization/dynamicValueCatalog.ts';
import { resolveTranslation } from '../../localization/localizedText.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import type { ConditionScope } from '../../rules/ConditionRulesControl.tsx';
import type { DynamicTextEnvironment } from './editorEnvironment.ts';
import type { DynamicMessageSite } from './messageSite.ts';
import { namingFor, type ValueNaming } from './valueNaming.ts';

const NOTHING: Readonly<Record<string, unknown>> = Object.freeze({});

type EditorEnvironmentOptions = Readonly<{
  site: DynamicMessageSite;
  locale: LocaleTag;
  readOnly: boolean;
  disabled?: boolean | undefined;
  /** For the text of a form: the attribute each of its fields collects. */
  formFieldVariable?: ((fieldId: string) => string | undefined) | undefined;
}>;

export type EditorEnvironmentState = Readonly<{
  environment: DynamicTextEnvironment;
  naming: ValueNaming;
  choices: readonly DynamicValueChoice[];
  /**
   * What every pill says, so a renamed attribute, a renamed dynamic
   * attribute or another language redraws the pills of a document already
   * open.
   */
  pillLabelsKey: string;
}>;

/**
 * What the views of a text's editor know about where the text is
 * (`DynamicTextEnvironment`), from the text's site: how its values are
 * named, what it can show, the conditions declared beside it and what writes
 * them. Every editor of researcher text that shows values builds it here: a
 * text's own editor and the editor of number wording.
 */
export function useEditorEnvironment({
  site,
  locale,
  readOnly,
  disabled,
  formFieldVariable,
}: EditorEnvironmentOptions): EditorEnvironmentState {
  const intl = useAppIntl();
  const appDirection = useAppDirection();
  const { localization } = useEditingLanguage();
  const { context } = site;
  const conditionValues = site.conditions?.values ?? NOTHING;
  const setConditions = readOnly ? undefined : site.conditions?.set;
  const subject = site.conditions?.subject;
  const codebook = site.conditions?.codebook;
  const aboutChoices = conditionAboutChoices(context, subject);
  const allowEgoRules =
    site.conditions?.allowEgoRules === true && context.roles.has('ego');
  // An “If” can be written where conditions can be, and where there is
  // something for its rules to be about.
  const writesConditions =
    setConditions !== undefined && (aboutChoices.length > 0 || allowEgoRules);
  const [pendingLogicBlock, setPendingLogicBlock] =
    useState<HTMLElement | null>(null);

  const labelText = (label: unknown): string =>
    label === undefined
      ? ''
      : resolveTranslation(label, localization, locale).text;
  const naming = namingFor(intl, {
    context,
    codebook,
    conditions: conditionValues,
    labelText,
    interfaceLanguage: { lang: intl.locale, dir: appDirection },
  });
  const choices = dynamicValueChoices(context);
  // The roles whose rules may ask whether the node is the participant.
  const participantRoles = new Set<ConditionRole>(
    aboutChoices.filter((role) => context.participantRoles?.has(role) === true),
  );
  const scope: ConditionScope = {
    aboutChoices,
    codebook,
    subject,
    allowEgoRules,
    participantRoles,
  };
  const sentenceOf = (condition: ConditionDraft): string =>
    conditionSentence(condition, {
      codebook: conditionCodebook(
        codebook,
        subject,
        condition.about ?? aboutChoices[0],
        allowEgoRules,
      ),
      intl,
      localization,
      locale,
    });

  const environment: DynamicTextEnvironment = {
    locale,
    defaultLocale: localization?.defaultLocale ?? locale,
    naming,
    choices,
    conditions: {
      values: conditionValues,
      ...(setConditions !== undefined && { set: setConditions }),
      scope,
      writes: writesConditions,
    },
    isForm: formFieldVariable !== undefined,
    ...(formFieldVariable !== undefined && { formFieldVariable }),
    editable: !readOnly && disabled !== true,
    labelText,
    sentenceOf,
    conditionSentence: (conditionId) =>
      sentenceOf(
        asConditionDraft(
          Object.hasOwn(conditionValues, conditionId)
            ? conditionValues[conditionId]
            : undefined,
        ),
      ),
    pendingLogicBlock,
    setPendingLogicBlock,
  };

  const pillLabelsKey = useMemo(
    () =>
      JSON.stringify([
        locale,
        intl.locale,
        appDirection,
        choices.map((choice) => [
          choice.name,
          presentationalTextValue(naming.valueLabel(choice)),
        ]),
        // The names of the codebook's dynamic attributes, which their pills
        // show.
        [...context.roles].map((role) => context.dynamicAttributesFor?.(role)),
      ]),
    [locale, intl.locale, appDirection, choices, naming, context],
  );

  return { environment, naming, choices, pillLabelsKey };
}
