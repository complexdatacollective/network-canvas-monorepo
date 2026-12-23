import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  DYNAMIC_VALUE_ROLES,
  type DynamicValueRole,
  type DynamicValueWithholding,
  dynamicValueNameFor,
  type FunctionKind,
  type FunctionValueType,
  isLabelledDynamicValueRole,
} from '@codaco/protocol-validation';

import { nodeLabelNameMessages } from '../../codebook/components/DynamicAttributeList.tsx';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import {
  attributeGroupMessages,
  entityGroupMessages,
  entityHeading,
  interviewHeading,
  nodeTypeColor,
} from '../attributeGroups.ts';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import type { VariablePickerGroup } from '../VariablePickerList.tsx';
import { variablePillKindOf } from '../VariablePill.tsx';
import type { DynamicAttributeOwner } from './codebookDefinitionSlot.ts';
import type {
  EditorEntity,
  FunctionParameterSource,
  WithheldEntity,
} from './editorEnvironment.ts';
import {
  CONTEXT_FREE_FUNCTIONS,
  ENTITY_FUNCTIONS,
  type CatalogFunction,
  functionDescription,
  functionMenuLabel,
  functionReading,
  functionResult,
  isCatalogFunction,
  TODAY,
} from './functionCatalog.ts';
import { entityRank } from './useEditorEnvironment.ts';
import { valueNamingMessages } from './valueNaming.ts';

const messages = defineMessages({
  createDynamicAttribute: {
    id: 'protocolBuilder.entityGroups.createDynamicAttribute',
    defaultMessage: 'Create dynamic attribute',
    description:
      'Row at the end of the dynamic attributes of one node, edge or the participant, in the list of what can be inserted into text. Choosing it creates a new dynamic attribute and inserts it. A dynamic attribute is wording that the codebook defines for a node type, an edge type or the participant.',
  },
  addsToNodeType: {
    id: 'protocolBuilder.entityGroups.addsToNodeType',
    defaultMessage:
      'The new dynamic attribute is added to the {type} node type.',
    description:
      'Second line of the row that creates a dynamic attribute, naming where it is created. type is the name of the node type, such as “Person”.',
  },
  addsToEdgeType: {
    id: 'protocolBuilder.entityGroups.addsToEdgeType',
    defaultMessage:
      'The new dynamic attribute is added to the {type} edge type.',
    description:
      'Second line of the row that creates a dynamic attribute, naming where it is created. type is the name of the edge type, such as “Friends”.',
  },
  addsToParticipant: {
    id: 'protocolBuilder.entityGroups.addsToParticipant',
    defaultMessage: 'The new dynamic attribute is added to the participant.',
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
      'Shown under an entry in the Attribute list of a text editor that cannot be chosen. The entry is a Boolean attribute answered with a Toggle (Architect’s name for a single on/off switch, kept as the one word “Toggle” as elsewhere in Architect), which has no labels for its two answers, so the text cannot show the answer itself. Logic in the text can show different wording for each answer.',
  },
  labelDescriptionPlaced: {
    id: 'protocolBuilder.entityGroups.labelDescriptionPlaced',
    defaultMessage: 'Text shown on the node being placed',
    description:
      'Second line of the label entry in the list of what can be inserted into the prompt of a stage that places one node at a time (a bin stage set to Tap to place, or a map stage). The label is the text shown during the interview on the node that the participant is placing.',
  },
  choosesVersion: {
    id: 'protocolBuilder.entityGroups.choosesVersion',
    defaultMessage: 'Use Logic to show different wording for each case',
    description:
      'Shown under an entry in the list of what can be inserted into built-in wording that cannot be chosen. The entry is a Boolean contextual attribute, or a contextual attribute that has several cases, such as whether a person is the participant. It cannot be shown as words; Logic in the wording can show a different version for each case.',
  },
  encryptedControl: {
    id: 'protocolBuilder.functions.encryptedControl',
    defaultMessage: 'An encrypted attribute cannot be used for this parameter.',
    description:
      'Shown under an entry that cannot be chosen in the list of values for a parameter of a function, such as the text that the function Find attribute looks for. The entry is an encrypted attribute, or a label or dynamic attribute that may show one. Its answer cannot be read before the participant enters their passphrase, so it cannot be used for a parameter that determines which answer the function reads.',
  },
  placesByDragging: {
    id: 'protocolBuilder.entityGroups.placesByDragging',
    defaultMessage: 'Available when Placing nodes is set to Tap to place',
    description:
      'Shown under the label of the node, which cannot be chosen, in the list of what can be inserted into the prompt of a bin stage. “Placing nodes” and “Tap to place” are the names of a setting of the stage and of one of its choices, and must match them. With “Drag and drop” the participant places many nodes at once, so the prompt is not about one node.',
  },
});

