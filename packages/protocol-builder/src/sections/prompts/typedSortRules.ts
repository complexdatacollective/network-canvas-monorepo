import { createProtocolObjectId } from '@codaco/protocol-validation';

import type { RowValues } from '../../form/rowDialog.tsx';

type SortKey = 'binSortOrder' | 'bucketSortOrder' | 'sortOrder';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordsOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/**
 * The dialog field holding the sort rules at `key` for the stage's node type
 * at `index`. The saved prompt keeps every type's rules in one list, each rule
 * naming its type; `expandTypedSortRules` and `collapseTypedSortRules` split
 * and join them.
 */
export const typedSortFieldName = <K extends SortKey>(
  key: K,
  index: number,
): K | `${K}${number}` => (index === 0 ? key : `${key}${index + 1}`);

/**
 * Moves the rules saved at `key` into one dialog field per node type, so each
 * sort group edits one type's rules. Until the stage has a node type the rules
 * stay where they are, for the one group that waits for it.
 */
export const expandTypedSortRules = (
  row: RowValues,
  key: SortKey,
  types: readonly string[],
): RowValues => {
  if (types.length === 0) return row;
  const { [key]: saved, ...expanded } = row;
  types.forEach((type, index) => {
    const rules = recordsOf(saved).filter((rule) => rule.type === type);
    if (rules.length > 0) expanded[typedSortFieldName(key, index)] = rules;
  });
  return expanded;
};

/**
 * Joins the per-type dialog fields back into the one list saved at `key`,
 * with each rule naming its type. A row whose stage has no node type yet is
 * returned as it is.
 */
export const collapseTypedSortRules = (
  row: Record<string, unknown>,
  key: SortKey,
  types: readonly string[],
): Record<string, unknown> => {
  if (types.length === 0) return row;
  const fields = new Set<string>(
    types.map((_type, index) => typedSortFieldName(key, index)),
  );
  const rest = Object.fromEntries(
    Object.entries(row).filter(([field]) => !fields.has(field)),
  );
  const rules = types.flatMap((type, index) =>
    recordsOf(row[typedSortFieldName(key, index)]).map((rule) => ({
      id: typeof rule.id === 'string' ? rule.id : createProtocolObjectId(),
      type,
      property: rule.property,
      direction: rule.direction,
    })),
  );
  return rules.length === 0 ? rest : { ...rest, [key]: rules };
};

/**
 * The node type order to save: the saved order's types that the stage still
 * shows, then the rest in subject order. Nothing is saved for a stage that
 * shows one type, or when the researcher never set an order.
 */
export const nodeTypeOrderToSave = (
  value: unknown,
  types: readonly string[],
): string[] | undefined => {
  const saved = Array.isArray(value)
    ? value.filter(
        (type): type is string =>
          typeof type === 'string' && types.includes(type),
      )
    : [];
  if (saved.length === 0) return undefined;
  const order = [...saved, ...types.filter((type) => !saved.includes(type))];
  return order.length > 1 ? order : undefined;
};
