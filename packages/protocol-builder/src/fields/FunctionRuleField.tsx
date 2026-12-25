import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import InlineValueControl from '@codaco/fresco-ui/form/fields/InlineValueControl';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import { readOwnProperty } from '@codaco/shared-consts';

import type { FunctionRuleSource } from './dynamicText/editorEnvironment.ts';
import { entityGroups, parseFunctionRow } from './dynamicText/entityGroups.ts';
import {
  functionDescription,
  functionParameters,
} from './dynamicText/functionCatalog.ts';
import { functionPillDataOf } from './dynamicText/functionDraft.ts';
import { newPill } from './dynamicText/functionPill.ts';
import {
  functionPillOf,
  useFunctionSlots,
} from './dynamicText/useFunctionSlots.tsx';
import {
  functionRulePillName,
  type FunctionRuleValue,
} from './functionRuleValue.ts';
import VariablePickerList from './VariablePickerList.tsx';
import { VariablePill, VariablePillDescription } from './VariablePill.tsx';

const messages = defineMessages({
  change: {
    id: 'protocolBuilder.ruleEditor.changeFunction',
    defaultMessage: 'Change function',
    description:
      'Button beside the function that a rule compares the result of, which opens the list of functions to choose another. A function is a calculation that Network Canvas provides, such as Node number.',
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
  FunctionRuleValue,
  'div',
  {
    /** The owner's uses of functions, and whether some can be added. */
    source: FunctionRuleSource;
  }
>;

/**
 * Chooses the function whose result a rule compares: from the same groups as
 * the Insert attribute menu's, without the values that text shows. The
 * function is then drawn as its pill, with each parameter in a slot inside
 * it, exactly as in the text of an editor (`useFunctionSlots`). A new
 * function's first slot takes the keyboard at once.
 *
 * The function and its parameters are the field's value
 * (`FunctionRuleValue`), complete or not: `functionParametersValidation`
 * refuses it while a parameter is wrong, and the rule editor adds it to the
 * owner's functions when the rule is saved.
 */
export default function FunctionRuleField({
  id,
  value,
  onChange,
  source,
  readOnly,
  disabled,
  'aria-describedby': ariaDescribedBy,
  'aria-labelledby': ariaLabelledBy,
}: FunctionRuleFieldProps) {
  const intl = useAppIntl();
  const [choosing, setChoosing] = useState(false);
  // The function chosen here, whose first slot takes the keyboard.
  const [justChosen, setJustChosen] = useState<string | undefined>(undefined);
  const { refuses } = source;
  const { slots, textOf, controlsFor, menuOpen } = useFunctionSlots({
    source,
    stored: source.functions,
    ...(refuses !== undefined && { refusesFor: () => refuses }),
    size: 'md',
  });
  const editable =
    readOnly !== true && disabled !== true && source.add !== undefined;
  const use = readOwnProperty(value?.uses, value?.id);

  if (value !== undefined && use !== undefined && !choosing) {
    const name = functionRulePillName(value);
    const data = { uses: value.uses };
    const hasSlots = editable && functionParameters(use.function).length > 0;
    return (
      <div
        id={id}
        role="group"
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        className="flex min-w-0 flex-col items-start gap-1"
        // The keyboard is still in the field while it is in a slot's menu,
        // which is drawn outside the field's element: the form does not check
        // the field until the keyboard leaves it.
        onBlur={(event) => {
          if (menuOpen) event.stopPropagation();
        }}
        // Once only: the form disables the field while it is submitted, and
        // the pill is then drawn again.
        onFocus={() => setJustChosen(undefined)}
      >
        <div className="flex max-w-full flex-wrap items-center gap-3">
          {hasSlots ? (
            <InlineValueControl
              // Another function is another control, with slots of its own.
              key={value.id}
              valueId={name}
              data={data}
              slots={slots}
              onChange={(next) => {
                const changed = functionPillDataOf(next);
                if (changed !== undefined) {
                  onChange?.({ id: value.id, uses: changed.uses });
                }
              }}
              entersOnMount={justChosen === value.id}
            />
          ) : (
            <VariablePill
              name={textOf({ rootId: value.id, data })}
              kind="function"
              size="md"
              describeKind
            />
          )}
          {editable && (
            <Button
              type="button"
              variant="text"
              onClick={() => setChoosing(true)}
            >
              {intl.formatMessage(messages.change)}
            </Button>
          )}
        </div>
        <VariablePillDescription>
          {functionDescription(intl, use.function)}
        </VariablePillDescription>
        {hasSlots &&
          controlsFor((asked) =>
            asked === name ? functionPillOf(name, data) : undefined,
          )}
      </div>
    );
  }

  const groups = entityGroups(intl, source, {
    values: false,
    functions: editable,
    ...(source.site !== undefined && { site: source.site }),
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
        onSelect={(row) => {
          const parsed = parseFunctionRow(row);
          if (parsed === undefined) return;
          const pill = newPill(
            parsed.kind,
            parsed.role,
            Object.keys(source.codebook?.node ?? {}),
          );
          setJustChosen(pill.id);
          setChoosing(false);
          onChange?.({ id: pill.id, uses: pill.data.uses });
        }}
        onOpenChange={(next) => {
          if (!next && use !== undefined) setChoosing(false);
        }}
      />
    </div>
  );
}
