/*
 * What an export leaves out of the codebook because REDCap withholds it from
 * the user, or because REDCap's fields do not contain it (encrypted answers):
 * attributes, and the dynamic attributes that would be worked out without
 * them. A dynamic attribute that reads an answer which was not sent to
 * the browser would have a wrong value ("has a phone number" would be false),
 * so it has no column, as the attribute itself has none.
 *
 * A node type's Label, which GraphML writes as the label of each node, shows
 * nothing in place of such a value.
 */
import type { ProtocolExportInput } from '@codaco/network-exporters/input';
import {
  type DefinitionRead,
  definitionReads,
  dynamicAttributesReading,
  labelRef,
  type MessageNode,
  messageStructure,
  printMessageStructure,
  readsReachedFrom,
} from '@codaco/protocol-validation';

import type { EntityPlan } from '../redcap/perTypeInstruments';
import type { RebuiltNetwork } from '../redcap/rowsToNetwork';

export type ExportedCodebook = ProtocolExportInput['codebook'];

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

/**
 * `nodes` without the values for which `isWithheld` is true, and without the
 * conditional text that is chosen by one: which of its cases applies is not
 * known, so none of them is shown.
 */
const withoutValues = (
  nodes: readonly MessageNode[],
  isWithheld: (name: string) => boolean,
): MessageNode[] =>
  nodes.flatMap((node): MessageNode[] => {
    if (node.kind === 'argument') return isWithheld(node.name) ? [] : [node];
    if (node.kind !== 'switch') return [node];
    if (isWithheld(node.argument)) return [];
    return [
      {
        ...node,
        versions: node.versions.map((version) => ({
          key: version.key,
          nodes: withoutValues(version.nodes, isWithheld),
        })),
      },
    ];
  });

/**
 * Takes out of each Label in `codebook` the values that make a read for which
 * `reads` is true, directly or through others.
 *
 * It is judged in the codebook from which the attributes and dynamic
 * attributes have already been left out, so Find attribute looks among the
 * attributes that are exported. The starting Label then shows what it finds
 * there, or the number of the node, in place of a name that is withheld.
 */
function removeFromLabels(
  codebook: ExportedCodebook,
  reads: (read: DefinitionRead) => boolean,
): void {
  for (const [type, definition] of Object.entries(codebook.node ?? {})) {
    // Only a schema 8 codebook has a type without a Label.
    if (definition.label === undefined) continue;
    const isWithheld = (name: string) => {
      const showing = {
        ...codebook,
        node: {
          ...codebook.node,
          [type]: { ...definition, label: { en: `{${name}}` } },
        },
      };
      return readsReachedFrom(
        showing,
        definitionReads(showing, labelRef(type)),
      ).some(reads);
    };
    definition.label = Object.fromEntries(
      Object.entries(definition.label).map(([locale, message]) => {
        const structure = messageStructure(message);
        return [
          locale,
          'nodes' in structure
            ? printMessageStructure(withoutValues(structure.nodes, isWithheld))
            : message,
        ];
      }),
    );
  }
}

/** `codebook` without each dynamic attribute that makes a read for which `reads` is true. */
function withoutDynamicAttributesReading(
  codebook: ExportedCodebook,
  reads: (read: DefinitionRead) => boolean,
): CodebookWithout & { ids: ReadonlySet<string> } {
  const without = structuredClone(codebook);
  const withheld: string[] = [];
  const ids = new Set<string>();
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
    ids.add(id);
    withheld.push(`${definition.name}.${name}`);
  }
  return { codebook: without, withheld, ids };
}

/**
 * Whether a read is of one of the dynamic attributes `ids`. A rule names one
 * that is no longer in the codebook as it names an attribute.
 */
const readsOneOf = (read: DefinitionRead, ids: ReadonlySet<string>): boolean =>
  (read.kind === 'attribute' && ids.has(read.id)) ||
  (read.kind === 'definition' &&
    read.ref.kind === 'dynamicAttribute' &&
    ids.has(read.ref.id));

/** An attribute that an export leaves out, or whose answers it does not have. */
type AttributeWithout = Readonly<{
  entity: EntityPlan['entity'];
  typeId?: string;
  variableId: string;
  variableName: string;
}>;

/**
 * `codebook` without `attributes`, without the dynamic attributes that make a
 * read for which `reads` is true, and with Labels that show none of these
 * values.
 */
