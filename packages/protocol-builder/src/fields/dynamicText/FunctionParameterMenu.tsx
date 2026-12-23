import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import {
  type DynamicValueRole,
  type FunctionKind,
  type FunctionParameterDefinition,
} from '@codaco/protocol-validation';

import NodeTypeName from '../NodeTypeName.tsx';
import { DROPDOWN_COLLISIONS } from '../popupCollisions.ts';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../VariablePickerList.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import { entityGroups, parseFunctionRow } from './entityGroups.ts';
import type { FunctionParameterDraft, SlotChoice } from './functionPill.ts';

const messages = defineMessages({
  kindGroup: {
    id: 'protocolBuilder.functions.parameterKind',
    defaultMessage: 'Value that you type',
    description:
      'Heading of the first group in the list of values for a parameter of a function. Its entries let the researcher type the value of the parameter: as text, as a regular expression or as a number.',
  },
  nodeTypes: {
    id: 'protocolBuilder.functions.nodeTypes',
    defaultMessage: 'Node types',
    description:
      'Heading of the list of node types in the menu of the parameter of the function Number of nodes, which counts the nodes of one type.',
  },
  searchPlaceholder: {
    id: 'protocolBuilder.functions.findValue',
    defaultMessage: 'Find a value…',
    description:
      'Placeholder in the search box at the top of the list of values for a parameter of a function: attributes, dynamic attributes and other functions.',
  },
  noValues: {
    id: 'protocolBuilder.functions.noValues',
    defaultMessage: 'There is no value of the right type to choose here.',
    description:
      'Shown in place of the list of values for a parameter of a function, when nothing in context has the type of value that the parameter takes.',
  },
});

/** The kinds of a typed value, as a parameter's menu and field name them. */
export const literalMessages = defineMessages({
  text: {
    id: 'protocolBuilder.functions.literalText',
    defaultMessage: 'Text',
    description:
      'Entry in the list of values for a parameter of a function, such as the text that the function Find attribute looks for: the parameter is text that the researcher types.',
  },
  pattern: {
    id: 'protocolBuilder.functions.literalPattern',
    defaultMessage: 'Regular expression',
    description:
      'Entry in the list of values for the parameter of the function Find attribute: the parameter is a regular expression that the researcher types. A regular expression is a pattern of text written in a standard notation.',
  },
  number: {
    id: 'protocolBuilder.functions.literalNumber',
    defaultMessage: 'Number',
    description:
      'Entry in the list of values for a parameter of a function, such as how many letters the function First letters keeps: the parameter is a whole number that the researcher types.',
  },
});

/** The accessible name of the menu: English. */
const MENU_LABEL = 'Choose a value';
/** The accessible name of its search box: English. */
const SEARCH_LABEL = 'Find a value';

// The rows that are not values: a literal kind, or a node type.
const LITERAL_ROW = 'literal:';
const NODE_TYPE_ROW = 'nodeType:';

/** The literal that a parameter's value is written as now, if any. */
const currentLiteral = (
  value: FunctionParameterDraft | undefined,
): 'text' | 'pattern' | 'number' | undefined => {
  if (value === undefined || typeof value === 'string') return undefined;
  if ('text' in value) return 'text';
  if ('pattern' in value) return 'pattern';
  if ('number' in value) return 'number';
  return undefined;
};

/**
 * The groups of a parameter's menu: how it is typed (where it can be typed
 * in more than one way, or it has a value now), then the node types (for
 * Number of nodes), then the values and functions of its type, in the
 * Attribute menu's groups (`entityGroups` with `accepts`).
 */
export const parameterMenuGroups = (
  intl: IntlShape,
  source: FunctionParameterSource,
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
  role: DynamicValueRole | undefined,
  refuses?: (name: string) => boolean,
): VariablePickerGroup[] => {
  if (parameter.literals.includes('nodeType')) {
    const types = Object.entries(source.codebook?.node ?? {});
    return [
      {
        id: 'node-types',
        label: intl.formatMessage(messages.nodeTypes),
        options: types.map(([type, definition]) => ({
          value: `${NODE_TYPE_ROW}${type}`,
          label: typeof definition.name === 'string' ? definition.name : type,
        })),
      },
    ];
  }
  const literals = parameter.literals.flatMap(
    (literal): ('text' | 'pattern' | 'number')[] =>
      literal === 'nodeType' ? [] : [literal],
  );
  const now = currentLiteral(value);
  const kinds =
    literals.length > 1 || (literals.length > 0 && now === undefined)
      ? [
          {
            id: 'literal',
            label: intl.formatMessage(messages.kindGroup),
            ordered: true,
            options: literals.map((literal) => ({
              value: `${LITERAL_ROW}${literal}`,
              label: intl.formatMessage(literalMessages[literal]),
            })),
          },
        ]
      : [];
  const values =
    parameter.values === undefined
      ? []
      : entityGroups(intl, source, {
          values: true,
          functions: true,
          accepts: {
            type: parameter.values,
            ...(parameter.effect === 'subject' &&
              role !== undefined && { role }),
            refusesEncrypted: parameter.effect === 'control',
            ...(refuses !== undefined && { refuses }),
          },
        });
  return [...kinds, ...values];
};

