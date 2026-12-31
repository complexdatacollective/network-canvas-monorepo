import { get } from 'es-toolkit/compat';

import {
  type CodebookDynamicAttributes,
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
  type EntityDefinition,
  FUNCTION_DEFINITIONS,
  type Functions,
  type VariableType,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  readOwnProperty,
} from '@codaco/shared-consts';

// The shape `processProtocolSortRule` actually accepts. Wider than the
// protocol `SortRule` so that rules carrying their own `type`/`hierarchy` pass
// through the compatibility layer. Such rules are not legacy: `type` and
// `hierarchy` are designed to drive the sorter in scenarios outside the
// interview, such as dashboard UI. `property` is widened to `string | string[]`
// so an already-processed rule (whose property is a resolved path) is a valid
// input, letting `processProtocolSortRule` be idempotent. `order` is the
// protocol's custom order of an attribute's values.
type PropertySortRule = {
  property: string | string[];
  direction?: Direction;
  order?: (string | number)[];
  type?: SortType;
  hierarchy?: (string | number | boolean)[];
};

// A protocol rule that sorts by the result of a function: the id of a use of
// one that the stage declares.
type FunctionSortRule = { function: string; direction: Direction };

// A protocol rule that sorts by the number that Network Canvas gives each node:
// its Node number or its Existing order.
type ContextualSortRule = {
  contextual: ContextualAttribute;
  direction: Direction;
};

export type LegacyOrProtocolSortRule =
  | PropertySortRule
  | FunctionSortRule
  | ContextualSortRule;

/**
 * Creating a collator that is reused by string comparison is significantly faster
 * than using `localeCompare` directly. One is kept per locale, because
 * constructing it is the expensive part and sorters are rebuilt often.
 *
 * `undefined` asks for the runtime's own locale.
 *
 * See: https://stackoverflow.com/a/52369951/1497330
 *      https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Collator/Collator
 */
const collators = new Map<string | undefined, Intl.Collator>();

const collatorFor = (locale: string | undefined): Intl.Collator => {
  let collator = collators.get(locale);
  if (collator === undefined) {
    collator = new Intl.Collator(locale);
    collators.set(locale, collator);
  }
  return collator;
};

type SortFns = (a: Item, b: Item) => number;

/** The least first. */
const leastFirst = <V>(first: V, second: V) =>
  -Number(first < second) || Number(first > second);

/** `compare`, which puts the least first, or its reverse for `desc`. */
const inDirection = <V>(
  direction: Direction | undefined,
  compare: (first: V, second: V) => number,
) =>
  direction === 'asc'
    ? compare
    : (first: V, second: V) => compare(second, first);

/**
 * Compares two items by the value that `read` finds on each. An item with no
 * value comes after every item that has one, whatever the direction, and two
 * items with no value tie, so that the next rule decides between them.
 */
const missingLast =
  <V>(
    read: (item: Item) => V | undefined,
    compare: (first: V, second: V) => number,
  ): SortFns =>
  (a, b) => {
    const first = read(a);
    const second = read(b);
    if (first === undefined) return second === undefined ? 0 : 1;
    if (second === undefined) return -1;
    return compare(first, second);
  };

/**
 * Helper function that executes a series of functions in order, passing util
 * one of them returns a non-zero value.
 *
 * Used to chain together multiple sort functions.
 */
const chain =
  (...fns: SortFns[]) =>
  (a: Item, b: Item) =>
    fns.reduce((diff, fn) => diff || fn(a, b), 0);

/**
 * Generates a sort function for strings. A value that is not a string counts
 * as missing.
 */
const stringFunction = (
  { property, direction }: ProcessedSortRule,
  collator: Intl.Collator,
) =>
  missingLast(
    (item) => {
      const value: unknown = get(item, property);
      return typeof value === 'string' ? value : undefined;
    },
    inDirection(direction, (first, second) => collator.compare(first, second)),
  );

/**
 * Generates a sort function for booleans: false first, or true first for
 * `desc`. An attribute that was never answered sorts as the first of the two
 * does, and one stored as null sorts last, or first for `desc`.
 */
const booleanFunction = ({
  property,
  direction = 'asc',
}: ProcessedSortRule): SortFns => {
  const unanswered = direction !== 'asc';
  const compare = missingLast(
    (item) => (get(item, property, unanswered) as unknown) ?? undefined,
    leastFirst,
  );
  return direction === 'asc' ? compare : (a, b) => compare(b, a);
};

