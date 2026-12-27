import type { ReactNode } from 'react';

import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { variableRoleConflictsOf } from '@codaco/protocol-builder-core/derived/issues';
import type {
  CurrentProtocol,
  VariableRoleHit,
} from '@codaco/protocol-validation';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderStrong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const messages = defineMessages({
  unknownStage: {
    id: 'protocolBuilder.variableRoleConflictsAlert.unknownStage',
    defaultMessage: 'an unknown stage',
    description: 'Fallback for a referenced stage no longer in the protocol.',
  },
  anAttributeIsWrittenBothWith: {
    id: 'protocolBuilder.variableRoleConflictsAlert.anAttributeIsWrittenBothWith',
    defaultMessage: 'An attribute is written both with and without validation',
    description:
      'Title of the warning in the Issues panel of the toolbar when exactly one attribute (codebook variable) is written by a form with validation and by another stage type without validation.',
  },
  attributesAreWrittenBothWith: {
    id: 'protocolBuilder.variableRoleConflictsAlert.attributesAreWrittenBothWith',
    defaultMessage:
      '{value1, number} attributes are written both with and without validation',
    description:
      'Title of the warning in the Issues panel used for more than one conflicting attribute. value1 is the count of attributes written by both validated and unvalidated stages.',
  },
  valuesWrittenOutsideAFormBypass: {
    id: 'protocolBuilder.variableRoleConflictsAlert.valuesWrittenOutsideAFormBypass',
    defaultMessage:
      "Values written outside a form bypass the attribute's validation rules, so forms elsewhere can receive values they would reject. For each attribute below, remove it from either the form or the other stage.",
    description:
      'Explanatory text in the warning in the Issues panel about attributes written both with and without validation. Tells the researcher to remove each listed attribute from either the form or the other stage.',
  },
  collectedByAForm: {
    id: 'protocolBuilder.variableRoleConflictsAlert.collectedByAForm',
    defaultMessage:
      '<strong>{value1}</strong> — collected by a form in {value3}; written without validation in {value4}',
    description:
      'One line in the list of the warning in the Issues panel, for a conflicting attribute. value1 is the attribute name (shown bold), value3 is a list of stage names containing the form, value4 is a list of stages that write it without validation.',
  },
});

/**
 * Every stage carries a required, non-empty `label`, so a hit's stage is
 * only ever missing when its `stageIndex` couldn't be resolved (see
 * `findVariableRoleConflicts`); that case still renders a legible fallback
 * instead of an empty string. De-duplicated so a stage writing the variable
 * from several prompts lists once, not once per hit.
 */
const describeHits = (
  stages: { label: string }[],
  hits: VariableRoleHit[],
  intl: IntlShape,
): string =>
  intl.formatList([
    ...new Set(
      hits.map(
        (hit) =>
          (hit.stageIndex !== undefined
            ? stages[hit.stageIndex]?.label
            : undefined) ?? intl.formatMessage(messages.unknownStage),
      ),
    ),
  ]);

const stagesOf = ({ stages }: CurrentProtocol) => stages;

export const useVariableRoleConflictsAlertShown = () =>
  useEditorProtocol(variableRoleConflictsOf).length > 0;

/**
 * Warning in the Issues panel shown when a codebook variable is written both by a form
 * (validated) and by a bin/highlight/census/etc. elsewhere in the protocol.
 * Values written outside a form bypass the variable's validation rules, so a
 * form collecting the same variable can receive values it would otherwise
 * reject. Renders nothing when the protocol has no such conflicts.
 */
const VariableRoleConflictsAlert = () => {
  const intl = useAppIntl();
  const conflicts = useEditorProtocol(variableRoleConflictsOf);
  const stages = useEditorProtocol(stagesOf);

  if (conflicts.length === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>
        {conflicts.length === 1
          ? intl.formatMessage(messages.anAttributeIsWrittenBothWith)
          : intl.formatMessage(messages.attributesAreWrittenBothWith, {
              value1: conflicts.length,
            })}
      </AlertTitle>
      <AlertDescription>
        <span className="block">
          {intl.formatMessage(messages.valuesWrittenOutsideAFormBypass)}
        </span>
        <ul className="mt-2 list-disc ps-5">
          {conflicts.map((conflict) => (
            <li
              key={`${conflict.subject.entity}:${conflict.subject.type ?? ''}:${conflict.variableId}`}
            >
              {intl.formatMessage(messages.collectedByAForm, {
                value1: conflict.variableName,
                strong: renderStrong,
                value3: describeHits(stages, conflict.validated, intl),
                value4: describeHits(stages, conflict.unvalidated, intl),
              })}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
};

export default VariableRoleConflictsAlert;
