import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import type { NodeColorSequence } from '@codaco/fresco-ui/Node';
import {
  CONTEXTUAL_ATTRIBUTE_KEYS,
  contextualSortRefusal,
  type Functions,
  isContextualAttribute,
  type ResolvedNodeShape,
  type SortSite,
  type VariableType,
} from '@codaco/protocol-validation';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import type { ColumnOption } from '../form/arrayFields/MultiSelect.tsx';
import { protocolColor } from '../protocolColor.ts';
import { isVariableType } from '../rules/operators.ts';
import { entityGroupMessages } from './attributeGroups.ts';
import {
  contextualAttributeOption,
  contextualRefusalReason,
} from './contextualAttributes.ts';
import type { FunctionRuleSource } from './dynamicText/editorEnvironment.ts';
import {
  functionRowValue,
  sortFunctionOptions,
} from './dynamicText/entityGroups.ts';
import {
  functionDescription,
  functionMenuLabel,
  functionReading,
} from './dynamicText/functionCatalog.ts';
import {
  type FunctionPillData,
  functionPillDataOf,
  functionValueName,
  pillDataFor,
} from './dynamicText/functionDraft.ts';
import { valueNamingMessages } from './dynamicText/valueNaming.ts';
import type { PickerGroupHeadings } from './VariablePickerList.tsx';

