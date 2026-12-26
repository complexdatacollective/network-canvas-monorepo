import type {
  SortableProperty,
  SortOptionValue,
  SortRule,
  SortType as CollectionSortType,
} from '@codaco/fresco-ui/collection/sorting/types';
import { entityAttributesProperty } from '@codaco/shared-consts';

import type { getNodeVariables } from '../../selectors/interface';
import { mapNCType } from '../../utils/createSorter';

type NodeVariables = ReturnType<typeof getNodeVariables>;

type ProtocolSortRule =
  | { property: string; direction: 'asc' | 'desc' }
  | { function: string; direction: 'asc' | 'desc' }
  | { contextual: string; direction: 'asc' | 'desc' };

type RosterSortOptions = {
  sortOrder?: ProtocolSortRule[];
  sortableProperties?: { label: string; variable: string }[];
};

/**
 * The codebook's definition of an attribute, read as an own property only, so
 * an id such as `constructor` names nothing on `Object.prototype`.
 */
const codebookVariable = (
  nodeVariables: NodeVariables,
  variableId: string,
): NodeVariables[string] | undefined =>
  Object.hasOwn(nodeVariables, variableId)
    ? nodeVariables[variableId]
    : undefined;

/**
 * The ordered option values (rank) of an ordinal/categorical variable, used to
 * drive the Collection sorter's hierarchy/categorical comparators. Returns
 * undefined for variable types that do not carry options.
 */
const getHierarchy = (
  variableDef: NodeVariables[string] | undefined,
): SortOptionValue[] | undefined => {
  if (
    variableDef &&
    (variableDef.type === 'ordinal' || variableDef.type === 'categorical')
  ) {
    return variableDef.options.map((option) => option.value);
  }
  return undefined;
};

/**
 * Builds a Collection sort rule from a single protocol sort rule. A rule by a
 * function or a contextual attribute becomes the Collection's own rule for the order in which it was
 * given its items, which is that of the rows in the data file: the schema
 * allows none there but Existing order (`SORT_SITES`, `contextualSortRefusal`). A property is an
 * attribute that the column mapping stores, read at its attribute path and
 * typed from the codebook (ordinal and categorical variables carry their option
 * order as `hierarchy`).
 */
const buildSortRule = (
  rule: ProtocolSortRule,
  nodeVariables: NodeVariables,
): SortRule => {
  if ('function' in rule || 'contextual' in rule) {
    return { property: '*', direction: rule.direction, type: 'number' };
  }

  const variableDef = codebookVariable(nodeVariables, rule.property);
  const type: CollectionSortType = mapNCType(variableDef?.type);
  const hierarchy = getHierarchy(variableDef);

  return {
    property: ['data', entityAttributesProperty, rule.property],
    direction: rule.direction,
    type,
    ...(hierarchy ? { hierarchy } : {}),
  };
};

/**
 * Resolves a sortable property (participant-toggleable sort), an attribute
 * that the column mapping stores, to its attribute path and codebook type,
 * carrying option order for ordinal/categorical variables.
 */
const buildSortableProperty = (
  { variable, label }: { label: string; variable: string },
  nodeVariables: NodeVariables,
): SortableProperty => {
  const variableDef = codebookVariable(nodeVariables, variable);
  const type: CollectionSortType = mapNCType(variableDef?.type);
  const hierarchy = getHierarchy(variableDef);

  return {
    property: ['data', entityAttributesProperty, variable],
    label,
    type,
    ...(hierarchy ? { hierarchy } : {}),
  };
};

/**
 * Derives the Collection sort configuration for a roster from its protocol
 * `sortOptions`.
 *
 * - When `sortOrder` is absent or empty, `initialSortRules` is undefined so the
 *   Collection preserves data-file (insertion) order rather than defaulting to
 *   a name sort.
 * - The full `sortOrder` array is mapped (multi-key tie-break sorting), not just
 *   the first rule.
 * - `sortableProperties` is computed independently of `sortOrder`.
 */
export const buildRosterSortConfig = (
  sortOptions: RosterSortOptions | undefined,
  nodeVariables: NodeVariables,
): {
  initialSortRules: SortRule[] | undefined;
  sortableProperties: SortableProperty[] | undefined;
} => {
  if (!sortOptions) {
    return { initialSortRules: undefined, sortableProperties: undefined };
  }

  const sortOrder = sortOptions.sortOrder ?? [];

  const initialSortRules =
    sortOrder.length > 0
      ? sortOrder.map((rule) => buildSortRule(rule, nodeVariables))
      : undefined;

  const sortableProperties = sortOptions.sortableProperties?.map((sortable) =>
    buildSortableProperty(sortable, nodeVariables),
  );

  return { initialSortRules, sortableProperties };
};
