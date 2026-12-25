import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type Codebook,
  DYNAMIC_VALUE_ROLES,
  dynamicAttributeReadsEncrypted,
  type DynamicValueRole,
  type DynamicValueWithholding,
  dynamicValueNameFor,
  type FunctionKind,
  type FunctionValueType,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  RULE_SITES,
  type RuleSite,
  valueTypeFits,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import { nodeLabelNameMessages } from '../../codebook/dynamicAttributeEntries.ts';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import type {
  AttributeSubject,
  CodebookSubject,
} from '../../protocol-context.ts';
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
import type {
  EditorEntity,
  FunctionParameterSource,
  WithheldEntity,
} from './editorEnvironment.ts';
import {
  CONTEXT_FREE_FUNCTIONS,
  ENTITY_FUNCTIONS,
  functionDescription,
  functionMenuLabel,
  functionParameters,
  functionReading,
  functionResult,
  isFunctionKind,
} from './functionCatalog.ts';
import { entityRank } from './useEditorEnvironment.ts';
import { type ValueNaming, valueNamingMessages } from './valueNaming.ts';

const messages = defineMessages({
  createDynamicAttribute: {
    id: 'protocolBuilder.entityGroups.createDynamicAttribute',
    defaultMessage: 'Create dynamic attribute',
    description:
      'Row at the end of the dynamic attributes of one node, of one edge, of the participant or of the interview, in the list of what can be inserted into text. Choosing it creates a new dynamic attribute and inserts it. A dynamic attribute is a value that the codebook defines, and that is worked out during the interview from other values.',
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
    defaultMessage: 'The new dynamic attribute is added to the ego.',
    description:
      'Second line of the row that creates a dynamic attribute, when it is created for the ego (the person being interviewed).',
  },
  addsToInterview: {
    id: 'protocolBuilder.entityGroups.addsToInterview',
    defaultMessage: 'The new dynamic attribute is added to the interview.',
    description:
      'Second line of the row that creates a dynamic attribute, when it is created for the interview itself, so that it belongs to no node, edge or participant.',
  },
  needsAnswerLabels: {
    id: 'protocolBuilder.dynamicText.needsAnswerLabels',
    defaultMessage: 'Add labels for its yes and no answers first',
    description:
      'Second line of an entry in the insert-a-value menu that cannot be chosen yet. The entry is a Boolean attribute without its own words for its two answers, so the text has nothing in the protocol’s languages to show for it. The researcher can add those words where the attribute is set up.',
  },
  switchHasNoLabels: {
    id: 'protocolBuilder.attributeMenu.switchHasNoLabels',
    defaultMessage:
      'A Toggle has no labels for its answers. Use conditional text to show different words for each answer instead.',
    description:
      'Shown under an entry in the Attribute list of a text editor that cannot be chosen. The entry is a Boolean attribute answered with a Toggle (Architect’s name for a single on/off switch, kept as the one word “Toggle” as elsewhere in Architect), which has no labels for its two answers, so the text cannot show the answer itself. Conditional text can show different words for each answer.',
  },
  labelDescriptionPlaced: {
    id: 'protocolBuilder.entityGroups.labelDescriptionPlaced',
    defaultMessage: 'Text shown on the node being placed',
    description:
      'Second line of the label entry in the list of what can be inserted into the prompt of a stage that places one node at a time (a bin stage set to Tap to place, or a map stage). The label is the text shown during the interview on the node that the participant is placing.',
  },
  choosesVersion: {
    id: 'protocolBuilder.entityGroups.choosesVersion',
    defaultMessage:
      'Use conditional text to show different words for each case',
    description:
      'Shown under an entry in the list of what can be inserted into text that cannot be chosen. The entry is a Boolean dynamic attribute, or, in built-in wording, a contextual attribute that is Boolean or has several cases, such as whether a person is the participant. It cannot be shown as words; conditional text can show different words for each case.',
  },
  encryptedControl: {
    id: 'protocolBuilder.functions.encryptedControl',
    defaultMessage: 'An encrypted attribute cannot be used for this parameter.',
    description:
      'Shown under an entry that cannot be chosen in the list of values for a parameter of a function, such as the text that the function Find attribute looks for. The entry is an encrypted attribute, or a dynamic attribute that reads one. Its answer cannot be read before the participant enters their passphrase, so it cannot be used for a parameter that determines which answer the function reads.',
  },
  readsEdited: {
    id: 'protocolBuilder.entityGroups.readsEdited',
    defaultMessage:
      'This dynamic attribute cannot be used here, because its own value depends on the value that you are editing.',
    description:
      'Shown under an entry that cannot be chosen in the list of values for a dynamic attribute or for a parameter of a function, or in the list of attributes that a rule of a dynamic attribute can compare. The entry is the dynamic attribute that is being edited, or one that uses it, directly or through another one, so choosing it would make a value depend on itself.',
  },
  placesByDragging: {
    id: 'protocolBuilder.entityGroups.placesByDragging',
    defaultMessage: 'Available when Placing nodes is set to Tap to place',
    description:
      'Shown under the label of the node, which cannot be chosen, in the list of what can be inserted into the prompt of a bin stage. “Placing nodes” and “Tap to place” are the names of a setting of the stage and of one of its choices, and must match them. With “Drag and drop” the participant places many nodes at once, so the prompt is not about one node.',
  },
});