export const sortRuleMessages = defineMessages({
  sortByLabel: {
    id: 'protocolBuilder.sortOrder.sortByLabel',
    defaultMessage: 'Sort by',
    description:
      'Visible text and accessible name of the control in one sort rule that chooses what the rule sorts by: an attribute, a dynamic attribute, a contextual attribute such as Existing order, or a function.',
  },
  placeholder: {
    id: 'protocolBuilder.sortOrder.placeholder',
    defaultMessage: 'Select an attribute or function',
    description:
      'Shown in the “Sort by” control of a sort rule while nothing has been chosen. Pressing the control opens a list of attributes, dynamic attributes and functions.',
  },
  directionLabel: {
    id: 'protocolBuilder.sortOrder.directionLabel',
    defaultMessage: 'Direction',
    description:
      'Visible text and accessible name of the column of a sort rule that chooses whether it sorts ascending or descending.',
  },
  descending: {
    id: 'protocolBuilder.sortOrder.descending',
    defaultMessage: 'Descending',
    description:
      'Direction offered for one sort rule: highest or latest first.',
  },
  ascending: {
    id: 'protocolBuilder.sortOrder.ascending',
    defaultMessage: 'Ascending',
    description:
      'Direction offered for one sort rule: lowest or earliest first.',
  },
  existingOrderOfRows: {
    id: 'protocolBuilder.sortOrder.existingOrderOfRows',
    defaultMessage: 'The order of the rows in the data file.',
    description:
      'Says what the contextual attribute Existing order is, under its name in the “Sort by” list of a roster stage’s starting order. A roster is a list of people imported from a data file.',
  },
  valueOrderLabel: {
    id: 'protocolBuilder.sortOrder.valueOrderLabel',
    defaultMessage: 'Order of values',
    description:
      'Visible text and accessible name of the reorderable list in a sort rule that puts the options of a categorical or ordinal attribute, or of a categorical dynamic attribute, in order. Nodes with the first option in the list come first.',
  },
  nodeTypeOrderLabel: {
    id: 'protocolBuilder.sortOrder.nodeTypeOrderLabel',
    defaultMessage: 'Order of node types',
    description:
      'Visible text and accessible name of the reorderable list in a sort rule that puts the node types of a stage in order. Nodes of the first type in the list come first.',
  },
  nodeTypeRuleHint: {
    id: 'protocolBuilder.sortOrder.nodeTypeRuleHint',
    defaultMessage:
      'Rules apply in the order that they are listed. A rule about an attribute or a dynamic attribute puts nodes of its node type before nodes of every other type, so put a Node type rule first if you want it to decide the order of the types.',
    description:
      'Hint under a list of sort rules that covers several node types, in a stage editor in Architect. Node type is the name of the choice in the “Sort by” list that sorts nodes by their node type, and must match its translation. Read by the researcher who designs the protocol.',
  },
  reorderValue: {
    id: 'protocolBuilder.sortOrder.reorderValue',
    defaultMessage: 'Reorder “{value}” ({position} of {count})',
    description:
      'Accessible name of the drag handle beside one entry of the reorderable list in a sort rule. value is the option label or node type name of the entry. position and count are numbers.',
  },
  noValues: {
    id: 'protocolBuilder.sortOrder.noValues',
    defaultMessage: 'This attribute has no options to put in order.',
    description:
      'Shown in place of the reorderable list in a sort rule when the chosen categorical or ordinal attribute has no options in the codebook.',
  },
  usedByAnotherRule: {
    id: 'protocolBuilder.sortOrder.usedByAnotherRule',
    defaultMessage: 'Another sort rule in this list already sorts by this.',
    description:
      'Shown in the “Sort by” list of one sort rule, under a choice that cannot be made because another rule in the same list already sorts by it. The choice can be an attribute, a dynamic attribute, or a contextual attribute such as Existing order.',
  },
  encryptedValue: {
    id: 'protocolBuilder.sortOrder.encryptedValue',
    defaultMessage:
      'This value uses an encrypted answer, so it cannot be used to sort.',
    description:
      'Shown in the “Sort by” list of a sort rule, under a dynamic attribute that cannot be chosen, and under a function that a rule sorts by, because its value comes from the answer to an encrypted attribute. The answers to an encrypted attribute can be read only with the passphrase that the participant chose, and nodes are sorted without it.',
  },
  functionWithoutNode: {
    id: 'protocolBuilder.sortOrder.functionWithoutNode',
    defaultMessage:
      'The result of this function is the same for every node, so it cannot be used to sort. Choose a value of the node for one of its parameters.',
    description:
      'Shown under a function that a sort rule sorts by, such as Add, when none of the values chosen for its parameters belongs to the node that is sorted.',
  },
  missingFunction: {
    id: 'protocolBuilder.sortOrder.missingFunction',
    defaultMessage:
      'The function that this rule sorts by is no longer in the protocol. Choose another one or delete the rule.',
    description:
      'Shown under a sort rule, and above a list of sort rules, when the rule sorts by a function that has been deleted from the stage. A function is a calculation that Network Canvas provides, such as Number of edges.',
  },
  missingFunctionType: {
    id: 'protocolBuilder.sortOrder.missingFunctionType',
    defaultMessage:
      'The function that this rule sorts by uses a node type or an edge type that is no longer in the codebook. Choose another type or delete the rule.',
    description:
      'Shown under a sort rule, and above a list of sort rules, when the rule sorts by a function that counts the nodes or the edges of one type, such as Number of edges, and that type has been deleted from the codebook. The codebook is the protocol’s definition of the node types, edge types and attributes that a study records.',
  },
  missingPropertyRefusal: {
    id: 'protocolBuilder.sortOrder.missingPropertyRefusal',
    defaultMessage:
      'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
    description:
      'Shown above a prompt’s sort rules when one of them names an attribute that has been deleted from the codebook — the protocol’s definition of what an interview records. Also shown when the rule sorts by a function and one of the function’s parameters reads a deleted attribute. Names both ways out, because the rule looks complete and is not.',
  },
  unusableContextual: {
    id: 'protocolBuilder.sortOrder.unusableContextual',
    defaultMessage:
      'A sort rule uses a value that nothing here can be sorted by. Choose another value or delete the rule.',
    description:
      'Shown above a list of sort rules when the researcher tries to save with a rule that sorts by Node type on a stage that shows one node type, or by a value that a data file does not contain, such as Node number. The rule itself says why.',
  },
  incompleteSortRule: {
    id: 'protocolBuilder.sortOrder.incompleteSortRule',
    defaultMessage:
      'Choose what to sort by, and a direction, for every sort rule.',
    description:
      'Shown above a list of sort rules when the researcher tries to save with a rule that has nothing chosen in its “Sort by” control, or that sorts in a direction and has no direction chosen.',
  },
  incompleteFunction: {
    id: 'protocolBuilder.sortOrder.incompleteFunction',
    defaultMessage: 'Complete the function in every sort rule.',
    description:
      'Shown above a list of sort rules when the researcher tries to save with a rule whose function has a parameter with no value, or with a value that is not allowed. The parameter itself says what is wrong.',
  },
});

