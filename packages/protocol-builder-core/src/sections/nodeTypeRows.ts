import { isEqual } from 'es-toolkit';

import { isRecord } from '@codaco/shared-consts';

/**
 * One highlight entry or sort rule once the node types in `removed` are no
 * longer among the types that it is about and the types left are `after`. An
 * entry or rule about a removed type goes. A rule that sorts by node type loses
 * each removed type from its order, and goes when its order is left empty or
 * when only one type is left to sort.
 */
const fitRow = (
  row: unknown,
  removed: readonly string[],
  after: readonly string[] | undefined,
): unknown[] => {
  if (!isRecord(row)) return [row];
  if (typeof row.type === 'string' && removed.includes(row.type)) return [];
  if (row.contextual !== 'nodeType' || !Array.isArray(row.order)) return [row];
  const order = row.order.filter(
    (type) => typeof type !== 'string' || !removed.includes(type),
  );
  if (order.length === 0 || (after !== undefined && after.length <= 1)) {
    return [];
  }
  return order.length === row.order.length ? [row] : [{ ...row, order }];
};

/**
 * Highlight entries or sort rules once the node types in `removed` are no longer
 * among the types that they are about and the types left are `after`, or
 * `undefined` when nothing changes. The editors use it when a researcher
 * changes the node types of a stage or a prompt, and the deletion of a node type
 * uses it for every stage.
 */
export const fitRowsToNodeTypes = (
  rows: unknown,
  removed: readonly string[],
  after?: readonly string[],
): unknown[] | undefined => {
  if (!Array.isArray(rows)) return undefined;
  const kept = rows.flatMap((row) => fitRow(row, removed, after));
  return isEqual(kept, rows) ? undefined : kept;
};
