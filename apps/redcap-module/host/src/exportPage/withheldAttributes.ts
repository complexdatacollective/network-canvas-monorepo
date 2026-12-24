/*
 * What an export leaves out of the codebook because REDCap withholds it from
 * the user: attributes, and the dynamic attributes that would be worked out
 * without them. A dynamic attribute that reads an answer which was not sent to
 * the browser would have a wrong value ("has a phone number" would be false),
 * so it has no column, as the attribute itself has none.
 */
import type { ProtocolExportInput } from '@codaco/network-exporters/input';
import {
  type DefinitionRead,
  dynamicAttributesReading,
} from '@codaco/protocol-validation';

import type { EntityPlan } from '../redcap/perTypeInstruments';

type ExportedCodebook = ProtocolExportInput['codebook'];

/** A codebook, with the names of what was left out of it. */
type CodebookWithout = {
  codebook: ExportedCodebook;
  withheld: string[];
};

/** The attributes and dynamic attributes of the owner of `entity` and `type`. */
const ownerIn = (
  codebook: ExportedCodebook,
  entity: 'ego' | 'node' | 'edge' | 'interview',
  type: string | undefined,
) => {
  if (entity === 'interview') {
    return { name: 'Interview', ...codebook.interview, variables: undefined };
  }
  if (entity === 'ego') return { name: 'Ego', ...codebook.ego };
  return type === undefined ? undefined : codebook[entity]?.[type];
};

/** `codebook` without each dynamic attribute that makes a read for which `reads` is true. */
function withoutDynamicAttributesReading(
  codebook: ExportedCodebook,
  reads: (read: DefinitionRead) => boolean,
): CodebookWithout {
  const without = structuredClone(codebook);
  const withheld: string[] = [];
  // Found in the codebook that is given, not in the copy that they are
  // deleted from, so that the ones that read others are found too.
  for (const { owner, id, name } of dynamicAttributesReading(codebook, reads)) {
    const definition = ownerIn(
      without,
      owner.entity,
      'type' in owner ? owner.type : undefined,
    );
    if (definition?.dynamicAttributes === undefined) continue;
    delete definition.dynamicAttributes[id];
    withheld.push(`${definition.name}.${name}`);
  }
  return { codebook: without, withheld };
}

/**
 * `codebook` without the attributes whose fields REDCap withholds from the
 * user, as REDCap's own export leaves them out, and without the dynamic
 * attributes that read one of them, directly or through others.
 *
 * A user with no access to the instrument of a node or edge type is sent none
 * of its nodes or edges, so the dynamic attributes that count or number those
 * nodes, or that ask about edges which are not sent, are left out too.
 * `entities` is the plan of the protocol's instruments.
 */
export function withoutWithheldAttributes(
  codebook: ExportedCodebook,
  entities: readonly EntityPlan[],
  {
    removedFields,
    withheldInstruments,
  }: {
    removedFields: readonly string[];
    /** The instruments to which the user has no access. */
    withheldInstruments: readonly string[];
  },
): CodebookWithout {
  const removed = new Set(removedFields);
  const attributes = entities.flatMap(({ entity, typeId, variables }) =>
    variables
      .filter(
        ({ field, fieldY }) =>
          removed.has(field) || (fieldY !== undefined && removed.has(fieldY)),
      )
      .map(({ variableId, variableName }) => ({
        entity,
        typeId,
        variableId,
        variableName,
      })),
  );
  const withheldTypes = (entity: 'node' | 'edge') =>
    new Set(
      entities
        .filter(
          (each) =>
            each.entity === entity &&
            withheldInstruments.includes(each.instrument),
        )
        .map(({ typeId }) => typeId),
    );
  const nodeTypes = withheldTypes('node');
  const edgeTypes = withheldTypes('edge');

  const reads = (read: DefinitionRead): boolean => {
    switch (read.kind) {
      // No two attributes of a codebook have the same id.
      case 'attribute':
        return attributes.some(({ variableId }) => variableId === read.id);
      case 'nodeCount':
      case 'nodeNumber':
        return nodeTypes.has(read.type);
      // An edge of any type is left out where the node at either end of it is,
      // so a node type that is withheld can change which edges a node has. An
      // edge type that is withheld changes only the reads of its own edges and
      // those of edges of every type.
      case 'edges':
        return (
          nodeTypes.size > 0 ||
          (read.type === undefined
            ? edgeTypes.size > 0
            : edgeTypes.has(read.type))
        );
      case 'definition':
      case 'today':
        return false;
      default: {
        const unhandled: never = read;
        throw new Error('Unhandled read of a definition', { cause: unhandled });
      }
    }
  };
  // Judged before any attribute is deleted, so that Find attribute is judged
  // by every attribute that it could find.
  const { codebook: without, withheld } = withoutDynamicAttributesReading(
    codebook,
    reads,
  );
  const names = attributes.flatMap(
    ({ entity, typeId, variableId, variableName }) => {
      const definition = ownerIn(without, entity, typeId);
      if (definition?.variables === undefined) return [];
      delete definition.variables[variableId];
      return [`${definition.name}.${variableName}`];
    },
  );
  return { codebook: without, withheld: [...names, ...withheld] };
}

/**
 * `codebook` without the dynamic attributes that read today's date, which in
 * an export is the date of the interview. For an export in which REDCap
 * withholds that date from the user: they would be worked out from the
 * stand-in date that the exporter is given.
 */
export const withoutTodaysDate = (
  codebook: ExportedCodebook,
): CodebookWithout =>
  withoutDynamicAttributesReading(codebook, ({ kind }) => kind === 'today');
