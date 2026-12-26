import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  DYNAMIC_VALUE_ROLES,
  type DynamicValueRole,
  type DynamicValueWithholding,
  dynamicValueNameFor,
  type FunctionKind,
  type FunctionValueType,
  isAttributeDynamicValueRole,
  isContextualAttribute,
  isFunctionKind,
  isLabelledDynamicValueRole,
  RULE_SITES,
  type RuleSite,
  type SortSite,
  sortSiteAllowsFunction,
  valueTypeFits,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';

import { nodeLabelNameMessages } from '../../codebook/dynamicAttributeEntries.ts';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import type {
  AttributeSubject,
  CodebookSubject,
} from '../../protocol-context.ts';
import type { RuleEntityTarget } from '../../rules/ruleCodebook.ts';
import {
  entityGroupMessages,
  entityHeading,
  interviewHeading,
  nodeTypeColor,
  wordingHeading,
} from '../attributeGroups.ts';
import {
  contextualAttributeDescription,
  contextualRefusalReason,
} from '../contextualAttributes.ts';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import type {
  PickerGroupHeadings,
  VariablePickerGroup,
} from '../VariablePickerList.tsx';
import {
  variablePillKindOf,
  type VariablePillProps,
} from '../VariablePill.tsx';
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
    defaultMessage: 'Add labels for its true and false answers first',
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

/** The pill of a row that chooses either a value or a function. */
export const rowPill = (
  naming: ValueNaming,
  { value, label }: VariablePickerOption,
): VariablePillProps =>
  parseFunctionRow(value) === undefined
    ? naming.pillFor(value)
    : { name: label, kind: 'function' };

