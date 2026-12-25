import { useContext, useId, useMemo } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import DatePickerField from '@codaco/fresco-ui/form/fields/DatePicker';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import type { FunctionParameterDefinition } from '@codaco/protocol-validation';

import { nodeTypeColor } from '../../fields/attributeGroups.ts';
import type { FunctionParameterSource } from '../../fields/dynamicText/editorEnvironment.ts';
import {
  functionRowValue,
  parseFunctionRow,
  rowPill,
} from '../../fields/dynamicText/entityGroups.ts';
import { functionReading } from '../../fields/dynamicText/functionCatalog.ts';
import {
  isAlwaysTyped,
  type LiteralKind,
  typedLiterals,
  type ValueDraft,
} from '../../fields/dynamicText/functionDraft.ts';
import {
  choiceOfRow,
  edgeTypeRows,
  LITERAL_ROW,
  literalMessages,
  type ParameterLimits,
  parameterValueGroups,
  typedGroupMessages,
  typeRow,
} from '../../fields/dynamicText/FunctionParameterMenu.tsx';
import {
  chosenValue,
  type SlotChoice,
  type SlotShape,
  slotShapeOf,
  subjectRoleOf,
  typedValue,
} from '../../fields/dynamicText/functionPill.ts';
import { EdgeTypeGlyph } from '../../fields/EdgeTypeName.tsx';
import EntityTypePickerField from '../../fields/EntityTypePickerField.tsx';
import VariablePickerField from '../../fields/VariablePickerField.tsx';
import type { VariablePickerGroup } from '../../fields/VariablePickerList.tsx';
import { StageEditorFormContext } from '../../form/stageEditorContext.ts';
import { useHasProtocolBuilderHost } from '../../state/context.ts';

const messages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.valuePicker.placeholder',
    defaultMessage: 'Select a value',
    description:
      'Shown in the control that chooses the value of a dynamic attribute, or of a parameter of a function, while nothing has been chosen.',
  },
  search: {
    id: 'protocolBuilder.valuePicker.search',
    defaultMessage: 'Find a value…',
    description:
      'Placeholder in the search box at the top of the list of attributes and functions that can be a value.',
  },
  noMatches: {
    id: 'protocolBuilder.valuePicker.noMatches',
    defaultMessage: 'Nothing matches “{query}”.',
    description:
      'Shown in the list of attributes and functions that can be a value when none of them matches the search. query is what the researcher typed and is not translated.',
  },
  missing: {
    id: 'protocolBuilder.valuePicker.missing',
    defaultMessage: 'This value is no longer available. Choose another one.',
    description:
      'Shown under the control that chooses a value when the attribute that was chosen has been deleted, or can no longer be used here.',
  },
  missingName: {
    id: 'protocolBuilder.valuePicker.missingName',
    defaultMessage: 'Unknown value',
    description:
      'Name of the value that was chosen, in the control that chooses a value, when it has been deleted, so that its own name is not known.',
  },
  number: {
    id: 'protocolBuilder.valuePicker.number',
    defaultMessage: 'A number',
    description:
      'Entry in the list of values: the value is a number that the researcher types.',
  },
  numberDescription: {
    id: 'protocolBuilder.valuePicker.numberDescription',
    defaultMessage: 'The same number in every interview.',
    description:
      'Second line of the entry “A number” in the list of values: the number that the researcher types does not change between interviews.',
  },
  date: {
    id: 'protocolBuilder.valuePicker.date',
    defaultMessage: 'A date',
    description:
      'Entry in the list of values: the value is a date that the researcher types.',
  },
  dateDescription: {
    id: 'protocolBuilder.valuePicker.dateDescription',
    defaultMessage: 'The same date in every interview.',
    description:
      'Second line of the entry “A date” in the list of values: the date that the researcher types does not change between interviews.',
  },
  other: {
    id: 'protocolBuilder.valuePicker.otherGroup',
    defaultMessage: 'Other',
    description:
      'Heading of the last group in the list of values for “Otherwise”. The group has one entry, “No value”.',
  },
  noValueDescription: {
    id: 'protocolBuilder.valuePicker.noValueDescription',
    defaultMessage: 'The attribute has no value when no case applies.',
    description:
      'Second line of the entry “No value” in the list of values for “Otherwise”, which applies when the rules of none of the cases match.',
  },
  nodeTypePlaceholder: {
    id: 'protocolBuilder.functions.nodeTypePlaceholder',
    defaultMessage: 'Choose a node type',
    description:
      'Shown in the node type control of the function Number of nodes before the researcher has chosen the node type whose nodes it counts.',
  },
});

