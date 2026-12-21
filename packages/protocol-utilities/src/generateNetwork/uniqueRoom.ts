import type { Stage } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcEdge,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import {
  nodeCountFor,
  type NodeCounts,
  stageAddsHolders,
  stageAsksMadeUpPeople,
} from './constraints/entityCounts.ts';
import type { UniqueSpace } from './constraints/feasibility.ts';
import { edgeAskersByType } from './constraints/stageWrites.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';

/**
 * How many more people or edges of a type the stage that is running may add
 * before a `unique` answer that they must give runs out of values.
 *
 * Feasibility counts each stage at the fewest people that it must add
 * (`requiredEntityCounts`), and refuses a protocol only where those people
 * need more values than a `unique` answer has (`UniqueSpace`). The generator
 * may add more people than that, but not so many that a person whom a form
 * must ask the answer is left without a value of their own. So a stage adds
 * no more people than the values left: the values of the answer, less those
 * that the people already in the network hold or must be given, and less those
 * that the people whom later stages must add need. The stage still adds the
 * people that it requires (`createNodesForStage`). The people whom a later
 * stage requires are counted as if that stage runs, even where feasibility
 * reads it as a stage that skip logic may skip (`readFeasibility`).
 *
 * On a Name Generator with a data file's panel, a person from the panel is
 * asked nothing, so only the people whom the generator makes up are limited.
 * Where the prompt fixes the answer (`PromptPin`), the generator makes up at
 * most one person, and none once someone has the prompt's value.
 *
 * Edges are read the same way, except that no stage requires an edge, so no
 * value is kept for an edge still to come.
 *
 * Only the answers that the interview checks on every route are read: those
 * of a `required` variable that a form always shows (`readFeasibility`). An
 * answer that a participant may leave blank needs no value.
 */
export type UniqueRoom = Readonly<{
  /**
   * How many more people of `type` the running stage may add through the
   * prompt `promptId`: `people` in all, and `madeUp` of those that it does
   * not take from a row.
   */
  nodeRoom: (type: string, promptId: string | undefined) => NodeRoom;
  edgeRoom: (type: string) => number;
}>;

/**
 * The people that a stage may add (`UniqueRoom.nodeRoom`).
 *
 * `people` counts everyone that the stage adds. `madeUp` counts only the
 * people that the generator makes up rather than takes from a row, whom the
 * stage's form asks. Rows count only toward `people`. The two differ on a
 * Name Generator with a data file's panel, which asks a person from the panel
 * nothing (`stageAsksMadeUpPeople`), and where a prompt fixes the answer
 * (`PromptPin`), which limits only the people that the form asks.
 */
export type NodeRoom = Readonly<{ people: number; madeUp: number }>;

const NO_LIMIT: NodeRoom = { people: Infinity, madeUp: Infinity };

/** One entity: the values it holds, and whether a form must ask it. */
type Holder = Readonly<{
  attributes: Readonly<Record<string, VariableValue>>;
  /** Whether a form must ask it the answer, now or later. */
  asked: boolean;
}>;

/**
 * The values of a `unique` answer that `holders` take: one for each entity
 * that a form must ask the answer, whatever it holds now, and one for each
 * value that the others hold.
 */
function valuesTaken(holders: readonly Holder[], id: string): number {
  const held = new Set<string>();
  let asked = 0;
  for (const holder of holders) {
    if (holder.asked) {
      asked += 1;
      continue;
    }
    const value = holder.attributes[id];
    if (value !== undefined && value !== null) {
      held.add(valueKey(value));
    }
  }
  return asked + held.size;
}

export function uniqueRoom({
  stages,
  counts,
  uniqueSpaces,
  respectSkipLogicAndFiltering,
  running,
  nodes,
  edges,
}: Readonly<{
  /** The stages that feasibility read (`readFeasibility`). */
  stages: readonly Stage[];
  counts: NodeCounts;
  uniqueSpaces: ReadonlyMap<string, readonly UniqueSpace[]>;
  respectSkipLogicAndFiltering: boolean;
  /** The stage that is running. */
  running: () => Stage | undefined;
  /** The network's nodes and edges as they are now. */
  nodes: () => readonly NcNode[];
  edges: () => readonly NcEdge[];
}>): UniqueRoom {
  const indexOf = new Map(stages.map((stage, index) => [stage, index]));
  const indexOfId = new Map<string, number>(
    stages.map((stage, index) => [stage.id, index]),
  );
  const edgeAskers = edgeAskersByType(stages, respectSkipLogicAndFiltering);

  const nodeRoom = (type: string, promptId: string | undefined): NodeRoom => {
    const stage = running();
    const at = stage === undefined ? undefined : indexOf.get(stage);
    const spaces = uniqueSpaces.get(`node:${type}`) ?? [];
    if (stage === undefined || at === undefined || spaces.length === 0) {
      return NO_LIMIT;
    }
    const ofType = nodes().filter((node) => node.type === type);

    let people = Infinity;
    let madeUp = Infinity;
    for (const { id, members, values, pins } of spaces) {
      // A prompt that fixes the answer leaves its people one value: the
      // prompt's, if nobody holds it yet.
      const pin = pins.find(
        ({ stageIndex, promptIndex }) =>
          stageIndex === at &&
          promptId !== undefined &&
          'prompts' in stage &&
          stage.prompts[promptIndex]?.id === promptId,
      );
      if (pin !== undefined) {
        const held =
          pin.value === null ||
          ofType.some((node) => {
            const value = node[entityAttributesProperty][id];
            return (
              value !== undefined &&
              value !== null &&
              valueKey(value) === pin.value
            );
          });
        madeUp = Math.min(madeUp, held ? 0 : 1);
      }

      if (values === 'unbounded') continue;
      const everyone = stageAddsHolders(counts, type, [id], at);
      if (!everyone && !stageAsksMadeUpPeople(counts, type, [id], at)) {
        continue;
      }

      const holders = ofType.map((node) => {
        const from =
          node.stageId === undefined ? undefined : indexOfId.get(node.stageId);
        return {
          attributes: node[entityAttributesProperty],
          asked:
            from !== undefined && stageAddsHolders(counts, type, [id], from),
        };
      });
      const later = nodeCountFor(counts, type, [id], members, at);
      const room = values - valuesTaken(holders, id) - later;
      if (everyone) people = Math.min(people, room);
      else madeUp = Math.min(madeUp, room);
    }
    return { people: Math.max(people, 0), madeUp: Math.max(madeUp, 0) };
  };

  const edgeRoom = (type: string): number => {
    const stage = running();
    const at = stage === undefined ? undefined : indexOf.get(stage);
    const spaces = uniqueSpaces.get(`edge:${type}`) ?? [];
    if (at === undefined || spaces.length === 0) return Infinity;

    const askers = edgeAskers.get(type) ?? [];
    let room = Infinity;
    for (const { id, values } of spaces) {
      if (values === 'unbounded') continue;
      const asking = askers.filter(({ variables }) => variables.has(id));
      // A later Alter Edge Form asks every edge that exists by then.
      const askedLater = asking.some(
        ({ onExisting, stageIndex }) => onExisting && stageIndex > at,
      );
      const askedNow = asking.some(
        ({ onExisting, stageIndex }) => !onExisting && stageIndex === at,
      );
      if (!askedLater && !askedNow) continue;

      const holders = edges()
        .filter((edge) => edge.type === type)
        .map((edge) => ({
          attributes: edge[entityAttributesProperty],
          asked: askedLater,
        }));
      room = Math.min(room, values - valuesTaken(holders, id));
    }
    return Math.max(room, 0);
  };

  return { nodeRoom, edgeRoom };
}