/** Generates a sort function for numbers. */
const numberFunction = ({ property, direction = 'asc' }: ProcessedSortRule) =>
  missingLast(
    (item) => (get(item, property) as unknown) ?? undefined,
    inDirection(direction, leastFirst),
  );

/* The selected option values of a stored categorical attribute, or an empty
 * array when nothing is selected. Categorical attributes are stored as arrays
 * of selected option values. */
const toCategoricalValues = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

/* The best (lowest) hierarchy index across a node's full selection set. A value
 * not in the hierarchy contributes Infinity so it sinks below ranked values
 * without making the whole set unranked. Returns Infinity for an empty set. */
const bestHierarchyIndex = (
  values: readonly unknown[],
  hierarchy: readonly unknown[],
) =>
  values.reduce<number>((best, value) => {
    const index = hierarchy.indexOf(value);
    if (index === -1) {
      return best;
    }
    return index < best ? index : best;
  }, Number.POSITIVE_INFINITY);

const categoricalFunction = ({
  property,
  direction,
  hierarchy = [],
}: ProcessedSortRule) =>
  // hierarchy is whatever order the options were specified in the variable
  // definition. Compare the full selection set rather than only the first
  // option, so distinct sets that share a first option are ordered correctly.
  missingLast(
    (item) => {
      const values = toCategoricalValues(get(item, property));
      return values.length === 0
        ? undefined
        : bestHierarchyIndex(values, hierarchy);
    },
    inDirection(direction, leastFirst),
  );

/**
 * Creates a sort function that sorts items according to the index of their
 * property value in a hierarchy array. A value that is not in the hierarchy
 * comes after every value that is, and before no value.
 */
const hierarchyFunction = ({
  property,
  direction = 'desc',
  hierarchy = [],
}: ProcessedSortRule) => {
  // Widened so that any stored value can be looked up: one that is not in
  // the hierarchy is simply not found.
  const ranked: readonly unknown[] = hierarchy;
  // Only null and undefined are missing, so that the option values 0 and false
  // sort by their index.
  const valueOf = (item: Item) => (get(item, property) as unknown) ?? undefined;
  return chain(
    missingLast(valueOf, () => 0),
    missingLast(
      (item) => {
        const index = ranked.indexOf(valueOf(item));
        return index === -1 ? undefined : index;
      },
      inDirection(direction === 'asc' ? 'desc' : 'asc', leastFirst),
    ),
  );
};

/* The text of a value a custom order can list, or `undefined` for anything
 * else (a missing value among them). */
const orderableText = (value: unknown) =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean'
    ? String(value)
    : undefined;

/* The best-ranked position in `ranked` of a scalar value, or of any value in a
 * categorical selection; `undefined` when none of them is listed. */
const orderPosition = (value: unknown, ranked: readonly string[]) => {
  const values: readonly unknown[] = Array.isArray(value) ? value : [value];
  return values.reduce<number | undefined>((best, each) => {
    const text = orderableText(each);
    const index = text === undefined ? -1 : ranked.indexOf(text);
    if (index === -1) return best;
    return best === undefined || index < best ? index : best;
  }, undefined);
};

/**
 * Creates a sort function that puts items in the order `hierarchy` lists their
 * property values, compared as text so that 1 and "1" are the same value.
 * Items with no listed value come after the others.
 */
const orderFunction = ({ property, hierarchy = [] }: ProcessedSortRule) => {
  const ranked = hierarchy.map(String);
  return missingLast(
    (item) => orderPosition(get(item, property), ranked),
    leastFirst,
  );
};

/**
 * Limits `compare` to items of `nodeType`: they come before every other item,
 * and the others are not separated by it.
 */
const onlyForNodeType =
  (nodeType: string, compare: SortFns) => (a: Item, b: Item) => {
    const firstKeyed = a.type === nodeType;
    const secondKeyed = b.type === nodeType;
    if (firstKeyed && secondKeyed) return compare(a, b);
    if (firstKeyed) return -1;
    if (secondKeyed) return 1;
    return 0;
  };

const dateFunction = ({ property, direction }: ProcessedSortRule) =>
  missingLast(
    (item) => {
      // `Date.parse` reads its argument as text, so a missing or non-text
      // value is read as the text it converts to, which is not a date.
      const date = Date.parse(String(get(item, property, null)));
      return Number.isNaN(date) ? undefined : date;
    },
    inDirection(direction, leastFirst),
  );