/** The choice, for “Otherwise”, that a dynamic attribute has no value. */
export const noValueMessage = defineMessages({
  noValue: {
    id: 'protocolBuilder.valuePicker.noValue',
    defaultMessage: 'No value',
    description:
      'Choice for “Otherwise” in the editor of a dynamic attribute: when the rules of none of the cases match, the dynamic attribute has no value.',
  },
}).noValue;

/** Said by a list of attributes and functions in which nothing matches. */
export const nothingMatchesMessage = messages.noMatches;

const WORDING = {
  placeholder: messages.placeholder,
  searchOnlyPlaceholder: messages.search,
  noMatches: messages.noMatches,
  missingAttribute: messages.missing,
  missingOptionLabel: messages.missingName,
};

/** What a screen reader calls the search box and the list: English. */
const ACCESSIBLE_NAMES = {
  create: 'Find a value',
  only: 'Find a value',
  list: 'Values',
};

const NO_VALUE_ROW = 'noValue';

/** How a literal is entered in the list: the kinds that it can be typed as. */
const literalOption = (
  intl: IntlShape,
  literal: LiteralKind,
): VariablePickerGroup['options'][number] => {
  const value = `${LITERAL_ROW}${literal}`;
  switch (literal) {
    case 'number':
      return {
        value,
        type: 'number',
        label: intl.formatMessage(messages.number),
        description: intl.formatMessage(messages.numberDescription),
      };
    case 'date':
      return {
        value,
        type: 'datetime',
        label: intl.formatMessage(messages.date),
        description: intl.formatMessage(messages.dateDescription),
      };
    case 'text':
    case 'pattern':
    default:
      return {
        value,
        type: 'text',
        label: intl.formatMessage(literalMessages[literal]),
      };
  }
};

/** The row of the list that `draft` is, if anything has been chosen. */
const rowOf = (
  shape: SlotShape,
  draft: ValueDraft,
  groups: readonly VariablePickerGroup[],
): string | undefined => {
  switch (shape.kind) {
    case 'literal':
      return `${LITERAL_ROW}${shape.literal}`;
    case 'value':
      return shape.name;
    case 'nested': {
      const use = draft.uses[shape.id];
      if (use === undefined) return undefined;
      const row = functionRowValue(
        use.function,
        functionReading(use.function) === 'none'
          ? undefined
          : subjectRoleOf(use, draft),
      );
      const rows = groups.flatMap(({ options }) =>
        options.map(({ value }) => value),
      );
      // A function whose entity is not known yet is any row of its kind.
      return rows.includes(row)
        ? row
        : (rows.find((each) => parseFunctionRow(each)?.kind === use.function) ??
            row);
    }
    case 'entityType':
    default:
      return undefined;
  }
};

export type ValuePickerProps = Readonly<{
  /** The id of the list's control, for a label that names it. */
  'id'?: string | undefined;
  /** What the value can be: a parameter of a function, or like one. */
  'parameter': FunctionParameterDefinition;
  'draft': ValueDraft;
  /**
   * Told the next value. What is chosen from the list can take the place of a
   * function and what was set in it; what is typed never does.
   */
  'onChange': (next: ValueDraft, how: 'chosen' | 'typed') => void;
  'source': FunctionParameterSource;
  'limits': ParameterLimits;
  /**
   * For “Otherwise”: the choice that there is no value, whether it is made
   * now, and what makes it.
   */
  'noValue'?: Readonly<{ chosen: boolean; choose: () => void }>;
  'invalid': boolean;
  'disabled'?: boolean;
  'readOnly'?: boolean;
  /** Names the list, and the box that a value is typed in. */
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
}>;