/** Why an entity that the stage offers in another setting is not offered. */
const withheldReason = (
  intl: IntlShape,
  withheld: DynamicValueWithholding,
): string => {
  switch (withheld) {
    case 'placesByDragging':
      return intl.formatMessage(messages.placesByDragging);
    default: {
      const unhandled: never = withheld;
      throw new Error('Unhandled withholding', { cause: unhandled });
    }
  }
};

/** Marks a row that chooses a function, before its parameters are chosen. */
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
    case 'chooses':
      return intl.formatMessage(messages.choosesVersion);
    case undefined:
    default:
      return undefined;
  }
};

/**
 * What `choice` is, on the line under its pill: what a function does, a
 * node's Label (named as the one being placed, where the stage places one
 * node at a time), or the researcher's description of a dynamic attribute.
 * None for any other value.
 */
const choiceDescription = (
  intl: IntlShape,
  source: FunctionParameterSource,
  choice: DynamicValueChoice,
): string | undefined => {
  if (choice.kind === 'label') {
    const placed = source.entities.some(
      (entity) => entity.role === choice.role && entity.placed === true,
    );
    return intl.formatMessage(
      placed
        ? messages.labelDescriptionPlaced
        : nodeLabelNameMessages.labelDescription,
    );
  }
  if (choice.kind === 'function' && choice.function !== undefined) {
    return functionDescription(intl, choice.function.function);
  }
  if (choice.kind === 'intrinsic' && choice.variableId === 'now') {
    return functionDescription(intl, TODAY);
  }
  return choice.description;
};

/** `choiceDescription`, for the value that `name` names in text. */
export const valueDescription = (
  intl: IntlShape,
  source: FunctionParameterSource,
  name: string,
): string | undefined => {
  const choice = source.choices.find((each) => each.name === name);
  return choice === undefined
    ? undefined
    : choiceDescription(intl, source, choice);
};

const optionOf = (
  intl: IntlShape,
  source: FunctionParameterSource,
  choice: DynamicValueChoice,
  refused?: string,
): VariablePickerOption => {
  const type = variablePillKindOf(choice.variableType);
  const reason = refused ?? unavailableReasonOf(intl, choice);
  const description = choiceDescription(intl, source, choice);
  return {
    value: choice.name,
    label: presentationalTextValue(source.naming.valueLabel(choice)),
    ...(type !== undefined && { type }),
    ...(description !== undefined && { description }),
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
  description: functionDescription(intl, kind),
});

/**
 * Whether `choice` is a value whose answer a function's subject parameter
 * can read: an attribute that text can show, a Label or a dynamic attribute
 * (unless the source reads none), or a function.
 */
const readableBySubject = (
  source: FunctionParameterSource,
  choice: DynamicValueChoice,
): boolean =>
  (choice.kind === 'attribute' && choice.unshowable === undefined) ||
  (source.readsDynamicAttributes &&
    (choice.kind === 'label' || choice.kind === 'dynamicAttribute')) ||
  choice.kind === 'function';

/** The functions read on an entity that the menu offers for it. */
const entityFunctions = (
  source: FunctionParameterSource,
  entity: EditorEntity,
): FunctionKind[] =>
  ENTITY_FUNCTIONS.filter((kind) => {
    const reads = functionReading(kind);
    if (reads === 'node') return entity.entity === 'node';
    // First letters and Initials, where there is something on the entity
    // that they can read. On the ends of an edge that is only their Label:
    // the ends can be of any type, so their attributes and other dynamic
    // attributes are not offered.
    return source.choices.some(
      (choice) =>
        choice.role === entity.role &&
        choice.variableType === 'text' &&
        readableBySubject(source, choice),
    );
  });

