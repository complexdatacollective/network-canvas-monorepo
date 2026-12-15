import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import type { NodeColorSequence } from '@codaco/fresco-ui/Node';
import {
  NODE_TYPE_SORT_KEY,
  NOMINATION_ORDER_SORT_KEY,
  type ResolvedNodeShape,
  type VariableType,
} from '@codaco/protocol-validation';

import {
  MISSING_SORT_PROPERTY_MESSAGE,
  missingSortPropertyReason,
} from './sortOrderOptions.ts';

export const sortRuleMessages = defineMessages({
  attributeLabel: {
    id: 'protocolBuilder.sortOrder.attributeLabel',
    defaultMessage: 'Attribute',
    description:
      'Visible text and accessible name of the control in one sort rule that chooses what the rule sorts by: an attribute of a node type, the order of nomination, or the node type.',
  },
  directionLabel: {
    id: 'protocolBuilder.sortOrder.directionLabel',
    defaultMessage: 'Direction',
    description:
      'Visible text and accessible name of the column of a sort rule that chooses whether it sorts ascending or descending.',
  },
  nominationOrder: {
    id: 'protocolBuilder.sortOrder.nominationOrder',
    defaultMessage: 'Order of nomination',
    description:
      'A choice in the Attribute control of a sort rule. It sorts nodes by the order in which the participant added them, rather than by an attribute.',
  },
  nodeType: {
    id: 'protocolBuilder.sortOrder.nodeType',
    defaultMessage: 'Node type',
    description:
      'A choice in the Attribute control of a sort rule, offered on a stage that shows several node types. It sorts nodes by their node type, in an order that the researcher chooses.',
  },
  valueOrderLabel: {
    id: 'protocolBuilder.sortOrder.valueOrderLabel',
    defaultMessage: 'Order of values',
    description:
      'Visible text and accessible name of the reorderable list in a sort rule that puts the options of a categorical or ordinal attribute in order. Nodes with the first option in the list come first.',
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
      'Rules apply in the order that they are listed. A rule about an attribute puts nodes of its node type before nodes of every other type, so put a Node type rule first if you want it to decide the order of the types.',
    description:
      'Hint under a list of sort rules that covers several node types, in a stage editor in Architect. Node type is the name of the choice in the Attribute picker that sorts nodes by their node type, and must match its translation. Read by the researcher who designs the protocol.',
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
      'Shown in the Attribute picker of one sort rule, under a choice that cannot be made because another rule in the same list already sorts by it. The choice can be an attribute, the order of nomination or the node type.',
  },
  incompleteRule: {
    id: 'protocolBuilder.sortOrder.incompleteRule',
    defaultMessage: 'Choose an attribute and a direction for every sort rule.',
    description:
      'Shown above a list of sort rules when the researcher tries to save with a rule that has no attribute, or that sorts in a direction and has no direction chosen.',
  },
});

/** One option of a categorical or ordinal attribute, as a sort rule orders it. */
export type SortValueChoice = Readonly<{
  value: string | number;
  label: string;
}>;