/** The directions of a rule that sorts in one, as the options of a select. */
export const directionOptions = (intl: IntlShape): ColumnOption[] => [
  { value: 'desc', label: intl.formatMessage(sortRuleMessages.descending) },
  { value: 'asc', label: intl.formatMessage(sortRuleMessages.ascending) },
];

/** One option of a categorical or ordinal attribute, as a sort rule orders it. */
export type SortValueChoice = Readonly<{
  value: string | number;
  label: string;
}>;

/** An attribute or a dynamic attribute of a node type. */
export type SortAttributeChoice = Readonly<{
  id: string;
  label: string;
  /** The type of its value. */
  type?: VariableType;
  /** Whether it is a dynamic attribute. */
  dynamic?: true;
  /** The researcher's description of a dynamic attribute that has one. */
  description?: string;
  /**
   * Whether it is a dynamic attribute that reads an encrypted answer, so that
   * nothing can be sorted by it.
   */
  readsEncrypted?: boolean;
  /**
   * Its options, where its values are put in an order of the researcher's
   * choosing. Absent for one that sorts in a direction.
   */
  values?: readonly SortValueChoice[];
}>;

export type SortNodeTypeChoice = Readonly<{
  id: string;
  label: string;
  color: NodeColorSequence;
  shape: ResolvedNodeShape;
}>;

/** A node type that a stage shows, with the attributes a rule may sort by. */
export type SortSubjectChoice = Readonly<{
  nodeType: SortNodeTypeChoice;
  attributes: readonly SortAttributeChoice[];
}>;

/** One entry of the reorderable list in a rule that sorts by an order. */
export type SortOrderEntry = Readonly<{
  value: string | number;
  label: string;
  nodeType?: SortNodeTypeChoice;
}>;

/**
 * Why nothing can be sorted by a choice: `reason` as the list shows it under
 * the choice, and `refusal`, encoded, as the list of rules shows it when a rule
 * that names the choice is saved.
 */
export type UnusableSortChoice = Readonly<{ reason: string; refusal: string }>;

const unusableBecause = (
  intl: IntlShape,
  message:
    | typeof sortRuleMessages.encryptedValue
    | typeof sortRuleMessages.missingFunction
    | typeof sortRuleMessages.missingPropertyRefusal,
): UnusableSortChoice => ({
  reason: intl.formatMessage(message),
  refusal: createMessageError(message),
});

/** One choice of a rule's “Sort by” control. */
export type SortRuleOption = Readonly<{
  /**
   * What the control stores. On a list whose rules name a node type it names
   * the type as well as the attribute, because the stage's types can each have
   * an attribute of the same name. The key of a function is the row that
   * chooses it (`functionRowValue`).
   */
  key: string;
  label: string;
  /** The type of an attribute or a dynamic attribute. */
  type?: VariableType;
  dynamic?: true;
  contextual?: true;
  /** Whether it is a function, whose use is created when it is chosen. */
  isFunction?: true;
  description?: string;
  /**
   * Whether several rules in one list can make this choice: a function whose
   * parameters can be different in each of them.
   */
  repeatable?: true;
  /** Why nothing can be sorted by it, where that is so. */
  unusable?: UnusableSortChoice;
  /** The rule this choice starts, without its id. Empty for a function. */
  rule: Readonly<Record<string, unknown>>;
  /** For a rule that sorts by an order, every entry it can order. */
  entries?: readonly SortOrderEntry[];
}>;

/** The choices under one heading of the “Sort by” list. */
export type SortRuleGroup = PickerGroupHeadings &
  Readonly<{
    id: string;
    /** Whether the choices keep their order rather than being sorted by name. */
    ordered?: true;
    options: readonly SortRuleOption[];
  }>;

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const attributeKey = (type: string, property: string) =>
  JSON.stringify([type, property]);

/** The function that a rule sorts by: the id of its use, if it names one. */
export const sortFunctionIdOf = (rule: unknown): string | undefined =>
  isRecord(rule) ? textOf(rule.function) : undefined;

/**
 * The function that a rule sorts by with the functions in its parameters, as
 * they are edited: those kept in the rule (`uses`) while a parameter is missing
 * or refused, or else the stage's. Undefined where neither has it.
 */