/**
 * For the value menu of a function's parameter
 * (`FunctionParameterMenu`): the type of value that it accepts, and what
 * else narrows what it lists.
 */
export type ParameterAccepts = Readonly<{
  /** Only values of this type are listed (shared model 3). */
  type: FunctionValueType;
  /**
   * For a subject parameter: only the values of this entity, the one that
   * the function is listed under.
   */
  role?: DynamicValueRole;
  /**
   * For a control parameter: an encrypted attribute, and a Label or dynamic
   * attribute that may show one, are listed but cannot be chosen.
   */
  refusesEncrypted: boolean;
  /**
   * A value that is not listed: one that reads the pill being edited, which
   * would make the function read itself.
   */
  refuses?: (name: string) => boolean;
}>;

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
  /**
   * The entities that the stage offers in another setting, listed in their
   * place with their Label disabled and the reason (design §21.3).
   */
  withheld?: readonly WithheldEntity[];
  /**
   * For a function's parameter: list only the values and functions of the
   * type that it accepts (`ParameterAccepts`).
   */
  accepts?: ParameterAccepts;
}>;

/** The order of the interview's attributes. */
const INTERVIEW_ORDER: readonly string[] = [
  'interviewId',
  'protocolName',
  'interviewLanguage',
];

/**
 * The groups of the Insert attribute menu (design §6, §21): for built-in
 * wording, first its contextual attributes, in the order in which its
 * binding names them; then for each entity
 * in context, its attributes, then its dynamic attributes (a node's Label
 * first, with what it is, then the others by name, then the row that creates
 * one), then the functions read on it; then the same for the interview: its
 * attributes, then the functions that are about no entity (Number of nodes,
 * Today's date). The interview has no dynamic attributes, because the
 * codebook defines them only for its entities. An entity that the stage offers in another setting is
 * listed in its place with its Label disabled and the reason. Without
 * `values`, the same groups with the functions alone, for the rule editor.
 * A value that cannot be shown is listed in its place and carries the reason.
 */
