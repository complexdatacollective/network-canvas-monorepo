import { useMemo, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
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
import {
  parameterProblemOf,
  parameterProblemText,
} from '../../fields/dynamicText/functionProblems.ts';
import {
  listControlIn,
  useConfirmChange,
} from '../../fields/dynamicText/useConfirmChange.ts';
import {
  isNoValue,
  UNCHOSEN,
  VALUE_PARAMETERS,
  type ValueOutcome,
  type ValueType,
} from './attributeForm.ts';
import type { EditedAttribute } from './ownerValues.ts';
import { ValuePicker } from './ValuePicker.tsx';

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
  const rows = useRef<HTMLDivElement>(null);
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
    <div ref={rows} className="min-w-0">
      <ValuePicker
        parameter={parameter}
        draft={draft}
        source={source}
        limits={{
          refuses,
        }}
        {...(offersNoValue && {
          noValue: {
            chosen: none,
            choose: () =>
              confirmChange(
                draft,
                UNCHOSEN,
                () => onChange({ none: true }),
                listControlIn(rows),
              ),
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
          else {
            confirmChange(
              draft,
              next,
              () => onChange(next),
              listControlIn(rows),
            );
          }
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