/**
 * Chooses one value from one list: the owner's attributes and dynamic
 * attributes, the functions that give a value of the type, the interview's
 * dynamic attributes, and last a value that the researcher types, whose box is
 * then beside the list. A value that can only be typed (Find attribute's
 * search) has a list of the ways to type it, the node type that Number of nodes
 * counts has a list of the node types, and the edge type that Number of edges
 * counts has a list of any type and the edge types. What a chosen function
 * needs is not drawn here (`FunctionParameterField`).
 */
export function ValuePicker({
  id: controlId,
  parameter,
  draft,
  onChange,
  source,
  limits,
  noValue,
  invalid,
  disabled = false,
  readOnly = false,
  ...labelled
}: ValuePickerProps) {
  const intl = useAppIntl();
  const id = useId();
  const hasHost = useHasProtocolBuilderHost();
  const stageForm = useContext(StageEditorFormContext);
  const { role, refuses } = limits;
  const offersNoValue = noValue !== undefined;
  const groups = useMemo((): VariablePickerGroup[] => {
    const typed = typedLiterals(parameter);
    return [
      ...parameterValueGroups(intl, source, parameter, {
        role,
        refuses,
      }),
      ...(typed.length > 0
        ? [
            {
              id: 'typed',
              label: intl.formatMessage(typedGroupMessages.heading),
              ordered: true,
              options: typed.map((literal) => literalOption(intl, literal)),
            },
          ]
        : []),
      ...(offersNoValue
        ? [
            {
              id: 'other',
              label: intl.formatMessage(messages.other),
              options: [
                {
                  value: NO_VALUE_ROW,
                  label: intl.formatMessage(noValueMessage),
                  description: intl.formatMessage(messages.noValueDescription),
                },
              ],
            },
          ]
        : []),
    ];
  }, [intl, source, parameter, role, refuses, offersNoValue]);
  const nodeTypes = source.codebook?.node ?? {};
  const shape = slotShapeOf(parameter, draft.value, draft);
  const invalidTarget = invalid && { 'data-field-focus-target': 'invalid' };

  if (shape.kind === 'entityType' && shape.entity === 'edge') {
    return (
      <SelectField
        {...labelled}
        {...invalidTarget}
        id={controlId}
        name={`${id}-edgeType`}
        aria-invalid={invalid}
        disabled={disabled}
        readOnly={readOnly}
        value={typeRow('edge', shape.type)}
        options={edgeTypeRows(intl, source).map(({ value, label, type }) => ({
          value,
          label,
          ...(type !== undefined && {
            glyph: <EdgeTypeGlyph codebook={source.codebook} typeId={type} />,
          }),
        }))}
        onChange={(next) => {
          if (typeof next !== 'string') return;
          const choice = choiceOfRow(next);
          if (choice?.kind !== 'entityType' || choice.type === shape.type) {
            return;
          }
          onChange(chosenValue(parameter, draft, choice, []), 'chosen');
        }}
      />
    );
  }

  if (shape.kind === 'entityType') {
    const field = {
      ...labelled,
      'id': controlId,
      'name': `${id}-nodeType`,
      'aria-invalid': invalid,
      disabled,
      readOnly,
      'value': shape.type,
      'onChange': (next: unknown) => {
        if (typeof next !== 'string' || next === '' || next === shape.type) {
          return;
        }
        onChange(
          chosenValue(parameter, draft, { kind: 'entityType', type: next }, []),
          'chosen',
        );
      },
    };
    // In a stage editor, the node type is chosen as every node type of the
    // stage editor is; elsewhere, from a list of the codebook's types.
    return hasHost && stageForm !== null ? (
      <EntityTypePickerField
        {...field}
        entityType="node"
        // A function counts the nodes of a type that the protocol already
        // has: there is nothing here to make a type for.
        allowCodebookEditing={false}
      />
    ) : (
      <SelectField
        {...field}
        {...invalidTarget}
        placeholder={intl.formatMessage(messages.nodeTypePlaceholder)}
        options={Object.keys(nodeTypes).map((type) => {
          const color = nodeTypeColor(source.codebook, type);
          return {
            value: type,
            label: source.naming.nodeTypeName(type),
            ...(color !== undefined && { color }),
          };
        })}
      />
    );
  }

  const chosenNoValue = noValue?.chosen === true;
  const literal =
    !chosenNoValue && shape.kind === 'literal' ? shape : undefined;
  const choose = (choice: SlotChoice) =>
    onChange(
      chosenValue(parameter, draft, choice, Object.keys(nodeTypes)),
      'chosen',
    );
  const row = chosenNoValue ? NO_VALUE_ROW : rowOf(shape, draft, groups);
  const type = (text: string | undefined) =>
    onChange(typedValue(parameter, draft, text ?? ''), 'typed');
  const typedField = {
    ...labelled,
    'name': `${id}-typed`,
    'aria-invalid': invalid,
    ...invalidTarget,
    disabled,
    readOnly,
    'value': literal?.text ?? '',
    'onChange': type,
  };
  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      <div className="min-w-0 grow basis-56">
        {isAlwaysTyped(parameter) && !offersNoValue ? (
          <SelectField
            {...labelled}
            id={controlId}
            name={`${id}-value`}
            disabled={disabled}
            readOnly={readOnly}
            value={literal?.literal}
            options={typedLiterals(parameter).map((each) => ({
              value: each,
              label: intl.formatMessage(literalMessages[each]),
            }))}
            onChange={(next) => {
              const kind = typedLiterals(parameter).find(
                (each) => each === next,
              );
              if (kind === undefined || kind === literal?.literal) return;
              choose({ kind: 'literal', literal: kind });
            }}
          />
        ) : (
          <VariablePickerField
            {...labelled}
            id={controlId}
            name={`${id}-value`}
            groups={groups}
            optionPill={(option) => {
              const { value, label } = option;
              if (value === NO_VALUE_ROW) return { name: label };
              const typed = choiceOfRow(value);
              return typed?.kind === 'literal'
                ? {
                    name: label,
                    kind:
                      typed.literal === 'number'
                        ? 'number'
                        : typed.literal === 'date'
                          ? 'datetime'
                          : 'text',
                  }
                : rowPill(source.naming, option);
            }}
            wording={WORDING}
            accessibleNames={ACCESSIBLE_NAMES}
            value={row}
            aria-invalid={invalid && literal === undefined}
            disabled={disabled}
            readOnly={readOnly}
            onChange={(next) => {
              if (next === undefined || next === row) return;
              if (next === NO_VALUE_ROW) {
                noValue?.choose();
                return;
              }
              const choice = choiceOfRow(next);
              if (choice === undefined) return;
              choose(choice);
            }}
          />
        )}
      </div>
      {literal !== undefined &&
        (literal.literal === 'date' ? (
          <div className="min-w-0 grow basis-48">
            <DatePickerField {...typedField} />
          </div>
        ) : (
          <div
            className={
              literal.literal === 'number'
                ? 'min-w-0 basis-28'
                : 'min-w-0 grow basis-48'
            }
          >
            <InputField
              {...typedField}
              inputMode={
                literal.literal !== 'number'
                  ? 'text'
                  : parameter.limits?.whole === true
                    ? 'numeric'
                    : 'decimal'
              }
            />
          </div>
        ))}
    </div>
  );
}
