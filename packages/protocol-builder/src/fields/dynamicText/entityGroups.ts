import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type ColorReference,
  DYNAMIC_VALUE_ROLES,
  type DynamicValueRole,
  type FunctionKind,
} from '@codaco/protocol-validation';

import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import { protocolColor } from '../../protocolColor.ts';
import {
  attributeGroupMessages,
  entityGroupMessages,
} from '../attributeGroups.ts';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import type { VariablePickerGroup } from '../VariablePickerList.tsx';
import { variablePillKindOf } from '../VariablePill.tsx';
import type { DynamicAttributeOwner } from './codebookDefinitionSlot.ts';
import type {
  EditorEntity,
  FunctionSettingsSource,
} from './editorEnvironment.ts';
import {
  CONTEXT_FREE_FUNCTIONS,
  ENTITY_FUNCTIONS,
  FUNCTION_CATALOG,
  type CatalogFunction,
  functionMenuLabel,
  isCatalogFunction,
  TODAY,
} from './functionCatalog.ts';
import { textValueChoices } from './FunctionPopover.tsx';

const messages = defineMessages({
  createDynamicAttribute: {
    id: 'protocolBuilder.entityGroups.createDynamicAttribute',
    defaultMessage: 'Create dynamic attribute',
    description:
      'Row at the end of the dynamic attributes of one node, edge or the participant, in the list of what can be inserted into text. Choosing it creates a new dynamic attribute and inserts it. A dynamic attribute is wording that the codebook defines for a node type, an edge type or the participant.',
  },
  addsToNodeType: {
    id: 'protocolBuilder.entityGroups.addsToNodeType',
    defaultMessage: 'Adds it to the {type} node type.',
    description:
      'Second line of the row that creates a dynamic attribute, naming where it is created. type is the name of the node type, such as “Person”.',
  },
  addsToEdgeType: {
    id: 'protocolBuilder.entityGroups.addsToEdgeType',
    defaultMessage: 'Adds it to the {type} edge type.',
    description:
      'Second line of the row that creates a dynamic attribute, naming where it is created. type is the name of the edge type, such as “Friends”.',
  },
  addsToParticipant: {
    id: 'protocolBuilder.entityGroups.addsToParticipant',
    defaultMessage: 'Adds it to the participant.',
    description:
      'Second line of the row that creates a dynamic attribute, when it is created for the participant (the person being interviewed).',
  },
  needsAnswerLabels: {
    id: 'protocolBuilder.dynamicText.needsAnswerLabels',
    defaultMessage: 'Add labels for its yes and no answers first',
    description:
      'Second line of an entry in the insert-a-value menu that cannot be chosen yet. The entry is a yes-or-no attribute without its own words for its two answers, so the text has nothing in the protocol’s languages to show for it. The researcher can add those words where the attribute is set up.',
  },
  switchHasNoLabels: {
    id: 'protocolBuilder.attributeMenu.switchHasNoLabels',
    defaultMessage:
      'A Toggle has no labels for its answers. Use logic that shows different wording for each answer instead.',
    description:
      'Shown under an entry in the attribute list of a text editor that cannot be chosen. The entry is a yes-or-no attribute answered with a Toggle (Architect’s name for a single on/off switch, kept as the one word “Toggle” as elsewhere in Architect), which has no labels for its two answers, so the text cannot show the answer itself. Logic in the text can show different wording for each answer.',
  },
});

/** The heading of each entity in context. */
const ENTITY_HEADINGS = {
  node: entityGroupMessages.node,
  focal: entityGroupMessages.focal,
  dyadSource: entityGroupMessages.firstNode,
  dyadTarget: entityGroupMessages.secondNode,
  edge: entityGroupMessages.edge,
  edgeFrom: entityGroupMessages.firstNode,
  edgeTo: entityGroupMessages.secondNode,
  ego: entityGroupMessages.ego,
} as const satisfies Record<DynamicValueRole, unknown>;

/** Marks a row that chooses a function, before its settings are chosen. */
const FUNCTION_ROW = '\u0000function';

/**
 * The value of the row that chooses the function `kind`, read on the entity
 * `role` (or on none). No value name can be it: it starts with a NUL.
 */
export const functionRowValue = (
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
): string => [FUNCTION_ROW, kind, role ?? ''].join(':');

