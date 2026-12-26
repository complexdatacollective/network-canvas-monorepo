import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Section from '@codaco/fresco-ui/Section';

import DraftValidationRulesField, {
  draftRulesIssue,
} from '../../fields/DraftValidationRulesField.tsx';
import { useRowValue } from '../../sections/AttributeCodebookControls.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { validationSectionMessages } from '../codebookMessages.ts';
import {
  hasRules,
  isValidationMap,
  type StageRendering,
} from '../variableValidation.ts';
import { useConfirmRemoveRules } from './useConfirmRemoveRules.ts';
import type { ClearableDateBounds } from './VariableValidationEditor.tsx';

export type DraftVariableValidationSectionProps = Readonly<{
  /** Whose codebook the attribute will be created in. */
  entity: 'node' | 'edge' | 'ego';
  /** The kind of answer the row chose for it. */
  variableType: string;
  /** The name the researcher typed into the picker's create row. */
  variableName: string;
  /** Where in the row the rules are held until its own save creates them. */
  rulesField: string;
  /** The rules the row arrived holding, for the field's seed. */
  initialValue?: unknown;
  /** The attributes a comparison rule may be pointed at. */
  allVariables: Readonly<Record<string, unknown>>;
  stageRendering?: StageRendering;
  disabled?: boolean;
  /**
   * The earliest and latest dates, when the row collects the attribute with
   * the date picker. The row stores them in its own `parameters`, so it hands
   * them over (see `DateBounds`).
   */
  dateBounds?: ClearableDateBounds;
}>;

/**
 * Architect's nested Validation section, for an attribute the row is inventing.
 *
 * The same section a bound attribute gets (`CodebookVariableValidationSection`)
 * with the one difference that matters: there is no codebook record to write
 * to yet, so the rules are a field of the row and are written with the create.
 * The row's save is what refuses a half-set or contradictory map, exactly as
 * Architect's `validation` field did.
 */
export default function DraftVariableValidationSection({
  entity,
  variableType,
  variableName,
  rulesField,
  initialValue,
  allVariables,
  stageRendering,
  disabled = false,
  dateBounds,
}: DraftVariableValidationSectionProps) {
  const intl = useAppIntl();
  const confirmRemoveRules = useConfirmRemoveRules();
  const liveRules = useRowValue(rulesField);

  /**
   * What the rules are judged against, kept live.
   *
   * A validation object is part of what a field registers with and is memoised
   * on a JSON of its rules — which drops functions, so a rebuilt closure would
   * never replace the one registered on the first render. Read through a ref,
   * the rule judges the map against the attribute the row is inventing NOW.
   */
  const judgeAgainst = useLatest({
    variableType,
    variableName,
    allVariables,
    stageRendering,
  });
  const rulesValidation = useMemo(
    () => ({
      custom: messageRuleValidation([
        (value: unknown) => draftRulesIssue({ ...judgeAgainst(), value }),
      ]),
    }),
    [judgeAgainst],
  );

  const seeded = isValidationMap(initialValue) ? initialValue : undefined;

  const hasDates =
    dateBounds !== undefined &&
    (dateBounds.min !== undefined || dateBounds.max !== undefined);
  const seededRules = seeded !== undefined && hasRules(seeded);

  /**
   * Closing the section discards the rules, because they are a field inside
   * it (see fresco-ui's `Section`). The dates are the row's, so they are
   * removed here.
   */
  const requestOpenChange = async (open: boolean): Promise<boolean> => {
    if (open) return true;
    if (
      ((isValidationMap(liveRules) && hasRules(liveRules)) || hasDates) &&
      !(await confirmRemoveRules(false))
    ) {
      return false;
    }
    return dateBounds === undefined || (await dateBounds.onClear());
  };

  return (
    <Section
      title={intl.formatMessage(validationSectionMessages.sectionTitle)}
      description={intl.formatMessage(
        validationSectionMessages.sectionDescription,
      )}
      disabled={disabled}
      toggleable
      defaultOpen={seededRules || hasDates}
      onOpenChange={requestOpenChange}
    >
      <Field<typeof DraftValidationRulesField>
        name={rulesField}
        component={DraftValidationRulesField}
        label={intl.formatMessage(validationSectionMessages.rulesLabel)}
        hint={intl.formatMessage(validationSectionMessages.rulesHint)}
        entity={entity}
        variableType={variableType}
        allVariables={allVariables}
        {...(stageRendering === undefined ? {} : { stageRendering })}
        {...(seeded === undefined ? {} : { initialValue: seeded })}
        {...(dateBounds === undefined ? {} : { dateBounds })}
        {...rulesValidation}
      />
    </Section>
  );
}