function withoutAttributes(
  codebook: ExportedCodebook,
  attributes: readonly AttributeWithout[],
  reads: (read: DefinitionRead) => boolean,
): { codebook: ExportedCodebook; names: string[]; dynamicNames: string[] } {
  // Judged before any attribute is deleted, so that Find attribute is judged
  // by every attribute that it could find.
  const {
    codebook: without,
    withheld: dynamicNames,
    ids,
  } = withoutDynamicAttributesReading(codebook, reads);
  const names = attributes.flatMap(
    ({ entity, typeId, variableId, variableName }) => {
      const definition = ownerIn(without, entity, typeId);
      if (definition?.variables === undefined) return [];
      delete definition.variables[variableId];
      return [`${definition.name}.${variableName}`];
    },
  );
  removeFromLabels(without, (read) => reads(read) || readsOneOf(read, ids));
  return { codebook: without, names, dynamicNames };
}

/**
 * `codebook` without the attributes whose fields REDCap withholds from the
 * user, as REDCap's own export leaves them out, and without the dynamic
 * attributes that read one of them, directly or through others. The Labels of
 * its node types no longer show any of these values.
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
  const {
    codebook: without,
    names,
    dynamicNames,
  } = withoutAttributes(codebook, attributes, reads);
  return { codebook: without, withheld: [...names, ...dynamicNames] };
}

/** The encrypted attributes of `codebook`. Only a node type can have them. */
const encryptedAttributes = (codebook: ExportedCodebook) =>
  Object.entries(codebook.node ?? {}).flatMap(([typeId, { variables }]) =>
    Object.entries(variables ?? {})
      .filter(([, { encrypted }]) => encrypted === true)
      .map(([variableId, { name }]) => ({
        entity: 'node' as const,
        typeId,
        variableId,
        variableName: name,
      })),
  );

/**
 * Whether a network that is rebuilt from REDCap fields, without the network
 * file, may lack an encrypted answer: a node has no value for an encrypted
 * attribute. The module writes the field of an encrypted answer blank, as the
 * field of a question that was not answered is.
 */
export const mayLackEncryptedAnswers = (
  { nodes }: Pick<RebuiltNetwork, 'nodes'>,
  codebook: ExportedCodebook,
): boolean => {
  const attributes = encryptedAttributes(codebook);
  return nodes.some((node) =>
    attributes.some(
      ({ typeId, variableId }) =>
        typeId === node.type && node.attributes[variableId] === undefined,
    ),
  );
};

/**
 * `codebook` without the dynamic attributes that read an encrypted answer,
 * including those that only test whether there is one, and with Labels that
 * show none of these values. For an export that may lack encrypted answers
 * (`mayLackEncryptedAnswers`). The encrypted attributes themselves are kept,
 * with the values that REDCap's fields contain; `blank` names them.
 */
export function withoutEncryptedAnswers(
  codebook: ExportedCodebook,
): CodebookWithout & { blank: string[] } {
  const attributes = encryptedAttributes(codebook);
  const ids = new Set(attributes.map(({ variableId }) => variableId));
  // Find attribute passes over an attribute without a value, so each Label is
  // judged as if the encrypted attributes were not in the codebook.
  const {
    codebook: without,
    names,
    dynamicNames,
  } = withoutAttributes(
    codebook,
    attributes,
    (read) => read.kind === 'attribute' && ids.has(read.id),
  );
  for (const [type, definition] of Object.entries(without.node ?? {})) {
    definition.variables = structuredClone(codebook.node?.[type]?.variables);
  }
  return { codebook: without, withheld: dynamicNames, blank: names };
}

/**
 * Whether the date of an interview, which is what Today's date is in its
 * export, is not known: its start date is missing, or it is finished and its
 * finish date is missing. An unfinished interview has its start date.
 *
 * `status` is that of the interview (nc_status), in which 2 is "Finished".
 * Where REDCap withholds that too, the finish date is taken to be withheld if
 * its field is.
 */
export const interviewDateWithheld = ({
  started,
  finished,
  status,
  removedFields,
}: {
  started: string | undefined;
  finished: string | undefined;
  status: string | undefined;
  removedFields: readonly string[];
}): boolean =>
  !started ||
  (!finished &&
    (status ? status === '2' : removedFields.includes('nc_finished')));

const readsToday = ({ kind }: DefinitionRead) => kind === 'today';

/**
 * `codebook` without the dynamic attributes that read today's date, which in
 * an export is the date of the interview, and with Labels that do not show
 * it. For an export in which REDCap withholds that date from the user: they
 * would be worked out from the stand-in date that the exporter is given.
 */
export function withoutTodaysDate(codebook: ExportedCodebook): CodebookWithout {
  const {
    codebook: without,
    withheld,
    ids,
  } = withoutDynamicAttributesReading(codebook, readsToday);
  removeFromLabels(
    without,
    (read) => readsToday(read) || readsOneOf(read, ids),
  );
  return { codebook: without, withheld };
}