/** The function and the entity that a function row chooses, if it is one. */
export const parseFunctionRow = (
  value: string,
):
  | Readonly<{ kind: FunctionKind; role: DynamicValueRole | undefined }>
  | undefined => {
  const [marker, kind, role] = value.split(':');
  if (marker !== FUNCTION_ROW || !isCatalogFunction(kind) || kind === TODAY) {
    return undefined;
  }
  const entity = DYNAMIC_VALUE_ROLES.find((each) => each === role);
  return { kind, role: entity };
};

/** Why a value cannot be shown here, as the menu says it, if it cannot. */
const unavailableReasonOf = (
  intl: IntlShape,
  choice: DynamicValueChoice,
): string | undefined => {
  switch (choice.unshowable) {
    case 'needsLabels':
      return intl.formatMessage(messages.needsAnswerLabels);
    case 'switch':
      return intl.formatMessage(messages.switchHasNoLabels);
    case undefined:
    default:
      return undefined;
  }
};

const optionOf = (
  intl: IntlShape,
  source: FunctionSettingsSource,
  choice: DynamicValueChoice,
): VariablePickerOption => {
  const type = variablePillKindOf(choice.variableType);
  const reason = unavailableReasonOf(intl, choice);
  return {
    value: choice.name,
    label: presentationalTextValue(source.naming.valueLabel(choice)),
    ...(type !== undefined && { type }),
    ...(reason !== undefined && { unavailableReason: reason }),
  };
};

const functionOption = (
  intl: IntlShape,
  kind: CatalogFunction,
  role: DynamicValueRole | undefined,
): VariablePickerOption => ({
  value: kind === TODAY ? 'now' : functionRowValue(kind, role),
  label: functionMenuLabel(intl, kind),
});

/** The functions read on an entity that the menu offers for it. */
const entityFunctions = (
  source: FunctionSettingsSource,
  entity: EditorEntity,
): FunctionKind[] =>
  ENTITY_FUNCTIONS.filter((kind) => {
    const { reads } = FUNCTION_CATALOG[kind];
    if (reads === 'node') return entity.entity === 'node';
    // First letters and Initials, where there is something on the entity
    // that they can read. On the ends of an edge that is only their Label
    // (and a function read on them whose result is text): the ends can be of
    // any type, so their attributes and other dynamic attributes are not
    // offered.
    return textValueChoices(source, entity.role).length > 0;
  });

/** Whether `option` chooses a function whose settings come first. */
export const opensFunctionSettings = (
  option: VariablePickerOption,
): boolean => {
  const row = parseFunctionRow(option.value);
  return row !== undefined && FUNCTION_CATALOG[row.kind].parameters.length > 0;
};

export type EntityGroupsOptions = Readonly<{
  /**
   * Whether the groups list the values that text shows (attributes, dynamic
   * attributes, interview attributes) as well as the functions. Off for the
   * rule editor, which chooses a function to compare.
   */
  values: boolean;
  /**
   * Whether the groups offer functions with which to insert a new use: only
   * where the owner of the text can be written.
   */
  functions: boolean;
  /**
   * Creates a dynamic attribute on the entity type of `owner`, where the
   * codebook's editors offer it (`CodebookDefinitionSlot`).
   */
  createDynamicAttribute?: (owner: DynamicAttributeOwner) => void;
}>;

/** The order of the values in the Interview group. */
const INTERVIEW_ORDER: readonly string[] = [
  'interviewId',
  'protocolName',
  'interviewLanguage',
];

/**
 * The groups of the Insert attribute menu (design §6): for each entity in
 * context, its attributes, then its dynamic attributes (the Label first,
 * then the others by name, then the row that creates one), then the
 * functions read on it; then the interview attributes, then the functions
 * that are about no entity (Number of nodes, Today's date). Without
 * `values`, the same groups with the functions alone, for the rule editor.
 * A value that cannot be shown stays in its place, with the reason.
 */