/** Why a value cannot be shown here, as the menu says it, if it cannot. */
const unavailableReasonOf = (
  intl: IntlShape,
  choice: DynamicValueChoice,
): string | undefined => {
  if (choice.refusal !== undefined) {
    return contextualRefusalReason(intl, choice.refusal, 'definitions');
  }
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
 * node at a time), what a contextual attribute is, or the description that the
 * choice has: the researcher's, of a dynamic attribute.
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
  if (
    choice.kind === 'contextualAttribute' &&
    isContextualAttribute(choice.variableId)
  ) {
    return contextualAttributeDescription(intl, choice.variableId);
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
    ...((choice.kind === 'contextualAttribute' ||
      choice.kind === 'contextual') && { contextual: true }),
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

/** Whether the codebook has a type of `entity`. */
const hasTypes = (
  { codebook }: FunctionParameterSource,
  entity: RuleEntityTarget,
): boolean => Object.keys(codebook?.[entity] ?? {}).length > 0;

/**
 * The functions read on an entity that the menu offers for it. Number of edges
 * only where the codebook has an edge type, as Number of nodes only where it
 * has a node type.
 */
const entityFunctions = (
  source: FunctionParameterSource,
  entity: EditorEntity,
): FunctionKind[] =>
  ENTITY_FUNCTIONS.filter((kind) => {
    const reads = functionReading(kind);
    if (reads === 'node') {
      return (
        entity.entity === 'node' &&
        (kind !== 'numberOfEdges' || hasTypes(source, 'edge'))
      );
    }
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
 * Whether some parameter of the function `kind` can read a value, so that its
 * result can be about an entity although it is listed under none (Add).
 */
const canReadValues = (kind: FunctionKind): boolean =>
  functionParameters(kind).some(({ values }) => values !== undefined);

/**
 * Whether a rule at `site` could compare the result of the function `kind`,
 * read on the entity `role` or on none: a filter of nodes and edges compares
 * only one that reads the node or the edge (`RULE_SITES`), so never one about the
 * ego, or one that no parameter can make read an entity (Number of nodes,
 * where no parameter does). What the chosen parameters read is checked with the
 * rule.
 */
const canBeCompared = (
  site: RuleSite | undefined,
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
): boolean =>
  site === undefined ||
  RULE_SITES[site].function !== 'entity' ||
  (role === undefined ? canReadValues(kind) : role !== 'ego');

/**
 * The functions that a sort rule at `site` can sort by, in one group: those
 * read on the node that is sorted, and those that a parameter can make read it
 * (Add). Never one whose result is the same for every node (Number of nodes). What the
 * chosen parameters read is checked with the rule.
 */
export const sortFunctionOptions = (
  intl: IntlShape,
  source: FunctionParameterSource,
  site: SortSite,
): readonly VariablePickerOption[] => {
  const node = source.entities.find(({ role }) => role === 'node');
  if (node === undefined) return [];
  return [...entityFunctions(source, node), ...CONTEXT_FREE_FUNCTIONS].flatMap(
    (kind) => {
      const role = functionReading(kind) === 'none' ? undefined : node.role;
      const reads: ReadonlySet<DynamicValueRole> = new Set(
        role !== undefined || canReadValues(kind) ? [node.role] : [],
      );
      return sortSiteAllowsFunction(site, reads)
        ? [functionOption(intl, kind, role)]
        : [];
    },
  );
};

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
   * A value that is listed but cannot be chosen: one that reads what is being
   * edited, which would then read itself.
   */
  refuses?: (name: string) => boolean;
}>;

export type EntityGroupsOptions = Readonly<{
  /**
   * Whether the groups list the values that text shows (attributes, dynamic
   * attributes, contextual attributes) as well as the functions. Off for the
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

/** A group whose options stay in the order in which they are given. */
const orderedGroup = (
  id: string,
  options: readonly VariablePickerOption[],
  headings: PickerGroupHeadings,
  action?: VariablePickerGroup['action'],
): VariablePickerGroup => ({
  id,
  ...headings,
  ordered: true,
  options,
  ...(action !== undefined && { action }),
});

/** Whether a group has anything to choose. */
const hasRows = ({ options, action }: VariablePickerGroup): boolean =>
  options.length > 0 || action !== undefined;

/**
 * The groups of the Insert attribute menu (design §6, §21): for built-in
 * wording, first the attributes that only that wording can use, in the order in
 * which its binding names them; then for each entity in context, a node's Label by
 * itself, its attributes (then its dynamic attributes by name, its contextual
 * attributes and the row that creates a dynamic one), and the functions read on it; then the same for the
 * interview, whose functions are about no entity (Number of nodes, Add). An entity that the stage offers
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
    kind: DynamicValueChoice['kind'],
  ): DynamicValueChoice[] =>
    values
      ? source.choices.filter(
          (choice) =>
            choice.role === role &&
            choice.kind === kind &&
            (accepts === undefined ||
              (choice.kind !== 'label' &&
                valueTypeFits(choice.variableType, accepts.type))),
        )
      : [];
  // Why a value cannot be chosen for a parameter: it reads what is being
  // edited.
  const refusedOf = (choice: DynamicValueChoice): string | undefined =>
    accepts?.refuses?.(choice.name) === true
      ? readsEditedReason(intl)
      : undefined;
  const optionFor = (choice: DynamicValueChoice) =>
    optionOf(intl, source, choice, refusedOf(choice));
  const functionOptionsOf = (
    kinds: readonly FunctionKind[],
    role: DynamicValueRole | undefined,
  ): VariablePickerOption[] =>
    kinds
      .filter(
        (kind) =>
          offersFunctions &&
          (accepts === undefined || functionResult(kind) === accepts.type) &&
          canBeCompared(site, kind, role),
      )
      .map((kind) => functionOption(intl, kind, role));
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
      orderedGroup(
        `${entity.role}-label`,
        [
          {
            value: dynamicValueNameFor({ kind: 'label', role: entity.role }),
            label: intl.formatMessage(valueNamingMessages.label),
            unavailableReason: withheldReason(intl, entity.withheld),
          },
        ],
        { entity: heading },
      ),
    ];
  };
  const groupsOf = (entity: EditorEntity): VariablePickerGroup[] => {
    const { role } = entity;
    const heading = entityHeading(
      intl,
      role,
      entity.entity === 'node'
        ? nodeTypeColor(source.codebook, entity.type)
        : undefined,
    );
    const owner = ownerOf(entity);
    // Not for the ends of an edge, which have no attributes of their own here.
    const creation =
      owner === undefined || !isAttributeDynamicValueRole(role)
        ? undefined
        : creationOf(owner, addsTo(intl, source, owner), (id) =>
            dynamicValueNameFor({ kind: 'dynamicAttribute', role, id }),
          );
    return [
      orderedGroup(`${role}-label`, choicesOf(role, 'label').map(optionFor), {
        entity: heading,
      }),
      orderedGroup(
        `${role}-attributes`,
        [
          ...choicesOf(role, 'attribute'),
          ...choicesOf(role, 'dynamicAttribute'),
          ...choicesOf(role, 'contextualAttribute'),
        ].map(optionFor),
        {
          label: intl.formatMessage(entityGroupMessages.attributes),
          entity: heading,
        },
        creation,
      ),
      orderedGroup(
        `${role}-functions`,
        functionOptionsOf(entityFunctions(source, entity), role),
        {
          label: intl.formatMessage(entityGroupMessages.functions),
          entity: heading,
        },
      ),
    ];
  };
  const ofEntities = [
    ...source.entities.map((entity) => ({ entity, withheld: undefined })),
    ...withheld.map((entity) => ({ entity, withheld: entity })),
  ]
    .toSorted(
      (first, second) =>
        entityRank(first.entity.role) - entityRank(second.entity.role),
    )
    .flatMap(({ entity, withheld: withheldEntity }) => {
      if (withheldEntity !== undefined) {
        return accepts === undefined ? withheldGroups(withheldEntity) : [];
      }
      // A subject parameter reads only the entity that its function is about.
      return accepts?.role === undefined || entity.role === accepts.role
        ? groupsOf(entity)
        : [];
    });
  if (accepts?.role !== undefined) {
    return ofEntities.filter(hasRows);
  }
  return [
    // In a function's parameter, only the contextual values of the type that
    // it accepts (`choicesOf`): never a Boolean or categorical one.
    orderedGroup(
      'contextual',
      choicesOf(undefined, 'contextual').map(optionFor),
      {
        label: intl.formatMessage(entityGroupMessages.attributes),
        entity: wordingHeading(intl),
      },
    ),
    ...ofEntities,
    orderedGroup(
      'interview-attributes',
      [
        ...choicesOf(undefined, 'dynamicAttribute'),
        ...choicesOf(undefined, 'contextualAttribute'),
      ].map(optionFor),
      {
        label: intl.formatMessage(entityGroupMessages.attributes),
        entity: interviewHeading(intl),
      },
      creationOf(
        { entity: 'interview' },
        intl.formatMessage(messages.addsToInterview),
        (id) => dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id }),
      ),
    ),
    // First letters and Initials are not offered here, because each is offered
    // with an entity whose text it can read.
    orderedGroup(
      'interview-functions',
      functionOptionsOf(
        CONTEXT_FREE_FUNCTIONS.filter(
          (kind) => kind !== 'numberOfNodes' || hasTypes(source, 'node'),
        ),
        undefined,
      ),
      {
        label: intl.formatMessage(entityGroupMessages.functions),
        entity: interviewHeading(intl),
      },
    ),
  ].filter(hasRows);
};

/**
 * The attribute list of logic whose cases depend on an answer or a number:
 * `choices`, grouped as the Insert attribute menu groups them, so that each
 * entity is listed once, with its attributes and then the uses of functions that are
 * read on it. A contextual attribute that a definition cannot use says why.
 */
export const logicAttributeGroups = (
  intl: IntlShape,
  { naming, entities, codebook }: FunctionParameterSource,
  choices: readonly DynamicValueChoice[],
): VariablePickerGroup[] => {
  const optionFor = (choice: DynamicValueChoice): VariablePickerOption => {
    const reason =
      choice.refusal === undefined
        ? undefined
        : contextualRefusalReason(intl, choice.refusal, 'definitions');
    return {
      ...choiceOption(naming, choice),
      ...(reason !== undefined && { unavailableReason: reason }),
    };
  };
  const groupsOf = (
    id: string,
    entity: NonNullable<VariablePickerGroup['entity']>,
    own: readonly DynamicValueChoice[],
  ): VariablePickerGroup[] => {
    const ofKinds = (...kinds: DynamicValueChoice['kind'][]) =>
      kinds.flatMap((kind) =>
        own.filter((choice) => choice.kind === kind).map(optionFor),
      );
    return [
      orderedGroup(
        `${id}-attributes`,
        ofKinds('attribute', 'dynamicAttribute', 'contextualAttribute'),
        { label: intl.formatMessage(entityGroupMessages.attributes), entity },
      ),
      orderedGroup(`${id}-functions`, ofKinds('function'), {
        label: intl.formatMessage(entityGroupMessages.functions),
        entity,
      }),
    ];
  };
  return [
    orderedGroup(
      'contextual',
      choices.filter(({ kind }) => kind === 'contextual').map(optionFor),
      {
        label: intl.formatMessage(entityGroupMessages.attributes),
        entity: wordingHeading(intl),
      },
    ),
    ...entities.flatMap(({ role, entity, type }) =>
      groupsOf(
        role,
        entityHeading(
          intl,
          role,
          entity === 'node' ? nodeTypeColor(codebook, type) : undefined,
        ),
        choices.filter((choice) => choice.role === role),
      ),
    ),
    ...groupsOf(
      'interview',
      interviewHeading(intl),
      choices.filter(({ role }) => role === undefined),
    ),
  ].filter(hasRows);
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