export type SortAttributeChoice = Readonly<{
  id: string;
  label: string;
  /** The kind of answer that the attribute records. */
  type?: VariableType;
  /**
   * The attribute's options, for an attribute whose values are put in an
   * order of the researcher's choosing. Absent for an attribute that sorts in
   * a direction.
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
 * One choice of a rule's Attribute control.
 *
 * `key` is what the control holds. On a list whose rules name a node type it
 * names the type as well as the attribute, because the stage's types can each
 * have an attribute of the same name.
 */
export type SortAttributeOption = Readonly<{
  key: string;
  label: string;
  /** The kind of answer that an attribute records. */
  type?: VariableType;
  /**
   * The node type that an attribute belongs to. The order of nomination and
   * the node type have none, so they are listed first.
   */
  group?: Readonly<{ id: string; label: string }>;
  /**
   * Why a rule that still names this value can never choose it again: an
   * attribute that has been deleted, or a node type that the stage no longer
   * shows.
   */
  unusableReason?: string;
  /** The rule this choice starts, without its id. */
  rule: Readonly<Record<string, unknown>>;
  /** For a rule that sorts by an order, every entry it can order. */
  entries?: readonly SortOrderEntry[];
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const attributeKey = (type: string, property: string) =>
  JSON.stringify([type, property]);

/**
 * The Attribute control's value for a rule, or `undefined` while the rule has
 * none.
 */
export const sortRuleKey = (
  rule: unknown,
  typed: boolean,
): string | undefined => {
  if (!isRecord(rule)) return undefined;
  const property = textOf(rule.property);
  if (property === undefined) return undefined;
  if (
    property === NOMINATION_ORDER_SORT_KEY ||
    property === NODE_TYPE_SORT_KEY
  ) {
    return property;
  }
  if (!typed) return property;
  const type = textOf(rule.type);
  return type === undefined ? undefined : attributeKey(type, property);
};

/** Whether a rule sorts by an order of values rather than in a direction. */
export const sortsByOrder = (rule: unknown): boolean =>
  isRecord(rule) &&
  (Array.isArray(rule.order) || rule.property === NODE_TYPE_SORT_KEY);

/**
 * Every choice that a rule's Attribute control offers: the order of
 * nomination, the node type on a list that can sort by it, and the attributes
 * of each node type the stage shows.
 *
 * A categorical or ordinal attribute always starts a rule that orders its
 * options, in the order the codebook lists them. Ascending or descending
 * would sort by the stored values, which the researcher never sees.
 *
 * `typed` says whether the list's rules name the node type that their
 * attribute belongs to. The node type is offered on such a list when the stage
 * shows several types, and also when `nodeTypeRuleExists`, so that a rule the
 * list already has is shown as it is.
 */
export const sortAttributeOptions = ({
  subjects,
  typed,
  nodeTypeRuleExists,
  intl,
}: Readonly<{
  subjects: readonly SortSubjectChoice[];
  typed: boolean;
  nodeTypeRuleExists: boolean;
  intl: IntlShape;
}>): SortAttributeOption[] => {
  const nomination: SortAttributeOption = {
    key: NOMINATION_ORDER_SORT_KEY,
    label: intl.formatMessage(sortRuleMessages.nominationOrder),
    rule: { property: NOMINATION_ORDER_SORT_KEY, direction: undefined },
  };
  const nodeTypes: SortAttributeOption[] =
    typed && (subjects.length > 1 || nodeTypeRuleExists)
      ? [
          {
            key: NODE_TYPE_SORT_KEY,
            label: intl.formatMessage(sortRuleMessages.nodeType),
            rule: {
              property: NODE_TYPE_SORT_KEY,
              order: subjects.map(({ nodeType }) => nodeType.id),
            },
            entries: subjects.map(({ nodeType }) => ({
              value: nodeType.id,
              label: nodeType.label,
              nodeType,
            })),
          },
        ]
      : [];
  const attributes = subjects.flatMap(({ nodeType, attributes: choices }) =>
    choices.map((attribute): SortAttributeOption => {
      const named = typed
        ? { type: nodeType.id, property: attribute.id }
        : { property: attribute.id };
      return {
        key: typed ? attributeKey(nodeType.id, attribute.id) : attribute.id,
        label: attribute.label,
        ...(attribute.type === undefined ? {} : { type: attribute.type }),
        group: { id: nodeType.id, label: nodeType.label },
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
    }),
  );
  return [nomination, ...nodeTypes, ...attributes];
};

/**
 * The choices that rules name and that are not offered: an attribute that has
 * been deleted, or one of a node type that the stage no longer shows. Each is
 * shown as the rule's current choice, and can never be chosen again.
 */
export const unusableSortAttributeOptions = (
  rules: readonly unknown[],
  offered: readonly SortAttributeOption[],
  typed: boolean,
  intl: IntlShape,
): SortAttributeOption[] => {
  const offeredKeys = new Set(offered.map(({ key }) => key));
  const unusable = new Map<string, SortAttributeOption>();
  for (const rule of rules) {
    const key = sortRuleKey(rule, typed);
    if (key === undefined || offeredKeys.has(key) || !isRecord(rule)) continue;
    unusable.set(key, {
      key,
      label: textOf(rule.property) ?? key,
      unusableReason: missingSortPropertyReason(intl),
      rule: {},
    });
  }
  return [...unusable.values()];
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

const isComplete = (rule: unknown, typed: boolean): boolean => {
  if (sortRuleKey(rule, typed) === undefined || !isRecord(rule)) return false;
  return sortsByOrder(rule) || textOf(rule.direction) !== undefined;
};

/**
 * The rule that refuses to save a list of sort rules: every rule needs an
 * attribute, and a rule that sorts in a direction needs one. A rule naming a
 * choice in `unusableKeys` is refused too, because it looks complete and is
 * not.
 */
export const sortRulesIssue =
  (typed: boolean, unusableKeys: ReadonlySet<string>) =>
  (value: unknown): string | undefined => {
    const rules = Array.isArray(value) ? value : [];
    if (rules.some((rule) => !isComplete(rule, typed))) {
      return createMessageError(sortRuleMessages.incompleteRule);
    }
    return rules.some((rule) => {
      const key = sortRuleKey(rule, typed);
      return key !== undefined && unusableKeys.has(key);
    })
      ? MISSING_SORT_PROPERTY_MESSAGE
      : undefined;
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