/** Why a value that reads what is being edited cannot be chosen. */
export const readsEditedReason = (intl: IntlShape): string =>
  intl.formatMessage(messages.readsEdited);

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
  if (marker !== FUNCTION_ROW || !isFunctionKind(kind)) {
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
 * node at a time), or the description that the choice has: the researcher's, of
 * a dynamic attribute.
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
  return choice.description;
};

/**
 * The option of `choice` in any list of attributes. A function has no type: it
 * is not an attribute, and its pill (`pillFor`) says what it is.
 */
export const choiceOption = (
  naming: ValueNaming,
  choice: DynamicValueChoice,
): VariablePickerOption => {
  const type =
    choice.kind === 'function'
      ? undefined
      : variablePillKindOf(choice.variableType);
  return {
    value: choice.name,
    label: presentationalTextValue(naming.valueLabel(choice)),
    ...(type !== undefined && { type }),
    ...(choice.kind === 'dynamicAttribute' && { dynamic: true }),
  };
};

const optionOf = (
  intl: IntlShape,
  source: FunctionParameterSource,
  choice: DynamicValueChoice,
  refused?: string,
): VariablePickerOption => {
  const reason = refused ?? unavailableReasonOf(intl, choice);
  const description = choiceDescription(intl, source, choice);
  return {
    ...choiceOption(source.naming, choice),
    ...(description !== undefined && { description }),
    ...(reason !== undefined && { unavailableReason: reason }),
  };
};

const functionOption = (
  intl: IntlShape,
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
): VariablePickerOption => ({
  value: functionRowValue(kind, role),
  label: functionMenuLabel(intl, kind),
  description: functionDescription(intl, kind),
});

/**
 * Whether `choice` is a value whose answer a function's subject parameter
 * can read: an attribute that text can show, a dynamic attribute or a function.
 * Never a Label, which is wording.
 */
const readableBySubject = (choice: DynamicValueChoice): boolean =>
  (choice.kind === 'attribute' && choice.unshowable === undefined) ||
  choice.kind === 'dynamicAttribute' ||
  choice.kind === 'function';

/** The functions read on an entity that the menu offers for it. */
const entityFunctions = (
  source: FunctionParameterSource,
  entity: EditorEntity,
): FunctionKind[] =>
  ENTITY_FUNCTIONS.filter((kind) => {
    const reads = functionReading(kind);
    if (reads === 'node') return entity.entity === 'node';
    // First letters and Initials, where there is some text on the entity that
    // they can read. The ends of an edge can be of any type, so none of their
    // attributes is offered, and nor are these functions.
    return source.choices.some(
      (choice) =>
        choice.role === entity.role &&
        choice.variableType === 'text' &&
        readableBySubject(choice),
    );
  });

/**
 * Whether a rule at `site` could compare the result of the function `kind`,
 * read on the entity `role` or on none: a filter of nodes and edges compares
 * only one that reads the node or the edge (`RULE_SITES`), so never one about the
 * ego, or one that no parameter can make read an entity (Number of nodes,
 * Today's date). What the chosen parameters read is checked with the rule.
 */
const canBeCompared = (
  site: RuleSite | undefined,
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
): boolean =>
  site === undefined ||
  RULE_SITES[site].function !== 'entity' ||
  (role === undefined
    ? functionParameters(kind).some(({ values }) => values !== undefined)
    : role !== 'ego');

/**
 * For the value menu of a function's parameter
 * (`FunctionParameterMenu`): the type of value that it accepts, and what
 * else narrows what it lists.
 */