type Item = Record<string, unknown>;

/**
 * Transforms sort rules into sort functions compatible with Array.sort.
 *
 * Return a function takes two values and returns a number indicating their
 * relative sort order.
 *
 * Returns -1 if a < b, 0 if a === b, and 1 if a > b.
 */
const getRuleSortFunction = (
  rule: ProcessedSortRule,
  collator: Intl.Collator,
) => {
  // REQUIRED! number, boolean, string, date, hierarchy, categorical, order
  const { type } = rule;

  if (type === 'string') {
    return stringFunction(rule, collator);
  }

  if (type === 'boolean') {
    return booleanFunction(rule);
  }

  if (type === 'number') {
    return numberFunction(rule);
  }

  if (type === 'date') {
    return dateFunction(rule);
  }

  if (type === 'hierarchy') {
    return hierarchyFunction(rule);
  }

  if (type === 'categorical') {
    return categoricalFunction(rule);
  }

  if (type === 'order') {
    return orderFunction(rule);
  }

  // eslint-disable-next-line no-console -- the rule is still applied, as a string, so nothing else reports it
  console.warn(
    "🤔 Sort rule missing required property 'type', or type was not recognized. Sorting as a string, which may cause incorrect results. Supported types are: number, boolean, string, date, hierarchy, categorical, order.",
  );
  return stringFunction(rule, collator);
};

const getSortFunction = (
  rule: ProcessedSortRule,
  collator: Intl.Collator,
): SortFns => {
  const { nodeType } = rule;
  const compare = getRuleSortFunction(rule, collator);
  return nodeType === undefined ? compare : onlyForNodeType(nodeType, compare);
};

/**
 * Creates a sort function that sorts a collection of items according to a set
 * of sort rules.
 *
 * Text is put in alphabetical order for `locale`, the language the participant
 * is reading the protocol in (`useContentLocale`). Left out, the runtime's own
 * locale decides.
 *
 * Below is *heavily* inspired by this SO answer:
 * https://stackoverflow.com/questions/6913512/how-to-sort-an-array-of-objects-by-multiple-fields/72649463#72649463
 *
 */
const createSorter = <T extends Item = Item>(
  sortRules: ProcessedSortRule[] = [],
  locale?: string,
) => {
  const collator = collatorFor(locale);
  const sortFunctions = sortRules.map((rule) =>
    getSortFunction(rule, collator),
  );
  return (items: T[]): T[] => items.toSorted(chain(...sortFunctions));
};

type SortType =
  | 'string'
  | 'number'
  | 'date'
  | 'boolean'
  | 'hierarchy'
  | 'categorical'
  | 'order';

/**
 * Utility helper to map NC variable types to the types supported by the
 * createSorter function.
 *
 * Sort rules can only be of type:
 * - string
 * - boolean
 * - hierarchy
 * - number
 * - date
 * - categorical
 *
 * Network Canvas Variables can be of type:
 * - "boolean",
 * - "text",
 * - "number",
 * - "datetime",
 * - "ordinal",
 * - "scalar",
 * - "categorical",
 * - "location"
 */
export const mapNCType = (type?: VariableType) => {
  switch (type) {
    case 'text':
    case 'location':
    case undefined:
      return 'string' as const;
    case 'number':
    case 'scalar':
      return 'number' as const;
    case 'boolean':
      return 'boolean' as const;
    case 'datetime':
      return 'date' as const;
    case 'ordinal':
      return 'hierarchy' as const;
    case 'categorical':
      return 'categorical' as const;
    default:
      return 'string' as const;
  }
};

/**
 * Add the entity attributes property to the property path of a sort rule.
 */
const propertyWithAttributePath = (rule: {
  property: string | string[];
}): string[] | string => {
  // An array property is already a resolved path; leave it untouched.
  if (Array.isArray(rule.property)) {
    return rule.property;
  }

  return [entityAttributesProperty, rule.property];
};

/** What a rule can sort by, besides an attribute. */
export type SortDefinitions = Readonly<{
  /** The dynamic attributes that a rule's `property` can name, by id. */
  dynamicAttributes?: CodebookDynamicAttributes | undefined;
  /** The uses of functions of the stage whose rules they are, by id. */
  functions?: Functions | undefined;
}>;

