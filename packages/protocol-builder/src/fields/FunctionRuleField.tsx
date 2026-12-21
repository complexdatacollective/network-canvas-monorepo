import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  dynamicValueNameFor,
  type Functions,
} from '@codaco/protocol-validation';

import type { FunctionRuleSource } from './dynamicText/editorEnvironment.ts';
import {
  entityGroups,
  opensFunctionParameters,
  parseFunctionRow,
} from './dynamicText/entityGroups.ts';
import { functionParameters } from './dynamicText/functionCatalog.ts';
import { FunctionParameters } from './dynamicText/FunctionParameterField.tsx';
import {
  type FunctionPillData,
  newPill,
  pillUses,
} from './dynamicText/functionPill.ts';
import VariablePickerList from './VariablePickerList.tsx';
import { VariablePill } from './VariablePill.tsx';

const messages = defineMessages({
  change: {
    id: 'protocolBuilder.ruleEditor.changeFunction',
    defaultMessage: 'Change function',
    description:
      'Button beside the function that a rule compares the result of, which opens the list of functions to choose another. A function is a calculation that Network Canvas provides, such as Node number.',
  },
  use: {
    id: 'protocolBuilder.ruleEditor.useFunction',
    defaultMessage: 'Use this function',
    description:
      'Button under the parameters of a function chosen in the rule editor, which makes the rule compare the result of the function with these parameters. A parameter is a value that a function is given, such as the text that Find attribute looks for.',
  },
  back: {
    id: 'protocolBuilder.ruleEditor.backToFunctions',
    defaultMessage: 'Back',
    description:
      'Button under the parameters of a function chosen in the rule editor, which goes back to the list of functions without choosing it.',
  },
  searchPlaceholder: {
    id: 'protocolBuilder.ruleEditor.findFunction',
    defaultMessage: 'Find a function…',
    description:
      'Placeholder in the search box above the list of functions in the rule editor, from which a researcher chooses the function whose result a rule compares. A function is a calculation that Network Canvas provides.',
  },
  noFunctions: {
    id: 'protocolBuilder.ruleEditor.noFunctions',
    defaultMessage:
      'There is no function whose result a rule can compare here.',
    description:
      'Shown in place of the list of functions in the rule editor when no function can be compared where the rule is used.',
  },
});

/** The accessible name of the list of functions: English. */
const LIST_LABEL = 'Functions';

/** The accessible name of the search box above it: English. */
const SEARCH_LABEL = 'Find a function';

type FunctionRuleFieldProps = CreateFormFieldProps<
  string,
  'div',
  {
    /** The owner's uses of functions, and how to add some. */
    source: FunctionRuleSource;
  }
>;

/**
 * Chooses the use of a function whose result a rule compares, by its id
 * among the owner's uses: the functions in the same groups as the Insert
 * attribute menu's, without the values that text shows, then the parameters
 * of the one chosen (design §3: a rule can compare "Find attribute (name)"
 * or "Node number"). The parameters are a draft in the dialog
 * (`FunctionPillData`), which a rule cannot read Labels or dynamic
 * attributes in. Choosing one adds the new use, and every use nested in its
 * parameters, through `source`, and the rule stores its id. In the rule
 * editor, `source` keeps the uses until the rule is saved
 * (`RuleEditorDialog`).
 */
export default function FunctionRuleField({
  id,
  value,
  onChange,
  source,
  readOnly,
  disabled,
  'aria-describedby': ariaDescribedBy,
}: FunctionRuleFieldProps) {
  const intl = useAppIntl();
  const [choosing, setChoosing] = useState(false);
  const [step, setStep] = useState<
    Readonly<{ rootId: string; data: FunctionPillData }> | undefined
  >(undefined);
  const chosen =
    value !== undefined &&
    value !== '' &&
    Object.hasOwn(source.functions, value)
      ? value
      : undefined;
  const editable =
    readOnly !== true && disabled !== true && source.add !== undefined;

  const choose = (rootId: string, uses: Functions) => {
    if (source.add === undefined) return;
    source.add(uses);
    onChange?.(rootId);
    setStep(undefined);
    setChoosing(false);
  };

  const stepUse = step === undefined ? undefined : step.data.uses[step.rootId];
  if (step !== undefined && stepUse !== undefined) {
    const uses = pillUses(step.rootId, step.data);
    return (
      <div
        id={id}
        aria-describedby={ariaDescribedBy}
        data-function-rule-step=""
      >
        <FunctionParameters
          kind={stepUse.function}
          rootId={step.rootId}
          data={step.data}
          onChange={(data) => setStep({ ...step, data })}
          source={{ ...source, readsDynamicAttributes: false }}
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="text"
            onClick={() => setStep(undefined)}
          >
            {intl.formatMessage(messages.back)}
          </Button>
          <Button
            type="button"
            size="sm"
            color="primary"
            disabled={uses === undefined}
            onClick={() => {
              if (uses !== undefined) choose(step.rootId, uses);
            }}
          >
            {intl.formatMessage(messages.use)}
          </Button>
        </div>
      </div>
    );
  }

  if (chosen !== undefined && !choosing) {
    return (
      <div
        id={id}
        aria-describedby={ariaDescribedBy}
        className="flex flex-wrap items-center gap-3"
      >
        <VariablePill
          {...source.naming.pillFor(
            dynamicValueNameFor({ kind: 'function', id: chosen }),
          )}
          size="md"
          describeKind
        />
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="text"
            onClick={() => setChoosing(true)}
          >
            {intl.formatMessage(messages.change)}
          </Button>
        )}
      </div>
    );
  }

  const groups = entityGroups(intl, source, {
    values: false,
    functions: editable,
  });
  return (
    <div
      id={id}
      aria-describedby={ariaDescribedBy}
      className="border-outline rounded-sm border"
    >
      <VariablePickerList
        aria-label={LIST_LABEL}
        groups={groups}
        emptyMessage={intl.formatMessage(messages.noFunctions)}
        searchPlaceholder={intl.formatMessage(messages.searchPlaceholder)}
        searchLabel={SEARCH_LABEL}
        optionPill={(option) => ({
          name: presentationalTextValue(option.label),
          kind: 'function',
        })}
        opensStep={opensFunctionParameters}
        onSelect={(row) => {
          const parsed = parseFunctionRow(row);
          if (parsed === undefined) return;
          const pill = newPill(
            parsed.kind,
            parsed.role,
            Object.keys(source.codebook?.node ?? {}),
          );
          if (functionParameters(parsed.kind).length > 0) {
            setStep({ rootId: pill.id, data: pill.data });
            return;
          }
          const uses = pillUses(pill.id, pill.data);
          if (uses !== undefined) choose(pill.id, uses);
        }}
        onOpenChange={(next) => {
          if (!next && chosen !== undefined) setChoosing(false);
        }}
      />
    </div>
  );
}
