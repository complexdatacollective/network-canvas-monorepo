import { useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { ConfirmOptions } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import FieldErrors from '@codaco/fresco-ui/form/FieldErrors';

import { readsDynamicAttribute } from '../../fields/dynamicText/definitionReads.ts';
import {
  parameterSourceOf,
  useDynamicTextEnvironment,
} from '../../fields/dynamicText/editorEnvironment.ts';
import {
  nestedIdOf,
  type ValueDraft,
} from '../../fields/dynamicText/functionDraft.ts';
import { NestedParameters } from '../../fields/dynamicText/FunctionParameterField.tsx';
import { losesValues } from '../../fields/dynamicText/functionPill.ts';
import {
  parameterProblemOf,
  parameterProblemText,
} from '../../fields/dynamicText/functionProblems.ts';
import {
  isNoValue,
  UNCHOSEN,
  VALUE_PARAMETERS,
  type ValueOutcome,
  type ValueType,
} from './attributeForm.ts';
import type { EditedAttribute } from './ownerValues.ts';
import { ValuePicker } from './ValuePicker.tsx';

const messages = defineMessages({
  dropTitle: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersTitle',
    defaultMessage: 'Delete values?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to the value of a dynamic attribute that deletes values chosen for the parameters of a function.',
  },
  dropDescription: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersDescription',
    defaultMessage: 'This change deletes values that you have already set.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to the value of a dynamic attribute that deletes values chosen for the parameters of a function.',
  },
  dropConfirm: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersConfirm',
    defaultMessage: 'Delete values',
    description:
      'Button that confirms a change to the value of a dynamic attribute that deletes values chosen for the parameters of a function.',
  },
});

/**
 * Asks before a change to a value deletes what has been set in the parameters
 * of a function, and makes the change once that is confirmed, or at once where
 * nothing is lost.
 */
const useConfirmChange = () => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return (
    before: ValueDraft,
    after: ValueDraft,
    change: () => void,
    finalFocus?: ConfirmOptions['finalFocus'],
  ) => {
    if (!losesValues(before, after)) {
      change();
      return;
    }
    void confirm({
      title: intl.formatMessage(messages.dropTitle),
      description: intl.formatMessage(messages.dropDescription),
      confirmLabel: intl.formatMessage(messages.dropConfirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      ...(finalFocus !== undefined && { finalFocus }),
      onConfirm: change,
    });
  };
};

type ValueRowsProps = Readonly<{
  /** The value, or what a case gives, while nothing has been chosen for it. */
  'value': ValueOutcome | undefined;
  'type': ValueType;
  'edited': EditedAttribute;
  'onChange': (value: ValueOutcome) => void;
  /** Whether “No value” can be chosen, as it can for “Otherwise”. */
  'offersNoValue'?: boolean;
  /** Whether what is not complete is marked. */
  'showsProblems': boolean;
  /**
   * The id of the sentence that says what is wrong with the value itself, where
   * it is not said by the field around it.
   */
  'problemId'?: string;
  /** Whether the rows have the width of the dialog (`NestedParameters`). */
  'inline'?: boolean;
  'disabled': boolean;
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
}>;

/**
 * A value of a dynamic attribute, and under it a row for each parameter of the
 * function that gives it, to any depth. Read inside an `OwnerEnvironment`.
 */
export function ValueRows({
  value,
  type,
  edited,
  onChange,
  offersNoValue = false,
  showsProblems,
  problemId,
  inline = false,
  disabled,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: ValueRowsProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const source = parameterSourceOf(environment);
  const confirmChange = useConfirmChange();
  const { codebook, owner, id } = edited;
  const refuses = useMemo(
    () => readsDynamicAttribute(codebook, owner, id),
    [codebook, owner, id],
  );
  const parameter = VALUE_PARAMETERS[type];
  const none = isNoValue(value);
  const draft = value === undefined || none ? UNCHOSEN : (value as ValueDraft);
  const rootId = nestedIdOf(draft.value);
  const problem =
    showsProblems && !none
      ? parameterProblemOf(parameter, draft.value)
      : undefined;
  return (
    <div className="min-w-0">
      <ValuePicker
        parameter={parameter}
        draft={draft}
        source={source}
        limits={{
          refuses,
          // Only a Text dynamic attribute can have an encrypted answer.
          withinControl: type !== 'text',
        }}
        {...(offersNoValue && {
          noValue: {
            chosen: none,
            choose: () =>
              confirmChange(draft, UNCHOSEN, () => onChange({ none: true })),
          },
        })}
        invalid={problem !== undefined}
        disabled={disabled}
        aria-labelledby={labelledBy}
        aria-describedby={
          problem === undefined || problemId === undefined
            ? describedBy
            : problemId
        }
        onChange={(next, how) => {
          if (how === 'typed') onChange(next);
          else confirmChange(draft, next, () => onChange(next));
        }}
      />
      {problemId !== undefined && (
        <FieldErrors
          id={problemId}
          errors={
            problem === undefined ? [] : [parameterProblemText(intl, problem)]
          }
          show={problem !== undefined}
        />
      )}
      {rootId !== undefined && (
        <NestedParameters
          rootId={rootId}
          ofUse={rootId}
          data={draft}
          source={source}
          refuses={refuses}
          showsProblems={showsProblems}
          confirmChange={confirmChange}
          inline={inline}
          disabled={disabled}
          onChange={({ uses }) => onChange({ ...draft, uses })}
        />
      )}
    </div>
  );
}
