import type { RedcapPlan } from './perTypeInstruments';
/*
 * Longitudinal studies (prototype): the people named in the previous wave,
 * offered to the next wave's interview as a roster.
 *
 * The protocol declares an ordinary `network` resource whose file name starts
 * with `nc-previous-wave` (a placeholder file, `{"nodes": []}`), and uses it
 * as the data source of a roster stage or a name generator panel. In REDCap
 * the host does not serve that file: it answers the request for it with the
 * nodes of the stage's node type, rebuilt from the record's fields in the
 * previous wave (rowsToNetwork, the export page's code), so corrections made
 * in REDCap are included.
 *
 * - Each node keeps its `_uid`, so a person who is added again in this wave
 *   has the same Network Canvas ID in both waves. (The runtime gives roster
 *   rows a hashed ID; the prototype's build patches it to keep the ID of a
 *   row that names its node type in PREVIOUS_WAVE_ROW, when the roster is
 *   read for that type: host/rosterIds.ts.)
 * - Text variables (names) are carried in a column named by the variable's
 *   ID, which the stage maps to the same variable (`columnMapping`), so the
 *   person keeps their name.
 * - Every other variable is offered as a roster column, `previous_<name>`.
 *   A stage that maps it to an attribute of its own can show it on the card.
 *   That attribute is not the variable the question stores, so the question
 *   is asked again and the new answer is stored for this wave. A column that
 *   the stage does not map is not stored.
 */
import type { RebuiltNetwork } from './rowsToNetwork';

const PREVIOUS_WAVE_PREFIX = 'nc-previous-wave';

/**
 * The property of a previous-wave roster row that names the row's node type.
 * Only such a row keeps its `_uid` (host/rosterIds.ts); the runtime does not
 * copy the property into the node.
 */
export const PREVIOUS_WAVE_ROW = '_ncPreviousWaveType';

type AssetLike = { assetId: string; type: string; source?: string };

export function isPreviousWaveAsset(asset: AssetLike | undefined): boolean {
  return (
    !!asset &&
    asset.type === 'network' &&
    typeof asset.source === 'string' &&
    asset.source.startsWith(PREVIOUS_WAVE_PREFIX)
  );
}

type StageLike = {
  type?: string;
  dataSource?: string;
  subject?: { entity?: string; types?: readonly string[] };
  panels?: readonly { dataSource?: string }[];
};

/**
 * The node type whose rows a stage's data file lists: the stage's one node
 * type. A stage that lists rows from a data file has one node type.
 */
function rosterNodeType(stage: StageLike): string | undefined {
  const types = stage.subject?.entity === 'node' ? stage.subject.types : [];
  return types?.length === 1 ? types[0] : undefined;
}

/** The node types of the stages that use this resource as their roster. */
function rosterNodeTypes(
  stages: readonly unknown[],
  assetId: string,
): string[] {
  const types = new Set<string>();
  for (const raw of stages) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stages are read structurally; every field is checked before use
    const stage = raw as StageLike;
    const uses =
      stage.dataSource === assetId ||
      (stage.panels ?? []).some((p) => p.dataSource === assetId);
    const type = rosterNodeType(stage);
    if (uses && type) types.add(type);
  }
  return [...types];
}

/**
 * The protocol, with a copy of a previous-wave resource for each node type
 * whose stages use it, when stages of several node types use the same one.
 * The host answers a request for a resource with the nodes of one node type,
 * and the request names only the resource: with one copy for each type,
 * each stage's request is answered with the nodes of its own type. A
 * resource that only one node type uses is left as it is. The copies have
 * the original's file, so they are previous-wave resources too.
 */
export function perTypePreviousWaveRosters<
  P extends { stages: readonly StageLike[]; assets: readonly AssetLike[] },
>(protocol: P): P {
  const copies = new Map<string, Map<string, string>>();
  for (const asset of protocol.assets) {
    if (!isPreviousWaveAsset(asset)) continue;
    const types = rosterNodeTypes(protocol.stages, asset.assetId);
    if (types.length < 2) continue;
    copies.set(
      asset.assetId,
      new Map(types.map((t) => [t, `${asset.assetId}--${t}`])),
    );
  }
  if (copies.size === 0) return protocol;
  const copyFor = (assetId: string | undefined, type: string | undefined) =>
    (assetId !== undefined &&
      type !== undefined &&
      copies.get(assetId)?.get(type)) ||
    assetId;
  return {
    ...protocol,
    stages: protocol.stages.map((stage) => {
      const type = rosterNodeType(stage);
      if (type === undefined) return stage;
      return {
        ...stage,
        ...(stage.dataSource !== undefined && {
          dataSource: copyFor(stage.dataSource, type),
        }),
        ...(stage.panels && {
          panels: stage.panels.map((panel) => ({
            ...panel,
            ...(panel.dataSource !== undefined && {
              dataSource: copyFor(panel.dataSource, type),
            }),
          })),
        }),
      };
    }),
    assets: protocol.assets.flatMap((asset) => {
      const byType = copies.get(asset.assetId);
      return byType
        ? [...byType.values()].map((assetId) => ({ ...asset, assetId }))
        : [asset];
    }),
  };
}

function display(
  plan: RedcapPlan,
  typeId: string,
  variableId: string,
  value: unknown,
): unknown {
  const v = plan.entities
    .find((e) => e.entity === 'node' && e.typeId === typeId)
    ?.variables.find((x) => x.variableId === variableId);
  if (!v) return value;
  const label = (code: unknown) =>
    v.choices?.find((c) => c.value === code)?.label ?? String(code);
  if (Array.isArray(value)) return value.map(label).join(', ');
  if (v.choices && value !== undefined) return label(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

/** The roster file (Network Canvas's JSON network format) for one node type. */
export function previousWaveRoster(
  plan: RedcapPlan,
  network: RebuiltNetwork | null,
  typeId: string,
): {
  nodes: {
    _uid: string;
    [PREVIOUS_WAVE_ROW]: string;
    attributes: Record<string, unknown>;
  }[];
} {
  if (!network) return { nodes: [] };
  const entity = plan.entities.find(
    (e) => e.entity === 'node' && e.typeId === typeId,
  );
  const textVariables = new Set(
    entity?.variables
      .filter((v) => v.ncType === 'text')
      .map((v) => v.variableId),
  );
  const names = new Map(
    entity?.variables.map((v) => [v.variableId, v.variableName]),
  );
  return {
    nodes: network.nodes
      .filter((n) => n.type === typeId)
      .map((n) => {
        const attributes: Record<string, unknown> = {};
        for (const [id, value] of Object.entries(n.attributes)) {
          if (value === undefined || value === null) continue;
          if (textVariables.has(id)) attributes[id] = value;
          else
            attributes[`previous_${names.get(id) ?? id}`] = display(
              plan,
              typeId,
              id,
              value,
            );
        }
        return { _uid: n._uid, [PREVIOUS_WAVE_ROW]: typeId, attributes };
      }),
  };
}

/**
 * The host's answer to a request for a previous-wave resource: the roster of
 * the node type whose stages use it. With perTypePreviousWaveRosters, that
 * is one node type for each resource.
 */
export function previousWaveRosterFor(
  stages: readonly unknown[],
  assetId: string,
  plan: RedcapPlan | null,
  network: RebuiltNetwork | null,
): ReturnType<typeof previousWaveRoster> {
  const [typeId] = rosterNodeTypes(stages, assetId);
  return typeId && plan
    ? previousWaveRoster(plan, network, typeId)
    : { nodes: [] };
}
