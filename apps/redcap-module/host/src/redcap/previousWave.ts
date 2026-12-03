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
 * - Text variables (names) are carried into the same variables, so the
 *   person keeps their name.
 * - Every other variable is offered as a roster column, `previous_<name>`,
 *   which a stage can show on the card. It is not a codebook variable, so the
 *   question is asked again and the new answer is stored for this wave; the
 *   column is kept with the node in the network file.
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
  subject?: { entity?: string; type?: string };
  panels?: readonly { dataSource?: string }[];
};

/** The node types of the stages that use this resource as their roster. */
export function rosterNodeTypes(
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
    if (uses && stage.subject?.entity === 'node' && stage.subject.type)
      types.add(stage.subject.type);
  }
  return [...types];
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
