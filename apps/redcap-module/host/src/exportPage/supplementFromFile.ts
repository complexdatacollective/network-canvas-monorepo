/*
 * What the network file adds to a network that is rebuilt from the record's
 * REDCap fields.
 */
import type { InterviewExportInput } from '@codaco/network-exporters/input';
import { isStoredEncrypted } from '@codaco/network-query/label-reading';

import type { RedcapPlan } from '../redcap/perTypeInstruments';
import type { RebuiltNetwork } from '../redcap/rowsToNetwork';
import type { ExportedCodebook } from './withheldAttributes';

/** `items` in the order of `ref`; items that `ref` does not contain go last. */
function order<T extends { _uid: string }>(
  items: T[],
  ref: readonly { _uid: string }[],
): T[] {
  const pos = new Map(ref.map((r, i) => [r._uid, i]));
  return items
    .map((x, i) => ({ x, k: pos.get(x._uid) ?? ref.length + i }))
    .toSorted((a, b) => a.k - b.k)
    .map(({ x }) => x);
}

type RebuiltEntity = Pick<
  RebuiltNetwork['nodes'][number],
  'attributes' | '_secureAttributes'
>;
type Variables = Readonly<Record<string, { encrypted?: boolean }>>;

/**
 * The "fields" source with the network file at hand: the fields stay the
 * authority for every codebook variable and for which nodes and edges exist;
 * the file adds what REDCap fields do not contain: attributes that are not in
 * the codebook (data from external rosters), encrypted answers, and the order
 * of nodes and edges across types (the exporter numbers nodes in network
 * order).
 *
 * The module writes the field of an encrypted answer blank, so the blank does
 * not mean that the question was not answered. A value that a researcher has
 * entered in the field since takes the place of the encrypted answer.
 */
export function supplementFromFile(
  rebuilt: RebuiltNetwork,
  file: InterviewExportInput['network'],
  plan: RedcapPlan,
  codebook: ExportedCodebook,
): RebuiltNetwork {
  const declared = new Map<string, Set<string>>();
  for (const e of plan.entities)
    declared.set(
      e.typeId ?? 'ego',
      new Set(e.variables.map((v) => v.variableId)),
    );
  const extra = <E extends RebuiltEntity>(
    e: E,
    from:
      | { attributes: unknown; _secureAttributes?: Record<string, unknown> }
      | undefined,
    type: string,
    variables: Variables | undefined,
  ): E => {
    if (
      !from ||
      typeof from.attributes !== 'object' ||
      from.attributes === null
    )
      return e;
    const known = declared.get(type) ?? new Set<string>();
    // In the file's order (GraphML writes <data> in attribute order): codebook
    // variables take the fields' value, other attributes and encrypted answers
    // the file's.
    const attributes: Record<string, unknown> = {};
    const secure: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(from.attributes)) {
      const meta = from._secureAttributes?.[k];
      if (k in e.attributes) attributes[k] = e.attributes[k];
      else if (!known.has(k) || isStoredEncrypted(v, variables?.[k], meta)) {
        attributes[k] = v;
        if (meta !== undefined) secure[k] = meta;
      }
    }
    for (const [k, v] of Object.entries(e.attributes))
      if (!(k in attributes)) attributes[k] = v;
    return {
      ...e,
      attributes,
      ...(Object.keys(secure).length > 0 && { _secureAttributes: secure }),
    };
  };
  const fileNodes = new Map(file.nodes.map((n) => [n._uid, n]));
  const fileEdges = new Map(file.edges.map((n) => [n._uid, n]));
  return {
    ego: extra(
      rebuilt.ego,
      file.ego?._uid === rebuilt.ego._uid ? file.ego : undefined,
      'ego',
      codebook.ego?.variables,
    ),
    nodes: order(
      rebuilt.nodes.map((n) =>
        extra(
          n,
          fileNodes.get(n._uid),
          n.type,
          codebook.node?.[n.type]?.variables,
        ),
      ),
      file.nodes,
    ),
    edges: order(
      rebuilt.edges.map((n) =>
        extra(
          n,
          fileEdges.get(n._uid),
          n.type,
          codebook.edge?.[n.type]?.variables,
        ),
      ),
      file.edges,
    ),
  };
}
