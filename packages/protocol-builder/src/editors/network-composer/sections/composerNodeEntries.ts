import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import { rowsOf, type RowValues } from '../../../form/rowDialog.tsx';
import { asNestedText, asText } from '../../../sections/canvas/rowValues.ts';
import { draftSubjectNodeTypes } from '../../../sections/useStageSubject.ts';

/**
 * The node type one entry adds, however tolerantly it arrived. The entry's
 * dialog holds the subject as the node type picker spells one, listing its
 * type in `types`, and the stage holds it as the schema does, in `type`.
 */
export const nodeEntryType = (entry: RowValues): string | undefined => {
  const listed = draftSubjectNodeTypes(entry.subject);
  if (listed !== undefined) return listed.length === 1 ? listed[0] : undefined;
  return asNestedText(entry.subject, 'type');
};

/** The entry as its dialog edits it: its subject spelled as the picker's. */
export const nodeEntryForDialog = (entry: RowValues): RowValues => {
  const type = asNestedText(entry.subject, 'type');
  return type === undefined
    ? entry
    : { ...entry, subject: { entity: 'node', types: [type] } };
};

/** The entry as the stage holds it: its subject naming one node type. */
export const nodeEntryForStage = (entry: RowValues): RowValues => {
  const type = nodeEntryType(entry);
  return type === undefined
    ? entry
    : { ...entry, subject: { entity: 'node', type } };
};

/** The questions an entry's form asks, read as tolerantly as the entry. */
export const nodeEntryFields = (entry: RowValues): RowValues[] => {
  const form = entry.form;
  if (typeof form !== 'object' || form === null) return [];
  return rowsOf(Reflect.get(form, 'fields'));
};

/**
 * The attributes an entry collects through the codebook's rules: its quick
 * add and its form's fields.
 */
export const nodeEntryValidatedVariables = (entry: RowValues): string[] => {
  const quickAdd = asText(entry.quickAdd);
  return [
    ...(quickAdd === undefined ? [] : [quickAdd]),
    ...nodeEntryFields(entry).flatMap((field) => {
      const variable = asText(field.variable);
      return variable === undefined ? [] : [variable];
    }),
  ];
};

/**
 * The entries with the one adding `type` changed by `change`. Addressed by
 * the node type, which the schema keeps unique among the entries.
 */
export const withNodeEntry = (
  entries: readonly RowValues[],
  type: string,
  change: (entry: RowValues) => RowValues,
): RowValues[] =>
  entries.map((entry) =>
    nodeEntryType(entry) === type ? change(entry) : entry,
  );

/**
 * The entry with its form's fields replaced, or with the form removed when it
 * asks nothing: a form with no fields is spelled by the key not being there.
 */
export const withNodeEntryFields = (
  entry: RowValues,
  fields: readonly RowValues[],
): RowValues => {
  if (fields.length === 0) {
    const { form: _form, ...rest } = entry;
    return rest;
  }
  const held = entry.form;
  const form = typeof held === 'object' && held !== null ? held : {};
  return { ...entry, form: { ...form, fields: [...fields] } };
};

/**
 * The edge types among a Composer's connection entries that no pair of
 * `nodeTypes` may join, in entry order. Empty while the stage adds no node
 * type, because then nothing can be judged yet.
 */
export const connectionsWithoutPair = (
  codebook: Parameters<typeof edgeTypeAllowsAnyPair>[0],
  edges: unknown,
  nodeTypes: readonly string[],
): string[] => {
  if (nodeTypes.length === 0) return [];
  return rowsOf(edges).flatMap((edge) => {
    const type = asNestedText(edge.subject, 'type');
    return type !== undefined &&
      !edgeTypeAllowsAnyPair(codebook, type, nodeTypes)
      ? [type]
      : [];
  });
};