/**
 * Function that provides a compatibility layer between the old and new sort
 * systems.
 *
 * The old system provided a configurable "attribute path" that defaulted to
 * `entityAttributesProperty`. The new system requires the path to be specified
 * in full. This function appends the entity attributes property to the path.
 *
 * The old system also did not account for variable type in sort behaviour.
 * The new system uses a 'type' property to do this. This function maps the
 * variable type to the new type by looking up the variable definition in the
 * codebook.
 *
 * A rule by a dynamic attribute, a function or a contextual attribute becomes a
 * rule by an attribute with its id, of the type of its value. The nodes store no such attribute, so
 * the rule says what gives its value (`workedOut`), and `sortNodes` puts the
 * value there before it sorts.
 */
export const processProtocolSortRule =
  (
    codebookVariables: EntityDefinition['variables'],
    { dynamicAttributes, functions }: SortDefinitions = {},
  ) =>
  (sortRule: LegacyOrProtocolSortRule): ProcessedSortRule => {
    if ('function' in sortRule) {
      const { function: id, direction } = sortRule;
      const use = readOwnProperty(functions, id);
      return {
        property: [entityAttributesProperty, id],
        direction,
        type: mapNCType(use && FUNCTION_DEFINITIONS[use.function].result),
        workedOut: { kind: 'function', id },
      };
    }

    if ('contextual' in sortRule) {
      const { contextual: id, direction } = sortRule;
      return {
        property: [entityAttributesProperty, id],
        direction,
        type: mapNCType(CONTEXTUAL_ATTRIBUTES[id].type),
        workedOut: { kind: 'contextual', id },
      };
    }

    // Idempotency guard: a rule that already carries a `type` has either been
    // processed by this function or was hand-authored with sorter-ready fields
    // (e.g. dashboard rules). Re-running the codebook lookup would resolve
    // nothing (the property is already a path) and clobber `type` to 'string',
    // so return it unchanged.
    if (sortRule.type !== undefined) {
      return { ...sortRule, type: sortRule.type };
    }

    const { property, order } = sortRule;
    // An own-property lookup, not a lodash path: the property is not checked
    // against the codebook, so a name such as `constructor` or `a.b` must not
    // reach the prototype or be read as a path.
    const id = typeof property === 'string' ? property : undefined;
    const attribute = readOwnProperty(codebookVariables, id);
    const dynamicAttribute =
      attribute === undefined
        ? readOwnProperty(dynamicAttributes, id)
        : undefined;
    const definition = attribute ?? dynamicAttribute;
    const workedOut: Pick<ProcessedSortRule, 'workedOut'> =
      id === undefined || dynamicAttribute === undefined
        ? {}
        : { workedOut: { kind: 'dynamicAttribute', id } };

    if (order !== undefined) {
      return {
        property:
          definition === undefined
            ? property
            : propertyWithAttributePath(sortRule),
        type: 'order',
        hierarchy: order,
        ...workedOut,
      };
    }

    // Don't modify the rule if there is no variable definition matching the
    // property. Assume string
    if (definition === undefined) {
      return {
        ...sortRule,
        type: 'string',
      };
    }

    return {
      ...sortRule,
      property: propertyWithAttributePath(sortRule),
      type: mapNCType(definition.type),
      // Generate a hierarchy from the options of an ordinal or a categorical
      // definition, in the order the options are in.
      ...((definition.type === 'ordinal' ||
        definition.type === 'categorical') && {
        hierarchy: definition.options.map((option) => option.value),
      }),
      ...workedOut,
    };
  };

type Direction = 'asc' | 'desc';

export type ProcessedSortRule = {
  property: string | string[];
  direction?: Direction;
  type: SortType; // Note: this is *not* the same as NC variable types. See createSorter.
  hierarchy?: (string | number | boolean)[];
  // Only nodes of this type are separated by the rule; they come before
  // nodes of any other type, whatever the direction.
  nodeType?: string;
  // Set where the nodes do not store the value that the rule compares, because
  // it is that of a dynamic attribute, a function or a contextual attribute:
  // which one gives it.
  workedOut?:
    | Readonly<{ kind: 'dynamicAttribute' | 'function'; id: string }>
    | Readonly<{ kind: 'contextual'; id: ContextualAttribute }>;
};

export default createSorter;