export const sortFunctionDraft = (
  rule: unknown,
  functions: Functions,
): FunctionPillData | undefined => {
  const id = sortFunctionIdOf(rule);
  if (id === undefined || !isRecord(rule)) return undefined;
  if (rule.uses === undefined) return pillDataFor(id, functions);
  const draft = functionPillDataOf({ uses: rule.uses });
  return readOwnProperty(draft?.uses, id) === undefined ? undefined : draft;
};

/**
 * The “Sort by” control's value for a rule, or `undefined` while the rule has
 * none. A function that the stage no longer has is named by its id.
 */
export const sortRuleKey = (
  rule: unknown,
  typed: boolean,
  functions: Functions,
): string | undefined => {
  if (!isRecord(rule)) return undefined;
  const functionId = sortFunctionIdOf(rule);
  if (functionId !== undefined) {
    const use = readOwnProperty(
      sortFunctionDraft(rule, functions)?.uses,
      functionId,
    );
    return use === undefined
      ? functionValueName(functionId)
      : functionRowValue(
          use.function,
          functionReading(use.function) === 'none' ? undefined : 'node',
        );
  }
  // No attribute has its key: the id of an attribute is a UUID.
  if (isContextualAttribute(rule.contextual)) return rule.contextual;
  const property = textOf(rule.property);
  if (property === undefined || !typed) {
    return property;
  }
  const type = textOf(rule.type);
  return type === undefined ? undefined : attributeKey(type, property);
};

/** Whether a rule sorts by an order of values rather than in a direction. */
export const sortsByOrder = (rule: unknown): boolean =>
  isRecord(rule) &&
  (Array.isArray(rule.order) || rule.contextual === 'nodeType');

const FUNCTIONS_GROUP = 'functions';

/** `groups` with `functions` at the end of their group of functions. */
export const withFunctions = (
  groups: readonly SortRuleGroup[],
  functions: readonly SortRuleOption[],
  intl: IntlShape,
): readonly SortRuleGroup[] => {
  if (functions.length === 0) return groups;
  const offered = groups.find(({ id }) => id === FUNCTIONS_GROUP);
  return [
    ...groups.filter((group) => group !== offered),
    {
      id: FUNCTIONS_GROUP,
      label: intl.formatMessage(entityGroupMessages.functions),
      ...offered,
      options: [...(offered?.options ?? []), ...functions],
    },
  ];
};

/**
 * Every choice of a rule's “Sort by” control, in the groups of the lists of
 * attributes and functions elsewhere: the contextual attributes, which nodes of
 * every type have; the attributes of each node type that the stage shows,
 * dynamic ones among them; then the functions that a rule at `site` can sort
 * by.
 *
 * A categorical or ordinal attribute always starts a rule that orders its
 * options, in the order the codebook lists them. Ascending or descending
 * would sort by the stored values, which the researcher never sees.
 *
 * `typed` says whether the list's rules name the node type that their
 * attribute belongs to. The node type is listed when the stage shows several
 * types, and also when `nodeTypeRuleExists`, so that a rule that the list already
 * has is shown as it is, with why it cannot be used. A contextual attribute that
 * a data file does not contain is listed with that reason.
 */
