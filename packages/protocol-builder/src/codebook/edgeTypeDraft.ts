import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type { Codebook } from '@codaco/protocol-validation';
import {
  collapseUndirectedEndpointRules,
  type edgeTypeAllowsAnyPair,
} from '@codaco/protocol-validation/edge-type-rules';

import type { CodebookEntityDraft } from './editing.ts';

/**
 * One allowed connection of an edge type as the editor holds it: a node type
 * at each end, either still unchosen (an empty string) while the row is new.
 */
export type ConnectionRow = Readonly<{
  sourceType: string;
  targetType: string;
}>;

/** The draft keys an edge type's direction and allowed connections are kept in. */
export const EDGE_TYPE_RULE_KEYS = ['directed', 'endpointRules'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whether the edge type a draft or section describes is directed. */
export const isDirectedDraft = (draft: Readonly<SectionDoc>): boolean =>
  draft.directed === true;

/** The allowed connections a draft or section lists, in its order. */
export const connectionRows = (draft: Readonly<SectionDoc>): ConnectionRow[] =>
  Array.isArray(draft.endpointRules)
    ? draft.endpointRules.flatMap((rule: unknown) =>
        isRecord(rule) &&
        typeof rule.sourceType === 'string' &&
        typeof rule.targetType === 'string'
          ? [{ sourceType: rule.sourceType, targetType: rule.targetType }]
          : [],
      )
    : [];

/** The draft listing `rows` as its allowed connections; none removes the key. */
export const withConnectionRows = (
  draft: CodebookEntityDraft,
  rows: readonly ConnectionRow[],
): CodebookEntityDraft => {
  const { endpointRules: _replaced, ...rest } = structuredClone(draft);
  return rows.length === 0
    ? rest
    : { ...rest, endpointRules: rows.map((row) => ({ ...row })) };
};

/**
 * The draft made directed or undirected, with how many allowed connections
 * that merged: an undirected edge type lists each pair of node types once, so
 * a connection naming the same two types as an earlier one, in either order,
 * is dropped and the earlier one kept.
 */
export const withDirection = (
  draft: CodebookEntityDraft,
  directed: boolean,
): Readonly<{ draft: CodebookEntityDraft; merged: number }> => {
  const { directed: _replaced, ...rest } = structuredClone(draft);
  if (directed) return { draft: { ...rest, directed: true }, merged: 0 };
  // Only complete rows can name the same two node types; a row with a node
  // type still to choose stays where it is, for the researcher to finish.
  const rows = connectionRows(rest);
  const complete = rows.filter(
    (row) => row.sourceType !== '' && row.targetType !== '',
  );
  const kept = new Set(collapseUndirectedEndpointRules(complete));
  return {
    draft: withConnectionRows(
      rest,
      rows.filter(
        (row) =>
          row.sourceType === '' || row.targetType === '' || kept.has(row),
      ),
    ),
    merged: complete.length - kept.size,
  };
};

const pairKey = (row: ConnectionRow, directed: boolean): string =>
  (directed
    ? [row.sourceType, row.targetType]
    : [row.sourceType, row.targetType].toSorted()
  ).join('\u0000');

/**
 * The rows that repeat an earlier row, by position. For an undirected type a
 * row naming the same two node types the other way round is a repeat too.
 */
export const repeatedConnectionRows = (
  rows: readonly ConnectionRow[],
  directed: boolean,
): ReadonlySet<number> => {
  const seen = new Set<string>();
  const repeated = new Set<number>();
  rows.forEach((row, index) => {
    if (row.sourceType === '' || row.targetType === '') return;
    const key = pairKey(row, directed);
    if (seen.has(key)) repeated.add(index);
    else seen.add(key);
  });
  return repeated;
};

/** The rows with a node type still to choose at one end or both. */
export const incompleteConnectionRows = (
  rows: readonly ConnectionRow[],
): ReadonlySet<number> =>
  new Set(
    rows.flatMap((row, index) =>
      row.sourceType === '' || row.targetType === '' ? [index] : [],
    ),
  );

type RulesCodebook = Parameters<typeof collapseUndirectedEndpointRules>[0];
/** The parts of a codebook the edge type rules read. */
export type EdgeRulesCodebook = Parameters<typeof edgeTypeAllowsAnyPair>[0];

/**
 * The parts of `codebook` the edge type rules read, with the edge type
 * `edgeTypeId` as `document` describes it.
 */
export const rulesCodebookWith = (
  codebook: Readonly<Codebook>,
  edgeTypeId: string,
  document: Readonly<SectionDoc>,
): EdgeRulesCodebook => {
  const rules: RulesCodebook = connectionRows(document);
  return {
    ...(codebook.node === undefined ? {} : { node: codebook.node }),
    edge: {
      ...codebook.edge,
      [edgeTypeId]: {
        ...(isDirectedDraft(document) ? { directed: true } : {}),
        ...(rules.length === 0 ? {} : { endpointRules: rules }),
      },
    },
  };
};
