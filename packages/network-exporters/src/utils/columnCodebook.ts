import {
  type ExportedAttribute,
  exportedAttributes,
  type ExportedAttributesScope,
} from '@codaco/protocol-validation/exported-attributes';

import type { ExportCodebook } from '../input';

/** The attributes that columns are made from, by id, in column order. */
export type ColumnAttributes = Readonly<Record<string, ExportedAttribute>>;

type ColumnType = Readonly<{ name: string; variables: ColumnAttributes }>;

/**
 * A codebook as the formatters make columns from it: with the attributes of
 * each entity, its dynamic attributes too, and the interview's dynamic
 * attributes among the participant's.
 *
 * Nothing reads a value with it. A node's Label and the values of dynamic
 * attributes are read with the protocol's own codebook: here Find attribute
 * would find a dynamic attribute by its name.
 */
export type ColumnCodebook = Readonly<{
  ego?: Readonly<{ variables: ColumnAttributes }>;
  node: Readonly<Record<string, ColumnType>>;
  edge: Readonly<Record<string, ColumnType>>;
}>;

const attributesIn = (
  codebook: ExportCodebook,
  scope: ExportedAttributesScope,
): ColumnAttributes =>
  Object.fromEntries(
    exportedAttributes(codebook, scope).map((attribute) => [
      attribute.id,
      attribute,
    ]),
  );

const typesOf = (
  codebook: ExportCodebook,
  entity: 'node' | 'edge',
): Readonly<Record<string, ColumnType>> =>
  Object.fromEntries(
    Object.entries(codebook[entity] ?? {}).map(([type, { name }]) => [
      type,
      { name, variables: attributesIn(codebook, { entity, type }) },
    ]),
  );

const derived = new WeakMap<ExportCodebook, ColumnCodebook>();

/**
 * The codebook that the columns of an export are made from. There is one for
 * each codebook object, because GraphML looks the ids of its keys up by an
 * attribute's record.
 */
export const columnCodebook = (codebook: ExportCodebook): ColumnCodebook => {
  const known = derived.get(codebook);
  if (known !== undefined) return known;
  const columns: ColumnCodebook = {
    ...((codebook.ego !== undefined || codebook.interview !== undefined) && {
      ego: { variables: attributesIn(codebook, { entity: 'ego' }) },
    }),
    node: typesOf(codebook, 'node'),
    edge: typesOf(codebook, 'edge'),
  };
  derived.set(codebook, columns);
  return columns;
};