export const sortRuleGroups = ({
  site,
  subjects,
  source,
  typed,
  nodeTypeRuleExists,
  intl,
}: Readonly<{
  site: SortSite;
  subjects: readonly SortSubjectChoice[];
  /** The stage's functions; undefined where nothing owns the rules. */
  source: FunctionRuleSource | undefined;
  typed: boolean;
  nodeTypeRuleExists: boolean;
  intl: IntlShape;
}>): SortRuleGroup[] => {
  const functions = (
    source === undefined ? [] : sortFunctionOptions(intl, source, site)
  ).map(({ option, repeatable }): SortRuleOption => ({
    key: option.value,
    label: option.label,
    isFunction: true,
    ...(repeatable && { repeatable }),
    description: option.description,
    rule: {},
  }));
  const nodeTypeIds = subjects.map(({ nodeType }) => nodeType.id);
  const contextual = CONTEXTUAL_ATTRIBUTE_KEYS.flatMap(
    (attribute): SortRuleOption[] => {
      const refusal = contextualSortRefusal(site, attribute, nodeTypeIds);
      const reason =
        refusal === undefined ||
        (refusal === 'typeIsKnown' && !nodeTypeRuleExists)
          ? undefined
          : contextualRefusalReason(intl, refusal, 'sort');
      if (refusal !== undefined && reason === undefined) return [];
      const { label, type, description } = contextualAttributeOption(
        intl,
        attribute,
        attribute,
      );
      const option = {
        key: attribute,
        label,
        ...(isVariableType(type) && { type }),
        contextual: true as const,
        description:
          attribute === 'existingOrder' && site === 'dataFile'
            ? intl.formatMessage(sortRuleMessages.existingOrderOfRows)
            : description,
        ...(reason !== undefined && {
          unusable: {
            reason,
            refusal: createMessageError(sortRuleMessages.unusableContextual),
          },
        }),
      };
      return [
        attribute === 'nodeType'
          ? {
              ...option,
              rule: { contextual: attribute, order: nodeTypeIds },
              entries: subjects.map(({ nodeType }) => ({
                value: nodeType.id,
                label: nodeType.label,
                nodeType,
              })),
            }
          : {
              ...option,
              rule: { contextual: attribute, direction: undefined },
            },
      ];
    },
  );
  const attributeOption = (
    type: string,
    attribute: SortAttributeChoice,
  ): SortRuleOption => {
    const named = typed
      ? { type, property: attribute.id }
      : { property: attribute.id };
    return {
      key: typed ? attributeKey(type, attribute.id) : attribute.id,
      label: attribute.label,
      ...(attribute.type !== undefined && { type: attribute.type }),
      ...(attribute.dynamic === true && { dynamic: true }),
      ...(attribute.description !== undefined && {
        description: attribute.description,
      }),
      ...(attribute.readsEncrypted === true && {
        unusable: unusableBecause(intl, sortRuleMessages.encryptedValue),
      }),
      ...(attribute.values === undefined
        ? { rule: { ...named, direction: undefined } }
        : {
            rule: {
              ...named,
              order: attribute.values.map(({ value }) => value),
            },
            entries: attribute.values,
          }),
    };
  };
  const ofNodeTypes = subjects.flatMap(
    ({ nodeType, attributes }): SortRuleGroup[] => {
      const color =
        nodeType.color === 'custom' ? undefined : protocolColor(nodeType.color);
      const entity = {
        id: nodeType.id,
        label: nodeType.label,
        ...(color !== undefined && { color }),
      };
      return [
        {
          id: `${nodeType.id}-attributes`,
          label: intl.formatMessage(entityGroupMessages.attributes),
          entity,
          options: attributes.map((attribute) =>
            attributeOption(nodeType.id, attribute),
          ),
        },
      ];
    },
  );
  const groups: SortRuleGroup[] = [
    {
      id: 'all-node-types',
      label: intl.formatMessage(entityGroupMessages.attributes),
      entity: {
        id: 'all-node-types',
        label: intl.formatMessage(entityGroupMessages.allNodeTypes),
      },
      ordered: true,
      options: contextual,
    },
    ...ofNodeTypes,
    {
      id: FUNCTIONS_GROUP,
      label: intl.formatMessage(entityGroupMessages.functions),
      ordered: true,
      options: functions,
    },
  ];
  return groups.filter(({ options }) => options.length > 0);
};

/** What an attribute that a rule names, and that is not offered, is called. */
export type UnofferedAttribute = UnusableSortChoice &
  Readonly<{ label: string }>;

/**
 * The choices that rules name and that are not offered: an attribute that has
 * been deleted, one of a node type that the stage no longer shows, or a
 * function that the stage no longer has. Each is shown as the rule's current
 * choice, and can never be chosen again. So is a function that is in the rule or
 * the stage but that no longer has a value to read, as First letters has none
 * once no node type has a Text attribute: it keeps its name, and what is wrong
 * with it is said by its parameters. `attributeOf` says what such an
 * attribute is called, and why it cannot be used, where that is not because it
 * was deleted.
 */