/** What a row of a parameter's menu chooses (`parameterMenuGroups`). */
const choiceOfRow = (row: string): SlotChoice | undefined => {
  if (row.startsWith(LITERAL_ROW)) {
    const literal = row.slice(LITERAL_ROW.length);
    return literal === 'text' || literal === 'pattern' || literal === 'number'
      ? { kind: 'literal', literal }
      : undefined;
  }
  if (row.startsWith(NODE_TYPE_ROW)) {
    return { kind: 'nodeType', type: row.slice(NODE_TYPE_ROW.length) };
  }
  const functionRow = parseFunctionRow(row);
  if (functionRow !== undefined) {
    return {
      kind: 'function',
      function: functionRow.kind,
      role: functionRow.role,
    };
  }
  return row === '' ? undefined : { kind: 'value', name: row };
};

/** The row that marks the parameter's value now, for its check. */
const currentRow = (
  value: FunctionParameterDraft | undefined,
): string | undefined => {
  if (value === undefined) return undefined;
  if (typeof value === 'string') return `${NODE_TYPE_ROW}${value}`;
  if ('value' in value) return value.value;
  const literal = currentLiteral(value);
  return literal === undefined ? undefined : `${LITERAL_ROW}${literal}`;
};

/**
 * The menu of a function's parameter: from a slot in the pill, or from the
 * parameter's field in the popover. It lists only values of the type that
 * the parameter takes (`parameterMenuGroups`); a function chosen from it is
 * a new use nested in the parameter.
 */
export function FunctionParameterMenu({
  anchor,
  kind,
  parameter,
  value,
  role,
  source,
  initialQuery,
  refuses,
  onChoose,
  onDismiss,
}: Readonly<{
  anchor: Element;
  kind: FunctionKind;
  parameter: FunctionParameterDefinition;
  value: FunctionParameterDraft | undefined;
  /** The entity that the function is about, for a subject parameter. */
  role: DynamicValueRole | undefined;
  source: FunctionParameterSource;
  /** What was typed in the slot to open the menu, which it searches for. */
  initialQuery?: string;
  /** A value that is not listed: one that reads the pill being edited. */
  refuses?: (name: string) => boolean;
  onChoose: (choice: SlotChoice) => void;
  onDismiss: () => void;
}>) {
  const intl = useAppIntl();
  const groups = parameterMenuGroups(
    intl,
    source,
    parameter,
    value,
    role,
    refuses,
  );
  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) onDismiss();
      }}
    >
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        collisionAvoidance={DROPDOWN_COLLISIONS}
        spacing="none"
        aria-label={MENU_LABEL}
        className="flex max-h-[min(32rem,var(--available-height))] w-max max-w-[min(32rem,var(--available-width))] min-w-72 flex-col"
        keepsFocus
        // The slot or field takes the keyboard back itself.
        finalFocus={false}
        data-function-parameter-menu={`${kind}.${parameter.key}`}
      >
        <VariablePickerList
          aria-label={MENU_LABEL}
          groups={groups}
          {...(initialQuery !== undefined && { initialQuery })}
          renderOption={(option) =>
            option.value.startsWith(NODE_TYPE_ROW) ? (
              <NodeTypeName
                codebook={source.codebook}
                typeId={option.value.slice(NODE_TYPE_ROW.length)}
              />
            ) : undefined
          }
          optionPill={(option) => {
            if (option.value.startsWith(LITERAL_ROW)) {
              return { name: option.label, kind: 'text' };
            }
            return parseFunctionRow(option.value) === undefined
              ? source.naming.pillFor(option.value)
              : { name: option.label, kind: 'function' };
          }}
          {...(currentRow(value) !== undefined && { value: currentRow(value) })}
          emptyMessage={intl.formatMessage(messages.noValues)}
          searchPlaceholder={intl.formatMessage(messages.searchPlaceholder)}
          searchLabel={SEARCH_LABEL}
          fillsHeight
          onSelect={(row) => {
            const choice = choiceOfRow(row);
            if (choice !== undefined) onChoose(choice);
          }}
          onOpenChange={(next) => {
            if (!next) onDismiss();
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
