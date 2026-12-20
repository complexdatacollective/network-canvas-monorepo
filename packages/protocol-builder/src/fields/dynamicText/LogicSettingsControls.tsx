import { type ReactNode, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import CheckboxGroupField from '@codaco/fresco-ui/form/fields/CheckboxGroup';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';

import {
  asConditionDraft,
  type ConditionDraft,
} from '../../localization/conditionText.ts';
import {
  type ConditionVersionMeta,
  conditionVersionKey,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import {
  conditionProblem,
  storedCondition,
} from '../../rules/ConditionRulesControl.tsx';
import {
  type FormAnswerScope,
  formAnswerGroups,
  FormAnswerScopeProvider,
} from '../../rules/formAnswerScope.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import VariablePickerField from '../VariablePickerField.tsx';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import { variablePillKindOf } from '../VariablePill.tsx';
import {
  ConditionVersions,
  LOGIC_CASE_CLASSES,
  LogicCaseHeading,
} from './ConditionVersions.tsx';
import {
  type DynamicTextEnvironment,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import {
  caseKeysOf,
  type LogicBlockState,
  logicBlockWithOption,
  logicBlockWithValue,
  newConditionVersion,
} from './logicBlockModel.ts';
import {
  answerChoices,
  isLogicOption,
  LOGIC_OPTIONS,
  logicMessages,
  logicOptionDescription,
  logicOptionLabel,
  logicOptionUnavailableReason,
  numberChoices,
} from './logicOptions.ts';

const messages = defineMessages({
  attribute: {
    id: 'protocolBuilder.logicBlock.attribute',
    defaultMessage: 'Attribute',
    description:
      'Label of the control where a researcher chooses the attribute whose answer (or number) decides which version of a logic block, or of logic inside a sentence, is shown.',
  },
  answersWithVersions: {
    id: 'protocolBuilder.logicBlock.answersWithVersions',
    defaultMessage: 'Answers that have their own version of the content',
    description:
      'Label of the list of the possible answers to the chosen attribute (the options of a categorical or ordinal attribute, the two answers to a Boolean attribute, or the cases of a contextual attribute), each with a checkbox. A ticked answer has its own version of the content of the logic block, which is shown when the participant gives that answer. Every other answer shares the version under “Any other answer”. The researcher writes every version; the participant does not.',
  },
  answersWithWording: {
    id: 'protocolBuilder.inlineLogic.answersWithWording',
    defaultMessage: 'Answers that have their own version of the wording',
    description:
      'Label of the list of the possible answers to the chosen attribute (the options of a categorical or ordinal attribute, the two answers to a Boolean attribute, or the cases of a contextual attribute), each with a checkbox. A ticked answer has its own version of the wording of logic inside a sentence, which is shown when the participant gives that answer. Every other answer shares the version under “Any other answer”. The researcher writes every version; the participant does not.',
  },
  dropTitle: {
    id: 'protocolBuilder.logicBlock.dropTitle',
    defaultMessage: 'Delete content?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to a logic block that removes versions that contain content. A version is one of the alternatives, of which the participant is shown one.',
  },
  dropDescription: {
    id: 'protocolBuilder.logicBlock.dropDescription',
    defaultMessage:
      'This change removes {count, plural, one {a version that contains content} other {# versions that contain content}}. The content is deleted with {count, plural, one {it} other {them}}.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to a logic block. count is how many versions with content the change removes. A version is one of the alternatives, of which the participant is shown one.',
  },
  dropConfirm: {
    id: 'protocolBuilder.logicBlock.dropConfirm',
    defaultMessage: 'Delete content',
    description:
      'Button that confirms a change to a logic block that deletes the content of some of its versions.',
  },
  dropWordingTitle: {
    id: 'protocolBuilder.inlineLogic.dropTitle',
    defaultMessage: 'Delete wording?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to logic inside a sentence that removes cases that contain wording. A case is one of the alternatives, of which the participant is shown one.',
  },
  dropWordingDescription: {
    id: 'protocolBuilder.inlineLogic.dropDescription',
    defaultMessage:
      'This change removes {count, plural, one {a case that contains wording} other {# cases that contain wording}}. The wording is deleted with {count, plural, one {it} other {them}}.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to logic inside a sentence. count is how many cases with wording the change removes. A case is one of the alternatives, of which the participant is shown one.',
  },
  dropWordingConfirm: {
    id: 'protocolBuilder.inlineLogic.dropConfirm',
    defaultMessage: 'Delete wording',
    description:
      'Button that confirms a change to logic inside a sentence that deletes the wording of some of its cases.',
  },
});

/** What the question before removing versions says, by what they contain. */
const dropMessagesFor = (subject: LogicSubject) =>
  subject === 'content'
    ? {
        title: messages.dropTitle,
        description: messages.dropDescription,
        confirm: messages.dropConfirm,
      }
    : {
        title: messages.dropWordingTitle,
        description: messages.dropWordingDescription,
        confirm: messages.dropWordingConfirm,
      };

/** What logic chooses between: content (a logic block) or wording. */
type LogicSubject = 'content' | 'wording';

/**
 * Writes the conditions `written` (by id) to the owner of the text, beside
 * those that it declares already: a stage's, or a codebook entity type's
 * (`TextOwner`). Each is stored as its rules allow (`storedCondition`).
 */
export const writeConditionsTo = (
  environment: DynamicTextEnvironment,
  written: Readonly<Record<string, ConditionDraft>>,
) => {
  const entries = Object.entries(written);
  if (entries.length === 0) return;
  const { aboutChoices } = environment.conditions.scope;
  const stored = Object.fromEntries(
    entries.map(([id, condition]) => [
      id,
      storedCondition(condition, aboutChoices),
    ]),
  );
  const { writeDefinitions } = environment;
  if (writeDefinitions !== undefined) {
    writeDefinitions((current) => ({
      ...current,
      conditions: { ...current.conditions, ...stored },
    }));
    return;
  }
  environment.conditions.set?.({ ...environment.conditions.values, ...stored });
};

/**
 * Whether logic chooses by rules (“If … else” or “If not … else”) and none
 * of its “If” rows has a rule in `conditions` (the owner's): logic that
 * cannot be saved, as a condition needs at least one rule. Logic just put in
 * is like this until its first rule is saved, and closing its settings
 * before then takes it out again, as cancelling the rules would.
 */
export const logicWithoutRules = (
  state: LogicBlockState,
  conditions: Readonly<Record<string, unknown>>,
): boolean =>
  (state.option === 'if' || state.option === 'ifNot') &&
  state.conditionVersions.every(
    ({ conditionId }) =>
      asConditionDraft(
        Object.hasOwn(conditions, conditionId)
          ? conditions[conditionId]
          : undefined,
      ).rules.length === 0,
  );

/**
 * Asks before a change to logic deletes versions that contain something:
 * content (a logic block) or wording (inline logic), as `subject` says.
 * Resolves to whether the change may go ahead. `onAsking` is told while the
 * question is open, so that the settings stay open behind it.
 */
export const useVersionDropConfirmation = (
  subject: LogicSubject,
  onAsking: (asking: boolean) => void,
): ((dropped: number) => Promise<boolean>) => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const asked = dropMessagesFor(subject);
  return async (dropped) => {
    if (dropped === 0) return true;
    onAsking(true);
    const confirmed = await confirm({
      title: intl.formatMessage(asked.title),
      description: intl.formatMessage(asked.description, {
        count: dropped,
      }),
      confirmLabel: intl.formatMessage(asked.confirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      // Answered without leaving the form that the logic may be in.
      dataAttributes: FORM_DOCUMENT_POPUP.attributes,
      onConfirm: () => undefined,
    }).finally(() => {
      onAsking(false);
    });
    return confirmed === true;
  };
};

/**
 * The attribute options of logic that reads an attribute's answers or
 * number.
 */
const attributeOptionsFor = (
  environment: DynamicTextEnvironment,
  kind: 'answers' | 'number',
): VariablePickerOption[] =>
  (kind === 'answers'
    ? answerChoices(environment.choices)
    : numberChoices(environment.choices)
  ).map((choice) => {
    const type = variablePillKindOf(choice.variableType);
    return {
      value: choice.name,
      label: presentationalTextValue(environment.naming.valueLabel(choice)),
      ...(type !== undefined && { type }),
    };
  });

/**
 * The versions of logic whose versions are written in its settings (inline
 * logic): the keys of its versions, the heading of each, and what draws the
 * version itself (its Show field).
 */
type LogicCases = Readonly<{
  keys: readonly string[];
  heading: (key: string) => PresentationalText;
  content: (key: string) => ReactNode;
}>;

type LogicSettingsControlsProps = Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  subject: LogicSubject;
  state: LogicBlockState;
  /**
   * Makes a change of the logic, with the conditions that it adds (new
   * condition versions, whose conditions have no rules yet).
   */
  apply: (
    next: LogicBlockState,
    written?: Readonly<Record<string, ConditionDraft>>,
  ) => void;
  /**
   * In a form, the answers that the rules can read as the participant types
   * them (see `formAnswerScopeOf`).
   */
  formScope?: FormAnswerScope;
  /** For logic whose versions are written in its settings. */
  cases?: LogicCases;
  /**
   * Whether the logic was put in as these settings opened. Its rows' problems
   * are then shown only once their rules have been changed here; otherwise
   * the problems of the rows that it already had are shown at once.
   */
  justPutIn?: boolean;
}>;

/**
 * The one editor of logic and its rules, which a logic block's settings and
 * inline logic's settings both draw: the logic (“If … else”, “If not …
 * else”, a version for each answer, or wording for singular or plural
 * numbers), the rules of each condition version of an “If” (with “Else if”),
 * or the attribute whose answers or number it reads and the answers that
 * have a version of their own. With `cases`, each version is drawn under its
 * case, as inline logic writes its versions in its settings.
 *
 * A condition version's problem (no rules, say) is shown at once for a row
 * that the logic already had as its settings opened, since that problem
 * already stops the stage from being saved. For a row added here, and for
 * logic just put in, it is shown once the row's rules have been changed, as
 * a form shows a field's problem once the field has been changed: logic just
 * put in is not met with errors.
 */
export function LogicSettingsControls({
  name,
  subject,
  state,
  apply,
  formScope,
  cases,
  justPutIn = false,
}: LogicSettingsControlsProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { choices, changesLogic } = environment;
  // Where only the wording can be changed, the logic is shown, not offered
  // for change; each case's wording (`cases`) stays editable.
  const readOnly = !changesLogic;
  // The condition versions whose rules have been changed here.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  // The condition versions that the logic had as its settings opened.
  const [hadAtOpening] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        justPutIn
          ? []
          : state.conditionVersions.map(({ conditionId }) => conditionId),
      ),
  );
  const availability = {
    writesConditions: environment.conditions.writes,
    choices,
  };

  const versionConditions: Record<string, ConditionDraft> = Object.fromEntries(
    state.conditionVersions.map((conditionVersion) => [
      conditionVersion.conditionId,
      asConditionDraft(
        Object.hasOwn(
          environment.conditions.values,
          conditionVersion.conditionId,
        )
          ? environment.conditions.values[conditionVersion.conditionId]
          : undefined,
      ),
    ]),
  );
  const rowProblems = Object.fromEntries(
    state.conditionVersions.flatMap((conditionVersion) => {
      if (
        !touched.has(conditionVersion.conditionId) &&
        !hadAtOpening.has(conditionVersion.conditionId)
      ) {
        return [];
      }
      const problem = conditionProblem(
        versionConditions[conditionVersion.conditionId] ?? { rules: [] },
        environment.conditions.scope,
        intl,
      );
      return problem === undefined
        ? []
        : [[conditionVersion.conditionId, problem]];
    }),
  );

  const readsAttribute =
    state.option === 'answers' || state.option === 'number';
  const variableOfChoice = (option: VariablePickerOption) =>
    choices.find((choice) => choice.name === option.value)?.variableId ?? '';
  const attributeOptions =
    state.option === 'answers' || state.option === 'number'
      ? attributeOptionsFor(environment, state.option)
      : [];
  const answerOptions =
    state.option === 'answers'
      ? (
          choices.find((choice) => choice.name === state.value)?.options ?? []
        ).map((option) => ({
          value: option.caseKey,
          label:
            environment.naming.answerLabel(state.value ?? '', option.caseKey) ??
            option.caseKey,
        }))
      : [];

  const caseOf = (key: string) =>
    cases === undefined ? null : (
      <div key={key} data-logic-case={key} className={LOGIC_CASE_CLASSES}>
        <LogicCaseHeading>{cases.heading(key)}</LogicCaseHeading>
        {cases.content(key)}
      </div>
    );
  const conditionCases =
    cases === undefined
      ? undefined
      : {
          heading: ({ conditionId }: ConditionVersionMeta) =>
            cases.heading(conditionVersionKey(conditionId)),
          content: ({ conditionId }: ConditionVersionMeta) =>
            cases.content(conditionVersionKey(conditionId)),
        };

  // The fields are spaced by their own margins, as every list of fields is.
  return (
    <>
      {/*
        The logic, and the attribute that it reads, side by side: the
        attribute is chosen for the logic. What each kind of logic does is
        said in the list it is chosen from. The attribute's column is as
        wide as its pill (at most 45% of the row), and the logic takes the
        rest, so that the name of the chosen logic is read in full: the
        settings name it nowhere else. Side by side, the first field's own
        margin spaces the pair from what follows; alone, the logic is spaced
        by the margin of the element around it. Either way the logic's
        field stays where it is, with focus in it, as it changes.
      */}
      <div
        className={
          readsAttribute
            ? 'grid grid-cols-[minmax(0,1fr)_fit-content(45%)] gap-x-4'
            : 'not-last:mb-8'
        }
      >
        <UnconnectedField
          name={`${name}-logic`}
          label={intl.formatMessage(logicMessages.logicLabel)}
          component={SelectField}
          readOnly={readOnly}
          options={LOGIC_OPTIONS.map((option) => {
            const unavailable =
              option === state.option
                ? undefined
                : logicOptionUnavailableReason(intl, option, availability);
            return {
              value: option,
              label: logicOptionLabel(intl, option, subject),
              // What the option does, or why it cannot be chosen here.
              description:
                unavailable ?? logicOptionDescription(intl, option, subject),
              disabled: unavailable !== undefined,
            };
          })}
          value={state.option}
          onChange={(next) => {
            if (!isLogicOption(next) || next === state.option) return;
            const written: Record<string, ConditionDraft> = {};
            const changed = logicBlockWithOption(
              state,
              next,
              choices,
              (when) => {
                const added = newConditionVersion(when);
                written[added.conditionVersion.conditionId] = added.condition;
                return added.conditionVersion;
              },
            );
            apply(changed, written);
          }}
        />
        {readsAttribute && (
          <UnconnectedField
            name={`${name}-attribute`}
            label={intl.formatMessage(messages.attribute)}
            component={VariablePickerField}
            {...(formScope === undefined
              ? { options: attributeOptions }
              : {
                  groups: formAnswerGroups(
                    attributeOptions,
                    formScope,
                    intl,
                    variableOfChoice,
                  ),
                })}
            readOnly={readOnly}
            value={state.value}
            onChange={(next) => {
              if (
                typeof next === 'string' &&
                next !== '' &&
                next !== state.value
              ) {
                apply(logicBlockWithValue(state, next, choices));
              }
            }}
          />
        )}
      </div>
      {(state.option === 'if' || state.option === 'ifNot') && (
        <FormAnswerScopeProvider value={formScope}>
          <ConditionVersions
            name={name}
            conditionVersions={state.conditionVersions}
            conditions={versionConditions}
            problems={rowProblems}
            {...(conditionCases !== undefined && { cases: conditionCases })}
            onChange={(conditionVersions, conditions) => {
              setTouched((before) => {
                const changed = conditionVersions
                  .map(({ conditionId }) => conditionId)
                  // A version just added has not been changed yet.
                  .filter(
                    (conditionId) =>
                      Object.hasOwn(versionConditions, conditionId) &&
                      conditions[conditionId] !==
                        versionConditions[conditionId],
                  );
                return changed.every((conditionId) => before.has(conditionId))
                  ? before
                  : new Set([...before, ...changed]);
              });
              const rowsChanged =
                conditionVersions.length !== state.conditionVersions.length ||
                conditionVersions.some(
                  (conditionVersion, index) =>
                    conditionVersion.conditionId !==
                    state.conditionVersions[index]?.conditionId,
                );
              const written = Object.fromEntries(
                conditionVersions.flatMap((conditionVersion) => {
                  const condition = conditions[conditionVersion.conditionId];
                  return condition === undefined
                    ? []
                    : [[conditionVersion.conditionId, condition]];
                }),
              );
              if (rowsChanged) {
                apply({ ...state, conditionVersions }, written);
              } else {
                writeConditionsTo(environment, written);
              }
            }}
          />
          {caseOf(OTHERWISE_VERSION)}
        </FormAnswerScopeProvider>
      )}
      {state.option === 'answers' && answerOptions.length > 0 && (
        <UnconnectedField
          name={`${name}-answers`}
          label={intl.formatMessage(
            subject === 'content'
              ? messages.answersWithVersions
              : messages.answersWithWording,
          )}
          component={CheckboxGroupField}
          options={answerOptions}
          readOnly={readOnly}
          value={[...state.answerKeys]}
          onChange={(next) => {
            const ticked = new Set((next ?? []).map(String));
            apply({
              ...state,
              // In the attribute's order, whatever order they were ticked in.
              answerKeys: caseKeysOf(choices, state.value).filter((key) =>
                ticked.has(key),
              ),
            });
          }}
        />
      )}
      {(state.option === 'answers' || state.option === 'number') &&
        cases?.keys.map(caseOf)}
    </>
  );
}