export const entityGroups = (
  intl: IntlShape,
  source: FunctionSettingsSource,
  {
    values,
    functions: offersFunctions,
    createDynamicAttribute,
  }: EntityGroupsOptions,
): VariablePickerGroup[] => {
  const choicesOf = (
    role: DynamicValueRole | undefined,
    kinds: readonly DynamicValueChoice['kind'][],
  ) =>
    source.choices.filter(
      (choice) => choice.role === role && kinds.includes(choice.kind),
    );
  const nodeTypeOf = (type: string | undefined) =>
    type === undefined ? undefined : source.codebook?.node?.[type];
  const groups = source.entities.flatMap((entity): VariablePickerGroup[] => {
    const nodeType =
      entity.entity === 'node' ? nodeTypeOf(entity.type) : undefined;
    const color =
      typeof nodeType?.color === 'string'
        ? protocolColor(nodeType.color as ColorReference)
        : undefined;
    const heading = {
      id: entity.role,
      label: intl.formatMessage(ENTITY_HEADINGS[entity.role]),
      ...(color !== undefined && { color }),
    };
    const attributes = values
      ? choicesOf(entity.role, ['attribute']).map((choice) =>
          optionOf(intl, source, choice),
        )
      : [];
    const dynamicAttributes = values
      ? [
          ...choicesOf(entity.role, ['label']),
          ...choicesOf(entity.role, ['dynamicAttribute']),
        ].map((choice) => optionOf(intl, source, choice))
      : [];
    const creation = values ? creationOf(intl, source, entity) : undefined;
    const functions = offersFunctions
      ? entityFunctions(source, entity).map((kind) =>
          functionOption(intl, kind, entity.role),
        )
      : [];
    return [
      ...(attributes.length > 0
        ? [
            {
              id: `${entity.role}-attributes`,
              label: intl.formatMessage(entityGroupMessages.attributes),
              entity: heading,
              ordered: true,
              options: attributes,
            },
          ]
        : []),
      ...(dynamicAttributes.length > 0 ||
      (creation !== undefined && createDynamicAttribute !== undefined)
        ? [
            {
              id: `${entity.role}-dynamic`,
              label: intl.formatMessage(attributeGroupMessages.dynamic),
              entity: heading,
              ordered: true,
              options: dynamicAttributes,
              ...(creation !== undefined &&
                createDynamicAttribute !== undefined && {
                  action: {
                    label: intl.formatMessage(messages.createDynamicAttribute),
                    description: creation.description,
                    onAction: () => createDynamicAttribute(creation.owner),
                  },
                }),
            },
          ]
        : []),
      ...(functions.length > 0
        ? [
            {
              id: `${entity.role}-functions`,
              label: intl.formatMessage(entityGroupMessages.functions),
              entity: heading,
              ordered: true,
              options: functions,
            },
          ]
        : []),
    ];
  });
  const interview = values
    ? choicesOf(undefined, ['intrinsic'])
        .filter((choice) => choice.variableId !== 'now')
        .toSorted(
          (a, b) =>
            INTERVIEW_ORDER.indexOf(a.variableId) -
            INTERVIEW_ORDER.indexOf(b.variableId),
        )
        .map((choice) => optionOf(intl, source, choice))
    : [];
  const hasToday = source.choices.some((choice) => choice.name === 'now');
  const hasNodeTypes = Object.keys(source.codebook?.node ?? {}).length > 0;
  // Today's date is a value that the interview knows, so no use of it is
  // stored: it is offered wherever the text can show it.
  const contextFree = CONTEXT_FREE_FUNCTIONS.filter((kind) =>
    kind === TODAY ? values && hasToday : offersFunctions && hasNodeTypes,
  ).map((kind) => functionOption(intl, kind, undefined));
  return [
    ...groups,
    ...(interview.length > 0
      ? [
          {
            id: 'interview',
            label: intl.formatMessage(entityGroupMessages.interview),
            ordered: true,
            options: interview,
          },
        ]
      : []),
    ...(contextFree.length > 0
      ? [
          {
            id: 'functions',
            label: intl.formatMessage(entityGroupMessages.functions),
            ordered: true,
            options: contextFree,
          },
        ]
      : []),
  ];
};

/**
 * Where a dynamic attribute created from an entity's group is created, and
 * what its row says about it: the entity's type in the codebook. Not for
 * the ends of an edge, whose type is not known.
 */
const creationOf = (
  intl: IntlShape,
  source: FunctionSettingsSource,
  entity: EditorEntity,
):
  | Readonly<{ owner: DynamicAttributeOwner; description: string }>
  | undefined => {
  if (entity.entity === 'ego') {
    return {
      owner: { role: entity.role, entity: 'ego' },
      description: intl.formatMessage(messages.addsToParticipant),
    };
  }
  if (entity.type === undefined) return undefined;
  const definition =
    entity.entity === 'node'
      ? source.codebook?.node?.[entity.type]
      : source.codebook?.edge?.[entity.type];
  const typeName =
    typeof definition?.name === 'string' ? definition.name : entity.type;
  return {
    owner: { role: entity.role, entity: entity.entity, type: entity.type },
    description: intl.formatMessage(
      entity.entity === 'node'
        ? messages.addsToNodeType
        : messages.addsToEdgeType,
      { type: typeName },
    ),
  };
};