export const entityGroups = (
  intl: IntlShape,
  source: FunctionParameterSource,
  {
    values,
    functions: offersFunctions,
    createDynamicAttribute,
    withheld = [],
    accepts,
  }: EntityGroupsOptions,
): VariablePickerGroup[] => {
  const choicesOf = (
    role: DynamicValueRole | undefined,
    kinds: readonly DynamicValueChoice['kind'][],
  ) =>
    source.choices.filter(
      (choice) =>
        choice.role === role &&
        kinds.includes(choice.kind) &&
        (accepts === undefined ||
          (choice.variableType === accepts.type &&
            accepts.refuses?.(choice.name) !== true &&
            (source.readsDynamicAttributes ||
              (choice.kind !== 'label' &&
                choice.kind !== 'dynamicAttribute')))),
    );
  // For a control parameter, why a value cannot decide what a function
  // reads: it is, or may show, an encrypted attribute.
  const refusedOf = (choice: DynamicValueChoice): string | undefined =>
    accepts?.refusesEncrypted === true && showsEncrypted(source, choice)
      ? intl.formatMessage(messages.encryptedControl)
      : undefined;
  const optionFor = (choice: DynamicValueChoice) =>
    optionOf(intl, source, choice, refusedOf(choice));
  const offersFunction = (kind: CatalogFunction) =>
    accepts === undefined || functionResult(kind) === accepts.type;
  const withheldGroups = (entity: WithheldEntity): VariablePickerGroup[] => {
    if (!values || !isLabelledDynamicValueRole(entity.role)) return [];
    const heading = entityHeading(
      intl,
      entity.role,
      nodeTypeColor(source.codebook, entity.type),
    );
    return [
      {
        id: `${entity.role}-dynamic`,
        label: intl.formatMessage(attributeGroupMessages.dynamic),
        entity: heading,
        ordered: true,
        options: [
          {
            value: dynamicValueNameFor({ kind: 'label', role: entity.role }),
            label: intl.formatMessage(valueNamingMessages.label),
            unavailableReason: withheldReason(intl, entity.withheld),
          },
        ],
      },
    ];
  };
  const ordered = [
    ...source.entities.map((entity) => ({ entity, withheld: undefined })),
    ...withheld.map((entity) => ({ entity, withheld: entity })),
  ].toSorted(
    (first, second) =>
      entityRank(first.entity.role) - entityRank(second.entity.role),
  );
  const groups = ordered.flatMap(({ entity, withheld: withheldEntity }) => {
    if (withheldEntity !== undefined) {
      return accepts === undefined ? withheldGroups(withheldEntity) : [];
    }
    // A subject parameter reads only the entity that its function is about.
    if (accepts?.role !== undefined && entity.role !== accepts.role) return [];
    const heading = entityHeading(
      intl,
      entity.role,
      entity.entity === 'node'
        ? nodeTypeColor(source.codebook, entity.type)
        : undefined,
    );
    const label = values
      ? choicesOf(entity.role, ['label']).map(optionFor)
      : [];
    const attributes = values
      ? choicesOf(entity.role, ['attribute']).map(optionFor)
      : [];
    // The label is a dynamic attribute of every node, listed before the others.
    const dynamicAttributes = values
      ? [
          ...label,
          ...choicesOf(entity.role, ['dynamicAttribute']).map(optionFor),
        ]
      : [];
    const creation =
      values && accepts === undefined
        ? creationOf(intl, source, entity)
        : undefined;
    const functions = offersFunctions
      ? entityFunctions(source, entity)
          .filter(offersFunction)
          .map((kind) => functionOption(intl, kind, entity.role))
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
  const ownEntityOnly = accepts?.role !== undefined;
  // In a function's parameter, only the contextual values of the type that
  // it accepts (`choicesOf`): never a Boolean or categorical one.
  const contextual =
    values && !ownEntityOnly
      ? choicesOf(undefined, ['contextual']).map(optionFor)
      : [];
  const interview =
    values && !ownEntityOnly
      ? choicesOf(undefined, ['intrinsic'])
          .filter((choice) => choice.variableId !== 'now')
          .toSorted(
            (a, b) =>
              INTERVIEW_ORDER.indexOf(a.variableId) -
              INTERVIEW_ORDER.indexOf(b.variableId),
          )
          .map(optionFor)
      : [];
  const hasToday = source.choices.some((choice) => choice.name === 'now');
  const hasNodeTypes = Object.keys(source.codebook?.node ?? {}).length > 0;
  // Today's date is a value that the interview knows, so no use of it is
  // stored: it is offered wherever the text can show it.
  const contextFree = ownEntityOnly
    ? []
    : CONTEXT_FREE_FUNCTIONS.filter(
        (kind) =>
          offersFunction(kind) &&
          (kind === TODAY
            ? values && hasToday
            : offersFunctions && hasNodeTypes),
      ).map((kind) => functionOption(intl, kind, undefined));
  return [
    ...(contextual.length > 0
      ? [
          {
            id: 'contextual',
            label: intl.formatMessage(entityGroupMessages.contextual),
            ordered: true,
            options: contextual,
          },
        ]
      : []),
    ...groups,
    ...(interview.length > 0
      ? [
          {
            id: 'interview-attributes',
            label: intl.formatMessage(entityGroupMessages.attributes),
            entity: interviewHeading(intl),
            ordered: true,
            options: interview,
          },
        ]
      : []),
    ...(contextFree.length > 0
      ? [
          {
            id: 'interview-functions',
            label: intl.formatMessage(entityGroupMessages.functions),
            entity: interviewHeading(intl),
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
  source: FunctionParameterSource,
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

/**
 * Whether `choice` is, or may show, an encrypted attribute: an encrypted
 * attribute itself, or a Label or dynamic attribute of an entity type that
 * has one, whose text may show it. Validation decides exactly
 * (`function-validation.ts`); the menu refuses what may.
 */
const showsEncrypted = (
  source: FunctionParameterSource,
  choice: DynamicValueChoice,
): boolean => {
  if (choice.kind === 'attribute') {
    return source.naming.variableOf(choice.name)?.encrypted === true;
  }
  if (choice.kind !== 'label' && choice.kind !== 'dynamicAttribute') {
    return false;
  }
  return source.choices.some(
    (other) =>
      other.kind === 'attribute' &&
      other.role === choice.role &&
      source.naming.variableOf(other.name)?.encrypted === true,
  );
};