export const unofferedSortOptions = ({
  rules,
  offered,
  typed,
  functions,
  intl,
  attributeOf = (id) => ({
    label: id,
    ...unusableBecause(intl, sortRuleMessages.missingPropertyRefusal),
  }),
}: Readonly<{
  rules: readonly unknown[];
  offered: readonly SortRuleOption[];
  typed: boolean;
  functions: Functions;
  intl: IntlShape;
  attributeOf?: (id: string) => UnofferedAttribute;
}>): SortRuleOption[] => {
  const offeredKeys = new Set(offered.map(({ key }) => key));
  const unoffered = new Map<string, SortRuleOption>();
  for (const rule of rules) {
    const key = sortRuleKey(rule, typed, functions);
    if (key === undefined || offeredKeys.has(key) || !isRecord(rule)) continue;
    const functionId = sortFunctionIdOf(rule);
    if (functionId !== undefined) {
      const use = readOwnProperty(
        sortFunctionDraft(rule, functions)?.uses,
        functionId,
      );
      if (use !== undefined) {
        unoffered.set(key, {
          key,
          label: functionMenuLabel(intl, use.function),
          description: functionDescription(intl, use.function),
          isFunction: true,
          rule: {},
        });
        continue;
      }
      unoffered.set(key, {
        key,
        label: intl.formatMessage(valueNamingMessages.deletedFunction),
        isFunction: true,
        unusable: unusableBecause(intl, sortRuleMessages.missingFunction),
        rule: {},
      });
      continue;
    }
    const { label, reason, refusal } = attributeOf(
      textOf(rule.property) ?? key,
    );
    unoffered.set(key, {
      key,
      label,
      unusable: { reason, refusal },
      rule: {},
    });
  }
  return [...unoffered.values()];
};

/**
 * The entries of a rule's reorderable list, in the rule's order: first the
 * entries that the rule lists, then those it does not list yet, in the order
 * that the codebook or the stage gives them. A listed value that is no longer
 * an entry is not shown.
 */
export const orderedEntries = (
  order: unknown,
  entries: readonly SortOrderEntry[],
): SortOrderEntry[] => {
  const listed = Array.isArray(order) ? order.map(String) : [];
  const byKey = new Map(entries.map((entry) => [String(entry.value), entry]));
  const first = [...new Set(listed)].flatMap((key) => {
    const entry = byKey.get(key);
    return entry === undefined ? [] : [entry];
  });
  return [
    ...first,
    ...entries.filter((entry) => !listed.includes(String(entry.value))),
  ];
};

/**
 * The rule that refuses to save a list of sort rules: every rule needs
 * something to sort by, and a rule that sorts in a direction needs one. A
 * function needs all its parameters: while one is missing or refused, the
 * function is kept in the rule (`uses`), which is never saved. A rule that
 * looks complete is refused too, where `refusalOf` says that nothing can be
 * sorted by what it names.
 */
export const sortRulesIssue =
  (
    typed: boolean,
    {
      functions,
      refusalOf,
    }: Readonly<{
      /** The stage's functions, as they are when the list is saved. */
      functions: () => Functions;
      /** Why a rule cannot sort by what it names, encoded, if it cannot. */
      refusalOf: (rule: unknown, functions: Functions) => string | undefined;
    }>,
  ) =>
  (value: unknown): string | undefined => {
    const rules: unknown[] = Array.isArray(value) ? value : [];
    const current = functions();
    if (
      rules.some(
        (rule) =>
          sortRuleKey(rule, typed, current) === undefined ||
          !isRecord(rule) ||
          (!sortsByOrder(rule) && textOf(rule.direction) === undefined),
      )
    ) {
      return createMessageError(sortRuleMessages.incompleteSortRule);
    }
    if (rules.some((rule) => isRecord(rule) && rule.uses !== undefined)) {
      return createMessageError(sortRuleMessages.incompleteFunction);
    }
    return rules
      .map((rule) => refusalOf(rule, current))
      .find((refusal) => refusal !== undefined);
  };

/**
 * A rule as the protocol stores it: the keys of its own shape and no others.
 * A rule's Attribute control rewrites the rule's shape, and the list it is
 * edited in merges each change into the rule, which leaves the keys of the
 * old shape behind as `undefined`.
 */
export const storedSortRule = (
  rule: Readonly<Record<string, unknown>>,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(rule).filter(([, value]) => value !== undefined),
  );
