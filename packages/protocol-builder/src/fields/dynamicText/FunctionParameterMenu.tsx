import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@codaco/fresco-ui/DropdownMenu';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import {
  type DynamicValueRole,
  type FunctionKind,
  type FunctionParameterDefinition,
} from '@codaco/protocol-validation';

import type { RuleEntityTarget } from '../../rules/ruleCodebook.ts';
import EdgeTypeName from '../EdgeTypeName.tsx';
import NodeTypeName from '../NodeTypeName.tsx';
import { DROPDOWN_COLLISIONS } from '../popupCollisions.ts';
import VariablePickerList, {
  type VariablePickerGroup,
} from '../VariablePickerList.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import { entityGroups, parseFunctionRow, rowPill } from './entityGroups.ts';
import {
  type FunctionParameterDraft,
  isAlwaysTyped,
  type LiteralKind,
  literalOf,
  typedEntityOf,
  typedLiterals,
} from './functionDraft.ts';
import type { SlotChoice } from './functionPill.ts';

const messages = defineMessages({
  nodeTypes: {
    id: 'protocolBuilder.functions.nodeTypes',
    defaultMessage: 'Node types',
    description:
      'Heading of the list of node types in the menu of the parameter of the function Number of nodes, which counts the nodes of one type.',
  },
  edgeTypes: {
    id: 'protocolBuilder.functions.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      'Heading of the list of edge types in the menu of the parameter of the function Number of edges, which counts the edges of one type, or of any type. An edge is a relationship between two nodes.',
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

/** The choice, for the edge type of Number of edges, of no type in particular. */
const anyEdgeTypeMessage = defineMessages({
  anyEdgeType: {
    id: 'protocolBuilder.functions.anyEdgeType',
    defaultMessage: 'any type',
    description:
      'First choice in the list of edge types for the function Number of edges: edges of every type are counted together. The same words are shown in the name of the function, as in “Number of edges (any type)”, so they start with a small letter.',
  },
}).anyEdgeType;

/** The heading, in every list of values, of the kinds of value to type. */
export const typedGroupMessages = defineMessages({
  heading: {
    id: 'protocolBuilder.functions.parameterKind',
    defaultMessage: 'Value that you enter',
    description:
      'Heading in the list of values for a dynamic attribute or for a parameter of a function, above the entries that let the researcher type the value (as text, as a regular expression, as a number or as a date) instead of choosing an attribute or a function.',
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
      'Entry in the list of values for a parameter of a function, such as how many letters the function First letters keeps, or a number that the function Add adds: the parameter is a number that the researcher types.',
  },
  date: {
    id: 'protocolBuilder.functions.literalDate',
    defaultMessage: 'Date',
    description:
      'Entry in the list of values for the parameter of the function Years since: the parameter is a date that the researcher types.',
  },
}) satisfies Record<LiteralKind, unknown>;

const LITERAL_KINDS: readonly LiteralKind[] = [
  'text',
  'pattern',
  'number',
  'date',
];

/** The accessible name of the menu: English. */
const MENU_LABEL = 'Choose a value';
/** The accessible name of its search box: English. */
const SEARCH_LABEL = 'Find a value';

// The rows that are not values: a literal kind, or a node type or edge type.
export const LITERAL_ROW = 'literal:';
const TYPE_ROWS = {
  node: 'nodeType:',
  edge: 'edgeType:',
} as const satisfies Record<RuleEntityTarget, string>;

/** The row of the type `type` of `entity`, or, without one, of any type. */
export const typeRow = (
  entity: RuleEntityTarget,
  type: string | undefined,
): string => `${TYPE_ROWS[entity]}${type ?? ''}`;

/** The entity, and the type or none, of the row of a type (`typeRow`). */
const parseTypeRow = (
  row: string,
):
  | Readonly<{ entity: RuleEntityTarget; type: string | undefined }>
  | undefined => {
  for (const entity of ['node', 'edge'] as const) {
    if (!row.startsWith(TYPE_ROWS[entity])) continue;
    const type = row.slice(TYPE_ROWS[entity].length);
    return { entity, type: type === '' ? undefined : type };
  }
  return undefined;
};

/**
 * The rows of the edge types that Number of edges can count: any type first,
 * then the types by name, as other lists sort theirs.
 */
export const edgeTypeRows = (
  intl: IntlShape,
  source: FunctionParameterSource,
): readonly Readonly<{
  value: string;
  label: string;
  /** Undefined for any type. */
  type: string | undefined;
}>[] => [
  {
    value: typeRow('edge', undefined),
    label: intl.formatMessage(anyEdgeTypeMessage),
    type: undefined,
  },
  ...Object.keys(source.codebook?.edge ?? {})
    .map((type) => ({
      value: typeRow('edge', type),
      label: source.naming.edgeTypeName(type),
      type,
    }))
    .toSorted((first, second) =>
      first.label.localeCompare(second.label, intl.locale),
    ),
];

/** What narrows the values that a parameter can take. */
export type ParameterLimits = Readonly<{
  /** The entity that the function is about, for a subject parameter. */
  role?: DynamicValueRole | undefined;
  /**
   * A value that cannot be chosen: one that reads what is being edited
   * (`readsPill`).
   */
  refuses?: ((name: string) => boolean) | undefined;
}>;

/**
 * The values and functions that `parameter` can read, in the Attribute menu's
 * groups (`entityGroups` with `accepts`).
 */
export const parameterValueGroups = (
  intl: IntlShape,
  source: FunctionParameterSource,
  parameter: FunctionParameterDefinition,
  { role, refuses }: ParameterLimits,
): VariablePickerGroup[] =>
  parameter.values === undefined
    ? []
    : entityGroups(intl, source, {
        values: true,
        functions: true,
        accepts: {
          type: parameter.values,
          ...(parameter.effect === 'subject' && role !== undefined && { role }),
          ...(refuses !== undefined && { refuses }),
        },
      });

/**
 * The groups of a parameter's menu: how it is typed (where it can be typed
 * in more than one way, or it has a value now), then the values and functions of
 * its type (`parameterValueGroups`). For a parameter that is a type of the
 * codebook, its types instead: the node types for Number of nodes, and for
 * Number of edges any type, then the edge types.
 */
export const parameterMenuGroups = (
  intl: IntlShape,
  source: FunctionParameterSource,
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
  limits: ParameterLimits,
): VariablePickerGroup[] => {
  const entity = typedEntityOf(parameter);
  if (entity === 'node') {
    return [
      {
        id: 'node-types',
        label: intl.formatMessage(messages.nodeTypes),
        options: Object.keys(source.codebook?.node ?? {}).map((type) => ({
          value: typeRow(entity, type),
          label: source.naming.nodeTypeName(type),
        })),
      },
    ];
  }
  if (entity === 'edge') {
    return [
      {
        id: 'edge-types',
        label: intl.formatMessage(messages.edgeTypes),
        ordered: true,
        options: edgeTypeRows(intl, source).map(({ value: row, label }) => ({
          value: row,
          label,
        })),
      },
    ];
  }
  const literals = typedLiterals(parameter);
  const kinds =
    literals.length > 1 ||
    (literals.length > 0 && literalOf(value) === undefined)
      ? [
          {
            id: 'literal',
            label: intl.formatMessage(typedGroupMessages.heading),
            ordered: true,
            options: literals.map((literal) => ({
              value: `${LITERAL_ROW}${literal}`,
              label: intl.formatMessage(literalMessages[literal]),
            })),
          },
        ]
      : [];
  return [...kinds, ...parameterValueGroups(intl, source, parameter, limits)];
};

/** What a row of a parameter's menu chooses (`parameterMenuGroups`). */
export const choiceOfRow = (row: string): SlotChoice | undefined => {
  if (row.startsWith(LITERAL_ROW)) {
    const literal = LITERAL_KINDS.find(
      (kind) => kind === row.slice(LITERAL_ROW.length),
    );
    return literal === undefined ? undefined : { kind: 'literal', literal };
  }
  const typeInRow = parseTypeRow(row);
  if (typeInRow !== undefined) {
    return { kind: 'entityType', type: typeInRow.type };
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
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
): string | undefined => {
  const entity = typedEntityOf(parameter);
  if (entity !== undefined) {
    const type = typeof value === 'string' && value !== '' ? value : undefined;
    // Without a type, the choice of an optional parameter is any type.
    return type === undefined && parameter.optional !== true
      ? undefined
      : typeRow(entity, type);
  }
  if (value === undefined || typeof value === 'string') return undefined;
  if ('value' in value) return value.value === '' ? undefined : value.value;
  const literal = literalOf(value);
  return literal === undefined ? undefined : `${LITERAL_ROW}${literal}`;
};

/**
 * The menu of a function's parameter: from a slot in the pill, or from the
 * parameter's field in the popover. It lists only values of the type that
 * the parameter takes (`parameterMenuGroups`); a function chosen from it is
 * a new use nested in the parameter. For a parameter that is always typed
 * (Find attribute's search), it is a short menu of the ways to type it.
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
  source: FunctionParameterSource;
  /** What was typed in the slot to open the menu, which it searches for. */
  initialQuery?: string;
  onChoose: (choice: SlotChoice) => void;
  onDismiss: () => void;
}> &
  ParameterLimits) {
  const intl = useAppIntl();
  const current = currentRow(parameter, value);
  if (isAlwaysTyped(parameter)) {
    return (
      <DropdownMenu
        open
        onOpenChange={(next) => {
          if (!next) onDismiss();
        }}
      >
        <DropdownMenuContent
          anchor={anchor}
          align="start"
          aria-label={MENU_LABEL}
          // The slot takes the keyboard back itself.
          finalFocus={false}
          data-function-parameter-menu={`${kind}.${parameter.key}`}
        >
          <DropdownMenuRadioGroup value={current}>
            {typedLiterals(parameter).map((literal) => (
              <DropdownMenuRadioItem
                key={literal}
                value={`${LITERAL_ROW}${literal}`}
                onClick={() => onChoose({ kind: 'literal', literal })}
              >
                {intl.formatMessage(literalMessages[literal])}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const groups = parameterMenuGroups(intl, source, parameter, value, {
    role,
    refuses,
  });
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
          renderOption={(option) => {
            const row = parseTypeRow(option.value);
            if (row === undefined) return undefined;
            if (row.type === undefined) return option.label;
            const TypeName =
              row.entity === 'node' ? NodeTypeName : EdgeTypeName;
            return <TypeName codebook={source.codebook} typeId={row.type} />;
          }}
          optionPill={(option) =>
            option.value.startsWith(LITERAL_ROW)
              ? { name: option.label, kind: 'text' }
              : rowPill(source.naming, option)
          }
          {...(current !== undefined && { value: current })}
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
