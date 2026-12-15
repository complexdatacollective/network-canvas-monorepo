import { get } from 'es-toolkit/compat';

import type {
  EntityDefinition,
  Variable,
  VariableType,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

// The shape `processProtocolSortRule` actually accepts. Wider than the
// protocol `SortRule` so that rules carrying their own `type`/`hierarchy` pass
// through the compatibility layer. Such rules are not legacy: `type` and
// `hierarchy` are designed to drive the sorter in scenarios outside the
// interview, such as dashboard UI. `property` is widened to `string | string[]`
// so an already-processed rule (whose property is a resolved path) is a valid
// input, letting `processProtocolSortRule` be idempotent. `order` is the
// protocol's custom order of an attribute's values.
export type LegacyOrProtocolSortRule = {
  property: string | string[];
  direction?: 'asc' | 'desc';
  order?: (string | number)[];
  type?: SortType;
  hierarchy?: (string | number | boolean)[];
};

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

/* Maps a `_createdIndex` index value to all items in an array */
const withCreatedIndex = (items: Item[]) =>
  items.map((item, _createdIndex) => ({ ...item, _createdIndex }));

/* all items without the '_createdIndex' prop */
const withoutCreatedIndex = (items: Item[]) =>
  items.map(({ _createdIndex, ...originalItem }) => originalItem);

type PropertyGetter = (item: Item) => unknown;

/**
 * Helper that returns a function compatible with Array.sort that uses an
 * arbitrary `propertyGetter` function to fetch values for comparison.
 */
const asc = (propertyGetter: PropertyGetter) => (a: Item, b: Item) => {
  const firstValue = propertyGetter(a);
  const secondValue = propertyGetter(b);

  if (firstValue === null || firstValue === undefined) {
    return 1;
  }

  if (secondValue === null || secondValue === undefined) {
    return -1;
  }

  return -Number(firstValue < secondValue) || Number(firstValue > secondValue);
};

/* As above, but with the items reversed (thereby reversing the sort order) */
const desc = (propertyGetter: PropertyGetter) => (a: Item, b: Item) =>
  asc(propertyGetter)(b, a);

type SortFns = (a: Item, b: Item) => number;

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
 * Generates a sort function for strings that handles null/undefined values by
 * placing them at the end of the list.
 *
 * Also places non-strings at the end of the sorting order.
 */
const stringFunction =
  ({ property, direction }: ProcessedSortRule, collator: Intl.Collator) =>
  (a: Item, b: Item) => {
    const firstValue: unknown = get(a, property, null);
    const secondValue: unknown = get(b, property, null);

    if (firstValue === null || typeof firstValue !== 'string') {
      return 1;
    }

    if (secondValue === null || typeof secondValue !== 'string') {
      return -1;
    }

    if (direction === 'asc') {
      return collator.compare(firstValue, secondValue);
    }

    return collator.compare(secondValue, firstValue);
  };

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

const categoricalFunction =
  ({ property, direction, hierarchy = [] }: ProcessedSortRule) =>
  (a: Item, b: Item): number => {
    // hierarchy is whatever order the options were specified in the variable
    // definition. Compare the full selection set rather than only the first
    // option, so distinct sets that share a first option are ordered correctly.
    const firstValues = toCategoricalValues(get(a, property));
    const secondValues = toCategoricalValues(get(b, property));

    if (firstValues.length === 0 && secondValues.length === 0) {
      return 0;
    }
    if (firstValues.length === 0) {
      return 1;
    }
    if (secondValues.length === 0) {
      return -1;
    }

    const firstIndex = bestHierarchyIndex(firstValues, hierarchy);
    const secondIndex = bestHierarchyIndex(secondValues, hierarchy);

    if (direction === 'asc') {
      return firstIndex - secondIndex;
    }
    return secondIndex - firstIndex; // desc
  };

/**
 * Creates a sort function that sorts items according to the index of their
 * property value in a hierarchy array.
 */
const hierarchyFunction =
  ({ property, direction = 'desc', hierarchy = [] }: ProcessedSortRule) =>
  (a: Item, b: Item) => {
    const firstValue: unknown = get(a, property, null);
    const secondValue: unknown = get(b, property, null);
    // Explicit null/undefined check (not a falsy guard) so option values of 0
    // or false sort by their hierarchy index rather than being treated as
    // missing and forced to the end.
    if (firstValue === null || firstValue === undefined) {
      return 1;
    }
    if (secondValue === null || secondValue === undefined) {
      return -1;
    }

    // Widened so that any stored value can be looked up: one that is not in
    // the hierarchy is simply not found.
    const ranked: readonly unknown[] = hierarchy;
    const firstIndex = ranked.indexOf(firstValue);
    const secondIndex = ranked.indexOf(secondValue);

    // If the value is not in the hierarchy, it is sorted to the end of the list
    if (firstIndex === -1) {
      return 1;
    }
    if (secondIndex === -1) {
      return -1;
    }

    if (direction === 'asc') {
      if (firstIndex > secondIndex) {
        return -1;
      }

      if (firstIndex < secondIndex) {
        return 1;
      }
    } else {
      if (firstIndex < secondIndex) {
        return -1;
      }

      if (firstIndex > secondIndex) {
        return 1;
      }
    }
    return 0;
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
  return (a: Item, b: Item) => {
    const first = orderPosition(get(a, property), ranked);
    const second = orderPosition(get(b, property), ranked);
    if (first === undefined) return second === undefined ? 0 : 1;
    if (second === undefined) return -1;
    return first - second;
  };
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

const dateFunction =
  ({ property, direction }: ProcessedSortRule) =>
  (a: Item, b: Item) => {
    // `Date.parse` reads its argument as text, so a missing or non-text value
    // is read as the text it converts to, which is not a date.
    const firstValueDate = Date.parse(String(get(a, property, null)));
    const secondValueDate = Date.parse(String(get(b, property, null)));

    if (Number.isNaN(firstValueDate)) {
      return 1;
    }

    if (Number.isNaN(secondValueDate)) {
      return -1;
    }

    if (direction === 'asc') {
      return (
        -Number(firstValueDate < secondValueDate) ||
        Number(firstValueDate > secondValueDate)
      );
    }

    return (
      -Number(firstValueDate > secondValueDate) ||
      Number(firstValueDate < secondValueDate)
    );
  };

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
  const {
    property,
    direction = 'asc',
    type, // REQUIRED! number, boolean, string, date, hierarchy, categorical, order
  } = rule;

  // LIFO/FIFO rule sorted by _createdIndex
  if (property === '*') {
    return direction === 'asc'
      ? asc((item: Item) => get(item, '_createdIndex'))
      : desc((item) => get(item, '_createdIndex'));
  }

  if (type === 'string') {
    return stringFunction(rule, collator);
  }

  if (type === 'boolean') {
    return direction === 'asc'
      ? asc((item) => get(item, property, false))
      : desc((item) => get(item, property, true));
  }

  if (type === 'number') {
    return direction === 'asc'
      ? asc((item) => get(item, property, Number.POSITIVE_INFINITY))
      : desc((item) => get(item, property, Number.NEGATIVE_INFINITY));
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

  // eslint-disable-next-line no-console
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
  return (items: T[]) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the sort only reorders; stripping `_createdIndex` returns the same items, typed as records by the spread
    withoutCreatedIndex(
      withCreatedIndex(items).toSorted(chain(...sortFunctions)),
    ) as T[];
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
 */
export const processProtocolSortRule =
  (codebookVariables: EntityDefinition['variables']) =>
  (sortRule: LegacyOrProtocolSortRule): ProcessedSortRule => {
    // Idempotency guard: a rule that already carries a `type` has either been
    // processed by this function or was hand-authored with sorter-ready fields
    // (e.g. dashboard rules). Re-running the codebook lookup would resolve
    // nothing (the property is already a path) and clobber `type` to 'string',
    // so return it unchanged.
    if (sortRule.type !== undefined) {
      return { ...sortRule, type: sortRule.type };
    }

    // An own-property lookup, not a lodash path: the property is not checked
    // against the codebook, and may be '*', 'type' or a roster column, so a
    // name such as `constructor` or `a.b` must not reach the prototype or be
    // read as a path.
    const variableDefinition: Variable | null =
      codebookVariables !== undefined &&
      typeof sortRule.property === 'string' &&
      Object.hasOwn(codebookVariables, sortRule.property)
        ? (codebookVariables[sortRule.property] ?? null)
        : null;

    if (sortRule.order !== undefined) {
      return {
        property:
          variableDefinition === null
            ? sortRule.property
            : propertyWithAttributePath(sortRule),
        type: 'order',
        hierarchy: sortRule.order,
      };
    }

    // Don't modify the rule if there is no variable definition matching the
    // property. Assume string
    if (variableDefinition === null) {
      return {
        ...sortRule,
        type: 'string',
      };
    }

    const { type } = variableDefinition;

    return {
      ...sortRule,
      property: propertyWithAttributePath(sortRule),
      type: mapNCType(type),
      // Generate a hierarchy if the variable is ordinal based on the ordinal options
      ...(type === 'ordinal' && {
        hierarchy: variableDefinition.options.map((option) => option.value),
      }),
      ...(type === 'categorical' && {
        hierarchy: variableDefinition.options.map((option) => option.value),
      }),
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
};

export default createSorter;