export type ParameterAccepts = Readonly<{
  /** Only values that fit this type are listed (`valueTypeFits`). */
  type: FunctionValueType;
  /**
   * For a subject parameter: only the values of this entity, the one that
   * the function is listed under.
   */
  role?: DynamicValueRole;
  /**
   * For a control parameter: an encrypted attribute, and a dynamic attribute
   * that reads one, are listed but cannot be chosen.
   */
  refusesEncrypted: boolean;
  /**
   * A value that is listed but cannot be chosen: one that reads what is being
   * edited, which would then read itself.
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
   * For the rule editor: where the rules are (`FunctionRuleSource`). A function
   * whose result no rule there can compare is not listed.
   */
  site?: RuleSite;
  /**
   * Creates a dynamic attribute of `owner`, where the codebook's editors
   * offer it (`CodebookDefinitionSlot`). `nameOf` gives the name that text
   * here uses for the dynamic attribute of that owner with the id `id`.
   */
  createDynamicAttribute?: (
    owner: CodebookSubject,
    nameOf: (id: string) => string,
  ) => void;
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
 * binding names them; then for each entity in context, a node's Label by
 * itself, its attributes, its dynamic attributes by name with the row that
 * creates one, and the functions read on it; then the same for the interview:
 * its dynamic attributes, its attributes, and the functions that are about no
 * entity (Number of nodes, Add, Today's date). An entity that the stage offers
 * in another setting is listed in its place with its Label disabled and the
 * reason. Without `values`, the same groups with the functions alone, for the
 * rule editor. A value that cannot be shown is listed in its place and carries
 * the reason. The Label is wording rather than a value, so the parameter of a
 * function (`accepts`) never offers it.
 */
export const entityGroups = (
  intl: IntlShape,
  source: FunctionParameterSource,
  {
    values,
    functions: offersFunctions,
    createDynamicAttribute,
    withheld = [],
    site,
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
          (choice.kind !== 'label' &&
            valueTypeFits(choice.variableType, accepts.type))),
    );
  // Why a value cannot be chosen for a parameter: it reads what is being
  // edited, or, for one that decides what a function reads, it is or reads an
  // encrypted attribute.
  const refusedOf = (choice: DynamicValueChoice): string | undefined => {
    if (accepts?.refuses?.(choice.name) === true) {
      return readsEditedReason(intl);
    }
    return accepts?.refusesEncrypted === true && readsEncrypted(source, choice)
      ? intl.formatMessage(messages.encryptedControl)
      : undefined;
  };
  const optionFor = (choice: DynamicValueChoice) =>
    optionOf(intl, source, choice, refusedOf(choice));
  const offersFunction = (kind: FunctionKind) =>
    accepts === undefined || functionResult(kind) === accepts.type;
  // The row that creates a dynamic attribute of `owner`, where one can be.
  const creationOf = (
    owner: CodebookSubject,
    description: string,
    nameOf: (id: string) => string,
  ): VariablePickerGroup['action'] =>
    !values || accepts !== undefined || createDynamicAttribute === undefined
      ? undefined
      : {
          label: intl.formatMessage(messages.createDynamicAttribute),
          description,
          onAction: () => createDynamicAttribute(owner, nameOf),
        };
  const withheldGroups = (entity: WithheldEntity): VariablePickerGroup[] => {
    if (!values || !isLabelledDynamicValueRole(entity.role)) return [];
    const heading = entityHeading(
      intl,
      entity.role,
      nodeTypeColor(source.codebook, entity.type),
    );
    return [
      {
        id: `${entity.role}-label`,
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
    const dynamicAttributes = values
      ? choicesOf(entity.role, ['dynamicAttribute']).map(optionFor)
      : [];
    const owner = ownerOf(entity);
    const { role } = entity;
    // Not for the ends of an edge, which have no attributes of their own here.
    const creation =
      owner === undefined || !isAttributeDynamicValueRole(role)
        ? undefined
        : creationOf(owner, addsTo(intl, source, owner), (id) =>
            dynamicValueNameFor({ kind: 'dynamicAttribute', role, id }),
          );
    const functions = offersFunctions
      ? entityFunctions(source, entity)
          .filter(offersFunction)
          .filter((kind) => canBeCompared(site, kind, entity.role))
          .map((kind) => functionOption(intl, kind, entity.role))
      : [];
    return [
      ...(label.length > 0
        ? [
            {
              id: `${entity.role}-label`,
              entity: heading,
              ordered: true,
              options: label,
            },
          ]
        : []),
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
      ...(dynamicAttributes.length > 0 || creation !== undefined
        ? [
            {
              id: `${entity.role}-dynamic`,
              label: intl.formatMessage(attributeGroupMessages.dynamic),
              entity: heading,
              ordered: true,
              options: dynamicAttributes,
              ...(creation !== undefined && { action: creation }),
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
  const interviewDynamic =
    values && !ownEntityOnly
      ? choicesOf(undefined, ['dynamicAttribute']).map(optionFor)
      : [];
  const interviewCreation = creationOf(
    { entity: 'interview' },
    intl.formatMessage(messages.addsToInterview),
    (id) => dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id }),
  );
  const interview =
    values && !ownEntityOnly
      ? choicesOf(undefined, ['intrinsic'])
          .toSorted(
            (a, b) =>
              INTERVIEW_ORDER.indexOf(a.variableId) -
              INTERVIEW_ORDER.indexOf(b.variableId),
          )
          .map(optionFor)
      : [];
  const hasNodeTypes = Object.keys(source.codebook?.node ?? {}).length > 0;
  // Never First letters or Initials: no value of the interview that they could
  // read is a Text (`dynamicAttributeTypesFor`).
  const contextFree = ownEntityOnly
    ? []
    : CONTEXT_FREE_FUNCTIONS.filter(
        (kind) =>
          offersFunction(kind) &&
          canBeCompared(site, kind, undefined) &&
          offersFunctions &&
          (kind !== 'numberOfNodes' || hasNodeTypes),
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
    ...(interviewDynamic.length > 0 || interviewCreation !== undefined
      ? [
          {
            id: 'interview-dynamic',
            label: intl.formatMessage(attributeGroupMessages.dynamic),
            entity: interviewHeading(intl),
            ordered: true,
            options: interviewDynamic,
            ...(interviewCreation !== undefined && {
              action: interviewCreation,
            }),
          },
        ]
      : []),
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
 * What the codebook has of an entity: the owner of its attributes and dynamic
 * attributes. Undefined where its type is not known, such as an end of an edge.
 */
const ownerOf = (entity: EditorEntity): AttributeSubject | undefined => {
  if (entity.entity === 'ego') return { entity: 'ego' };
  return entity.type === undefined
    ? undefined
    : { entity: entity.entity, type: entity.type };
};

/**
 * Every owner in the codebook that an entity can be of: an entity whose type is
 * not known, such as the node that a filter tests, can be of any type.
 */
const ownersOf = (
  codebook: Readonly<Codebook>,
  entity: EditorEntity,
): readonly AttributeSubject[] => {
  const owner = ownerOf(entity);
  if (owner !== undefined) return [owner];
  const kind = entity.entity === 'edge' ? 'edge' : 'node';
  return Object.keys(codebook[kind] ?? {}).map((type) => ({
    entity: kind,
    type,
  }));
};

/** What the row that creates a dynamic attribute of `owner` says of it. */
const addsTo = (
  intl: IntlShape,
  source: FunctionParameterSource,
  owner: AttributeSubject,
): string => {
  if (owner.entity === 'ego') {
    return intl.formatMessage(messages.addsToParticipant);
  }
  const name = ownerDefinitionOf(source.codebook, owner)?.name;
  return intl.formatMessage(
    owner.entity === 'node' ? messages.addsToNodeType : messages.addsToEdgeType,
    { type: name ?? owner.type },
  );
};

/**
 * Whether `choice` is an encrypted attribute, or a dynamic attribute that
 * reads one, as the codebook has them. Validation refuses the same
 * (`function-validation.ts`).
 */
const readsEncrypted = (
  { codebook, entities }: FunctionParameterSource,
  choice: DynamicValueChoice,
): boolean => {
  if (codebook === undefined) return false;
  const entity = entities.find(({ role }) => role === choice.role);
  const owners: readonly CodebookSubject[] =
    choice.role === undefined
      ? [{ entity: 'interview' }]
      : entity === undefined
        ? []
        : ownersOf(codebook, entity);
  return owners.some((owner) => {
    const definition = ownerDefinitionOf(codebook, owner);
    if (choice.kind === 'dynamicAttribute') {
      return (
        readOwnProperty(definition?.dynamicAttributes, choice.variableId) !==
          undefined &&
        dynamicAttributeReadsEncrypted(codebook, {
          owner,
          kind: 'dynamicAttribute',
          id: choice.variableId,
        })
      );
    }
    return (
      choice.kind === 'attribute' &&
      readOwnProperty(definition?.variables, choice.variableId)?.encrypted ===
        true
    );
  });
};
