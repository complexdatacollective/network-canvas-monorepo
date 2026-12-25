import { createContext, useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import type { RichTextConditionalSectionFieldScope } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { parseDynamicValueName } from '@codaco/protocol-validation';

import {
  attributeGroupMessages,
  entityGroupMessages,
} from '../fields/attributeGroups.ts';
import type { VariablePickerOption } from '../fields/VariablePickerField.tsx';
import type { VariablePickerGroup } from '../fields/VariablePickerList.tsx';

const messages = defineMessages({
  insideSection: {
    id: 'protocolBuilder.formAnswers.insideBlock',
    defaultMessage:
      'A field inside this conditional section collects the answer to this attribute, so the cases of the section cannot depend on this attribute.',
    description:
      'Why an attribute cannot be chosen in the settings of a conditional section of a form: the question that collects it is inside the same section, so that question is shown only in the case that contains it.',
  },
  otherCase: {
    id: 'protocolBuilder.formAnswers.otherVersion',
    defaultMessage:
      'The answer to this attribute is collected only by fields in another case of the larger conditional section that contains this one, so those fields are never shown together with this conditional section.',
    description:
      'Why an attribute cannot be chosen in the settings of a conditional section of a form: the section is inside one case of a larger conditional section, and the only question that collects the attribute is in a different case of that larger section. The participant sees only one case, so that question is never shown together with this section.',
  },
});

/**
 * Which attributes the fields of a form collect, seen from one conditional
 * section in the form's text: the fields outside the section, whose answers a
 * rule of the section reads as the participant types them; the fields inside
 * it, which cannot decide what the section shows; and the fields in another
 * case of a conditional section that contains it, which are never shown with
 * it. An attribute is in one set only: one that a field outside the section
 * collects is `outside`, whatever other fields collect it.
 */
export type FormAnswerScope = Readonly<{
  outside: ReadonlySet<string>;
  inside: ReadonlySet<string>;
  elsewhere: ReadonlySet<string>;
}>;

const FormAnswerScopeContext = createContext<FormAnswerScope | undefined>(
  undefined,
);

/**
 * Gives the rule editors beneath it the form answers of the conditional
 * section that their rules belong to, so their attribute lists put those
 * answers first.
 */
export const FormAnswerScopeProvider = FormAnswerScopeContext.Provider;

export function useFormAnswerScope(): FormAnswerScope | undefined {
  return useContext(FormAnswerScopeContext);
}

/**
 * The attributes that the fields of `scope` collect, split as `FormAnswerScope`
 * splits them. `scope` is where the editor's document places the form's
 * fields, seen from one conditional section (fresco-ui's `fieldScope()`), and
 * `variableOf` names the attribute that a field collects, or nothing for a
 * field that has none yet.
 */
export const formAnswerScopeOf = (
  scope: RichTextConditionalSectionFieldScope,
  variableOf: (fieldId: string) => string | undefined,
): FormAnswerScope => {
  const variablesOf = (ids: readonly string[]) =>
    new Set(
      ids.flatMap((id) => {
        const variable = variableOf(id);
        return variable === undefined || variable === '' ? [] : [variable];
      }),
    );
  const outside = variablesOf(scope.outside);
  // An attribute that a field outside the section also collects is answered
  // there, so the section can read it.
  const inside = new Set(
    [...variablesOf(scope.inside)].filter((variable) => !outside.has(variable)),
  );
  return {
    outside,
    inside,
    elsewhere: new Set(
      [...variablesOf(scope.otherVersions)].filter(
        (variable) => !outside.has(variable) && !inside.has(variable),
      ),
    ),
  };
};

/**
 * An attribute list for a rule of a conditional section in a form: the answers
 * on the form first, then the attributes recorded before it, then the dynamic
 * attributes (`VariablePickerOption.dynamic`), then the functions, in the order
 * of the Insert attribute menu. An attribute that only a field inside the
 * section, or in another case of a section that contains it, collects is
 * listed with the form's answers, with the reason that it cannot be chosen.
 * `variableOf` names the attribute that an option stands for.
 */
export const formAnswerGroups = (
  options: readonly VariablePickerOption[],
  scope: FormAnswerScope,
  intl: IntlShape,
  variableOf: (option: VariablePickerOption) => string = (option) =>
    option.value,
): VariablePickerGroup[] => {
  const onForm: VariablePickerOption[] = [];
  const earlier: VariablePickerOption[] = [];
  const dynamic: VariablePickerOption[] = [];
  const functions: VariablePickerOption[] = [];
  for (const option of options) {
    const variable = variableOf(option);
    if (scope.outside.has(variable)) {
      onForm.push(option);
    } else if (scope.inside.has(variable)) {
      onForm.push({
        ...option,
        unavailableReason:
          option.unavailableReason ??
          intl.formatMessage(messages.insideSection),
      });
    } else if (scope.elsewhere.has(variable)) {
      onForm.push({
        ...option,
        unavailableReason:
          option.unavailableReason ?? intl.formatMessage(messages.otherCase),
      });
    } else if (option.dynamic === true) {
      dynamic.push(option);
    } else if (parseDynamicValueName(option.value)?.kind === 'function') {
      functions.push(option);
    } else {
      earlier.push(option);
    }
  }
  return [
    {
      id: 'form-answers',
      label: intl.formatMessage(attributeGroupMessages.formAnswers),
      options: onForm,
    },
    {
      id: 'earlier-answers',
      label: intl.formatMessage(attributeGroupMessages.earlierAnswers),
      options: earlier,
    },
    {
      id: 'dynamic-attributes',
      label: intl.formatMessage(attributeGroupMessages.dynamic),
      options: dynamic,
    },
    {
      id: 'functions',
      label: intl.formatMessage(entityGroupMessages.functions),
      options: functions,
    },
  ].filter((group) => group.options.length > 0);
};
