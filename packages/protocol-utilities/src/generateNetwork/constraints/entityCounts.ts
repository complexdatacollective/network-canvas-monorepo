import type { Stage } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import type { GenerationConfig } from '../config.ts';
import type { StageOfType } from '../context.ts';
import {
  fabricatedPromptNodeCeiling,
  getNodeCountBounds,
  type NodeCreationStage,
} from '../nodes.ts';
import { getSubjectType } from '../subject.ts';
import { ruleBrokenByFixedValues } from './brokenRules.ts';
import {
  declaresNodeCollection,
  edgeAskersByType,
  lastExistingAskerByType,
  nodeVariablesAskedOnCreation,
  nodeVariablesDrawnOnCreation,
  protocolWrites,
  valuesNoLaterFormAsks,
  writtenAfter,
} from './stageWrites.ts';
import type { EntityConstraints } from './types.ts';
import { valueKey } from './uniqueRegistry.ts';

type WorstCaseCounts = {
  node: NodeCounts;
  edge: EdgeCounts;
};

/**
 * What the stages pairing a node type's whole population reach for one edge
 * type: the largest pair set any of them walks, and the last of them to run.
 */
type PopulationPairing = { maxPairs: number; lastIndex: number };

/**
 * Edges a stage creates among only the nodes it builds itself — a
 * NetworkComposer's — held until the whole stage list is
 * known, because whether they are already inside a population pair set depends
 * on what runs after them.
 */
type OwnNodeEdges = {
  edgeType: string;
  nodeType: string;
  count: number;
  stageIndex: number;
};

/** How many edges of each type the run can create, at the most. */
type EdgeCounts = Map<string, number>;

/**
 * How many nodes of one type the run can build, split by what bounds them.
 *
 * Roster-drawn nodes are counted apart from fabricated ones because their
 * ceiling is shared: rows are drawn without replacement across every prompt and
 * stage, so two stages reading one roster cannot each have all of it.
 */
type NodeCreation = {
  count: number;
  stageIndex: number;
  /**
   * The variables that the stage asks on the nodes that each prompt creates
   * (`nodeVariablesAskedOnCreation`) and their remaining capacities, or the
   * conservative whole-type fallback.
   */
  writes:
    | readonly {
        count: number;
        variables: ReadonlySet<string> | 'all';
      }[]
    | 'all';
  /**
   * For a roster that has no rows, the values that it gives each person that
   * the generator makes up for it, with the remaining capacity of each
   * prompt: the attributes of its column mapping, less those that the prompt
   * gives. No form checks them, but the `unique` rule of a later form reads
   * every person's value, so they are counted where a later stage asks one of
   * them ({@link nodeCountFor}).
   */
  given?: readonly { count: number; variables: ReadonlySet<string> }[];
};

type NodeTally = {
  /** From stages nothing external bounds, at their configured maxima. */
  fabricated: NodeCreation[];
  /** From roster-bounded stages, before the shared rows are accounted for. */
  rosterDrawn: number;
  /** Rows those stages offer between them, keyed by primary key. */
  rosterRows: RosterRows;
  /** The same, for each roster-bounded stage. */
  rosterStages: { stageIndex: number; drawn: number; pool: NcNode[] }[];
  /** Last stage index asking each variable on pre-existing nodes. */
  asked: Map<string, number>;
};

/**
 * The rows behind one node type, grouped by the primary key they arrived under.
 *
 * A key builds at most one node however many rows carry it, and whichever pool
 * they came from: `createNodesForStage` adds each drawn row's key to the shared
 * `usedRosterUids`, and its `rowIsDrawable` turns away any later row whose key
 * that set already holds. So a repeated key is not a repeated person — it is
 * several descriptions of one, and which of them the draw reaches is a seed's
 * business. Every row under the key is therefore kept, as the values that one
 * node could carry, and every count below spends the key once.
 *
 * Only the rows a run could actually draw reach here — see
 * {@link drawableRosterRows}.
 */
type RosterRows = Map<string, NcNode[]>;

/**
 * The constraints one node type's values are judged against: the map
 * `generateNetwork` hands the draw, built over the same `unvalidated` set so a
 * rule the interview never applies is absent from both. Answering `undefined`
 * counts that type's rows unfiltered, the same conservative direction as
 * omitting `externalData` — see {@link worstCaseEntityCounts}.
 *
 * Asked per type as it is reached, rather than handed over as a whole map, so
 * a type nothing draws from is never built. `buildEntityConstraints` refuses a
 * date bound it cannot read, and a codebook type no stage names should keep
 * reaching feasibility's own unused-type exemption rather than being refused
 * over a parameter nothing in the run would have read. This is asked only of a
 * type some roster stage draws people of, which is exactly where the draw
 * builds the same map.
 */
export type NodeConstraintsFor = (
  nodeType: string,
) => EntityConstraints | undefined;

/** What `writtenAfter` gives: the variables that the forms after a stage ask. */
type AskedAfter = ReturnType<typeof writtenAfter>;

/**
 * The values that a roster with no rows gives each person that the generator
 * makes up for it, per prompt (`NodeCreation.given`). These are drawn as
 * `createNodesForStage` draws them: the mapped attributes, less those that the
 * prompt gives, whose one value is counted with the prompt's values instead.
 */
function madeUpRosterValues(
  stage: StageOfType<'NameGeneratorRoster'>,
  bounds: { minNodes: number; maxNodes: number },
): NonNullable<NodeCreation['given']> {
  return stage.prompts
    .map((prompt, promptIndex) => {
      const fixed = promptFixedValues(prompt);
      return {
        count: fabricatedPromptNodeCeiling(promptIndex, bounds),
        variables: new Set(
          [...nodeVariablesDrawnOnCreation(stage, prompt)].filter(
            (id) => !(id in fixed),
          ),
        ),
      };
    })
    .filter(({ count }) => count > 0);
}

/** The values one prompt writes onto every node it creates. */
function promptFixedValues(
  prompt: StageOfType<'NameGeneratorRoster'>['prompts'][number],
): Record<string, VariableValue> {
  const fixed: Record<string, VariableValue> = {};
  for (const { variable, value } of prompt.additionalAttributes ?? []) {
    fixed[variable] = value;
  }
  return fixed;
}

/**
 * The rows of one roster stage's pool that the run could build a node from on
 * some seed.
 *
 * `createNodesForStage` judges every candidate row twice, and only one of those
 * judgements is settled by the protocol. `rosterRowIsDrawable` asks whether the
 * network can still take the row's `unique` values, which changes as nodes are
 * built: a row it turns away under one seed is drawn under another, where the
 * draw reached it before whatever claimed the value. That is not decidable
 * here, and rows it would pass over stay counted — the same reading by which a
 * row a `min: 0` stage might have left for a later one keeps being counted for
 * both.
 *
 * The other judgement is `rulesAllow`, and it is settled before any drawing.
 * It turns a row away only where {@link ruleBrokenByFixedValues} finds a value
 * its own variable's bounds reject, or a pair of the row's own values breaking
 * a rule spanning them. A row that leaves the draw no value for an answer is
 * still drawn when no row that the draw can complete is left, so it is
 * counted. Both read only the values that no later form asks
 * (`valuesNoLaterFormAsks`, from `askedLater`), the values that the draw judges
 * the row by. Neither consults the network, the registry or the seed, so a row
 * turned away here is one no seed can draw — counting it claims a node the run
 * will never build, and with it a pair set and a value spend that nothing
 * reaches.
 *
 * The rule check is asked of exactly what the draw asks it of, rather than of a
 * second reading of the same rules: the constraints are the map it reads, so
 * this cannot come to a different verdict than the pass-over it describes.
 *
 * A row is kept where ANY of the stage's prompts admits it. Which prompt draws
 * a row is a seed's business, so a row one prompt's `additionalAttributes` break
 * and another leaves alone is still drawable. Prompts the stage's node ceiling
 * leaves nothing for are read alongside the rest rather than dropped: a prompt
 * that cannot draw can only keep a row that would otherwise be excluded, which
 * over-counts, and that is the safe direction.
 *
 * The merge is the roster interface's: a `NameGeneratorRoster` is the one node
 * stage held to its rows, so its `RosterDraw.allowFabrication` is false and
 * `fixedValuesFor` spreads the row's own values over the prompt's. A panel on a
 * fabricating name generator settles a collision the other way round, but its
 * rows never reach this tally at all — the stage fabricates to its own ceiling,
 * so narrowing its pool would lower nothing.
 */
function drawableRosterRows(
  stage: StageOfType<'NameGeneratorRoster'>,
  pool: NcNode[],
  constraints: EntityConstraints,
  askedLater: readonly ReadonlySet<string>[],
): NcNode[] {
  const promptValues = stage.prompts.map(promptFixedValues);
  // A stage with no prompt creates no node, so the row's own values are all
  // there would be to judge it by.
  const assignments = promptValues.length > 0 ? promptValues : [{}];

  return pool.filter((row) =>
    assignments.some((fixed) => {
      const merged = { ...fixed, ...row[entityAttributesProperty] };
      return (
        ruleBrokenByFixedValues(
          constraints,
          valuesNoLaterFormAsks(merged, askedLater),
        ) === undefined
      );
    }),
  );
}

/** Per node type, the tallies {@link nodeCountFor} combines. */
export type NodeCounts = Map<string, NodeTally>;

/**
 * Stages whose prompts each name a single edge type to create for every
 * subject-node pair considered.
 */
type PairEdgeStage = StageOfType<
  'DyadCensus' | 'OneToManyDyadCensus' | 'TieStrengthCensus'
>;

function isNodeCreationStage(stage: Stage): stage is NodeCreationStage {
  return (
    stage.type === 'NameGenerator' ||
    stage.type === 'NameGeneratorQuickAdd' ||
    stage.type === 'NameGeneratorRoster' ||
    stage.type === 'NetworkComposer'
  );
}

function isPairEdgeStage(stage: Stage): stage is PairEdgeStage {
  return (
    stage.type === 'DyadCensus' ||
    stage.type === 'OneToManyDyadCensus' ||
    stage.type === 'TieStrengthCensus'
  );
}

function add(counts: Map<string, number>, key: string, value: number): void {
  counts.set(key, (counts.get(key) ?? 0) + value);
}

function tallyFor(tallies: NodeCounts, nodeType: string): NodeTally {
  const existing = tallies.get(nodeType);
  if (existing) return existing;

  const tally: NodeTally = {
    fabricated: [],
    rosterDrawn: 0,
    rosterRows: new Map(),
    rosterStages: [],
    asked: new Map(),
  };
  tallies.set(nodeType, tally);
  return tally;
}

/**
 * Folds one stage's drawable roster rows into the rows already counted for its
 * node type. Neither a key two stages offer nor a key one pool repeats is
 * counted twice: the first draw of it enters the shared used-set, and every
 * later row carrying it is passed over.
 *
 * `pool` is the stage's drawable window rather than its whole roster, so a key
 * one stage's prompts leave undrawable still arrives from a stage whose prompts
 * admit it, and the rows kept under a key are the rows some stage could really
 * build a node from.
 */
function addRosterRows(rows: RosterRows, pool: NcNode[]): void {
  for (const row of pool) {
    const key = row[entityPrimaryKeyProperty];
    const group = rows.get(key) ?? [];
    group.push(row);
    rows.set(key, group);
  }
}

/** Every node the rows can build between them: one per key. */
function totalRows(rows: RosterRows): number {
  return rows.size;
}

/**
 * How many distinct values of `variableId` a node type's roster rows can spend.
 *
 * A roster row is data rather than protocol, so two rows may carry one value
 * for a variable the codebook marks `unique` — and `rosterRowIsDrawable` passes
 * the second of them over rather than refusing the protocol, since leaving a
 * row undrawn contradicts nothing the protocol declares. Rows repeating a value
 * therefore spend it once between them, whatever their number, which is why
 * they are counted by the registry's own `valueKey` rather than as a pool
 * length: counting them any other way would put this number and the pass-over
 * at odds, and the count is what decides whether the pass-over is ever reached.
 *
 * A row leaving the variable unset is the opposite case. The person added from
 * it has no value for the variable, so a later form that asks the variable on
 * that person draws one and spends a value on it exactly as a fabricated node
 * would. Those rows are counted one apiece — one per KEY, since a key builds
 * one node whichever of its rows the draw reaches — unless `countsBare` is
 * false: where the later stages ask the variable only on the people that they
 * add themselves, the person added from such a row is never asked it and
 * holds no value ({@link nodeCountFor}).
 *
 * A row whose values break rules of their own never reaches this count at all:
 * {@link drawableRosterRows} has already left it out of `rows`, because no seed
 * can draw it. What is counted here is therefore what the drawable rows spend
 * between them.
 */
function rosterValueCount(
  rows: RosterRows,
  variableId: string,
  countsBare: boolean,
): number {
  const distinct = new Set<string>();
  let drawn = 0;

  for (const group of rows.values()) {
    let anyUnset = false;
    for (const row of group) {
      const value = row[entityAttributesProperty][variableId];
      if (value === undefined) anyUnset = true;
      else distinct.add(valueKey(value));
    }
    if (anyUnset && countsBare) drawn += 1;
  }

  return drawn + distinct.size;
}

/**
 * The same count read across a whole equality group rather than one member.
 *
 * `sameAs` holds the members of the group equal, so a value that a row gives
 * any member is the only value that each `unique` member of the group can
 * hold on the node built from it. Two rows that carry one value can build two
 * nodes (`rosterRowIsDrawable` passes over a row only where another node
 * holds the value as an answer), but only one of those nodes can hold the
 * value. So the rows carrying any of the group's values hold at most as many
 * values between them as there are distinct values among them, and at most as
 * many as there are such rows. Rows carrying none of them are the unset case
 * again: the draw supplies the group's value, so they count one apiece.
 *
 * Read per key rather than per row, because a key builds one node: a key some
 * of whose rows carry a value and some of which do not is one node either way,
 * and is counted on both sides only because which row the draw reaches is a
 * seed's business. That leaves the reading an upper bound, which is what it is
 * asked to be.
 */
function rosterGroupValueCount(
  rows: RosterRows,
  variableIds: readonly string[],
  countsBare: boolean,
): number {
  const carried = new Set<string>();
  let carrying = 0;
  let bare = 0;

  for (const group of rows.values()) {
    let anyWithValues = false;
    let anyWithout = false;

    for (const row of group) {
      const attributes = row[entityAttributesProperty];
      let holds = false;
      for (const id of variableIds) {
        const value = attributes[id];
        if (value === undefined) continue;
        holds = true;
        carried.add(valueKey(value));
      }
      if (holds) anyWithValues = true;
      else anyWithout = true;
    }

    if (anyWithValues) carrying += 1;
    if (anyWithout && countsBare) bare += 1;
  }

  return bare + Math.min(carrying, carried.size);
}

/**
 * How many of a node type's roster rows can end up holding a value of the
 * equality group `variableIds`.
 *
 * Every member of the group bounds the whole group on its own, by the argument
 * {@link rosterValueCount} makes: a drawn row's value for any member is the
 * only value that each `unique` member of the group can hold on its node, so
 * rows carrying one value hold it once between them. Reading the group as a
 * whole bounds it again, and neither
 * reading dominates the other — a group whose members are populated unevenly is
 * tightest per member, while rows spreading one value across different members
 * are tightest read together. Both are upper bounds on the same quantity, so
 * the smallest of them is one too, and taking it can only refuse fewer
 * protocols than reading any single member would.
 *
 * The key count is a third bound, and the only one that sees a key some of
 * whose rows carry a value while others leave it unset. Which of them the draw
 * reaches is a seed's business, so the readings above count such a key on both
 * sides; one node is all it can build either way.
 *
 * `countsBare` says whether a row that leaves the group unset is counted
 * ({@link rosterValueCount}).
 */
function rosterCarrierCount(
  rows: RosterRows,
  variableIds: readonly string[],
  countsBare = true,
): number {
  let bound = Math.min(
    rosterGroupValueCount(rows, variableIds, countsBare),
    rows.size,
  );
  for (const id of variableIds) {
    bound = Math.min(bound, rosterValueCount(rows, id, countsBare));
  }
  return bound;
}

/** Every node of a type, whatever variable is being asked about. */
function nodeTotal(tally: NodeTally): number {
  const fabricated = tally.fabricated.reduce(
    (sum, creation) => sum + creation.count,
    0,
  );
  return fabricated + Math.min(tally.rosterDrawn, totalRows(tally.rosterRows));
}

/**
 * How many distinct values of `variableIds` nodes of `type` can spend between
 * them — one variable, or every member of a group held to a single value.
 *
 * Fabricated nodes each draw their own value, so they spend one apiece, and
 * are counted where a form asks one of `variableIds` on them, in a field that
 * it always shows: the interview checks a variable's `unique` rule only when a
 * form that shows its field is submitted (`StageWrite`). A value that a prompt
 * gives is not counted.
 *
 * A roster asks nothing, so the values of its people spend nothing until a
 * later stage asks one of `variableIds`. Where a later form asks it on the
 * roster's people, every one of them is counted: each either holds a value
 * or is drawn one. Where later stages ask it only on the people that they
 * add, the roster's people are not asked it, but the `unique` rule of those
 * stages reads every person's value, so the people that hold a value are
 * counted. The people of a roster with rows are counted by
 * {@link rosterCarrierCount}, which counts them as the rows the run could
 * actually draw rather than as the rows it was handed, read across `rowIds`
 * (the whole equality group, where it differs). The people that the generator
 * makes up for a roster with no rows hold a value for each mapped attribute
 * (`NodeCreation.given`).
 *
 * Per group rather than per type, because which rows repeat a value is a
 * question about the variables in play — a roster whose `nickname` column is
 * unique and whose `consented` column is a boolean offers a different number of
 * each.
 */
export function nodeCountFor(
  counts: NodeCounts,
  type: string,
  variableIds: readonly string[],
  rowIds: readonly string[] = variableIds,
): number {
  const tally = counts.get(type);
  if (tally === undefined) return 0;

  const names = (variables: ReadonlySet<string> | 'all'): boolean =>
    variables === 'all' || variableIds.some((id) => variables.has(id));

  // The last stage that asks one of them on the people who were there before
  // it ran, and the last that asks one of them on the people that it adds.
  let askedAt = -1;
  for (const id of variableIds) {
    const at = tally.asked.get(id);
    if (at !== undefined) askedAt = Math.max(askedAt, at);
  }
  let askedOnCreationAt = -1;
  for (const { stageIndex, writes } of tally.fabricated) {
    if (writes === 'all' || writes.some(({ variables }) => names(variables))) {
      askedOnCreationAt = Math.max(askedOnCreationAt, stageIndex);
    }
  }

  let fabricated = 0;
  for (const creation of tally.fabricated) {
    const { writes, stageIndex } = creation;
    if (writes === 'all' || stageIndex <= askedAt) {
      fabricated += creation.count;
      continue;
    }

    // Prompts consume one shared stage capacity in order. The largest window
    // writing any member of the equality group is therefore the earliest such
    // prompt's remaining capacity; summing windows would count the same stage
    // capacity more than once.
    const given = stageIndex < askedOnCreationAt ? (creation.given ?? []) : [];
    fabricated += Math.max(
      0,
      ...[...writes, ...given]
        .filter(({ variables }) => names(variables))
        .map(({ count }) => count),
    );
  }

  // Every person of a roster that a later form asks one of them on, and the
  // people that hold a value of a roster that only a later stage's own people
  // are asked one of them after. A key that two rosters offer builds one
  // node, so it is counted with the first group only.
  const asked: RosterRows = new Map();
  let askedDrawn = 0;
  const holding: RosterRows = new Map();
  let holdingDrawn = 0;
  for (const { stageIndex, drawn, pool } of tally.rosterStages) {
    if (stageIndex <= askedAt) {
      addRosterRows(asked, pool);
      askedDrawn += drawn;
    } else if (stageIndex < askedOnCreationAt) {
      addRosterRows(holding, pool);
      holdingDrawn += drawn;
    }
  }
  for (const key of asked.keys()) holding.delete(key);

  return (
    fabricated +
    Math.min(askedDrawn, rosterCarrierCount(asked, rowIds)) +
    Math.min(holdingDrawn, rosterCarrierCount(holding, rowIds, false))
  );
}

/** Unordered pairs over `count` entities, as `createEdgesForPairs` walks them. */
function pairCount(count: number): number {
  return (count * (count - 1)) / 2;
}

/**
 * The unordered pairs a subject node type reaches with the nodes counted so
 * far — which, walking the stage list in order, is the population a stage at
 * this point in the run can pair.
 *
 * Read from the type's whole node count rather than from any one variable's:
 * an edge is created for a pair of people, whatever values those people hold,
 * so a roster row passed over for repeating one variable's value still pairs
 * with everyone for a stage reading another.
 *
 * For the stages that pair whatever the network holds when they run — the
 * censuses and the Sociogram, which read `getStageFilteredNodes` over the whole
 * draft. A NetworkComposer pairs only the nodes it built itself, and is counted
 * from its own ceiling instead.
 */
function pairsSoFar(nodeType: string | undefined, node: NodeCounts): number {
  if (nodeType === undefined) return 0;
  const tally = node.get(nodeType);
  return pairCount(tally === undefined ? 0 : nodeTotal(tally));
}

/**
 * Whether a configured per-pair probability can ever produce an edge.
 *
 * `createEdgesForPairs` creates one only where `randomFloat(0, 1) <
 * probability`, and that draw is never negative, so a probability the config
 * cannot draw above zero leaves every pair unconnected however many pairs the
 * stage walks. The ceiling is the larger end of the range rather than `max`:
 * `randomFloat` is handed the range as written and does not normalise an
 * inverted one, so `{ min: 0.5, max: 0 }` must be read as reaching 0.5.
 */
function createsEdges(probability: { min: number; max: number }): boolean {
  return Math.max(probability.min, probability.max) > 0;
}

/**
 * Worst-case entity counts per node/edge type across a protocol's stages, used
 * to decide `unique` feasibility. Every stage's contribution is an upper
 * bound, not its actual random draw: name-generator variants and
 * NetworkComposer use `getNodeCountBounds`'s ceiling. For edges, DyadCensus,
 * TieStrengthCensus, OneToManyDyadCensus and Sociogram bound an edge type by
 * the pair count over each subject node type any of them pairs it for — a run
 * creates at most one edge of a type per unordered node pair, however many
 * prompts and stages ask about it, because `createEdgesForPairs` reuses the
 * pair's existing edge the way the interview does. A NetworkComposer bounds
 * each of its edge types by the pairs of its own node ceiling instead, since it
 * pairs only the people it built itself; those are folded into a later pairing
 * of the same node type where one exists, and counted on their own where it
 * does not. Node counts sum across stages producing the same type, since a
 * `unique` constraint spans the whole run.
 *
 * The stage list is read in the order `generateNetwork` runs it, because every
 * one of these bounds is about what a stage can reach rather than about what
 * the protocol eventually holds. A census pairs the people standing when it
 * runs, so a name generator after it adds nobody to its pair set. That reading
 * is sound because the run only ever moves forward —
 * `resolveSkipLogicDestinationIndex` resolves a skip destination only when it
 * is strictly after the owning stage, so no stage is revisited and no node is
 * ever removed — and because a skipped stage or an early drop-out leaves fewer
 * entities than counted here, never more.
 *
 * Nodes are counted as the value space they spend, not as every node the run
 * creates, because spending values is the only thing the count is asked about:
 * feasibility measures a `unique` variable's value space against it, and two
 * roster rows carrying one value between them spend it once. That is settled
 * per variable rather than per type — see {@link nodeCountFor}, which reads the
 * tallies this returns.
 *
 * `externalData` is `generateNetwork`'s own roster argument, read here for the
 * same three-way meaning `createNodesForStage` gives it: a roster stage with no
 * entry fabricates (so it reaches its configured maximum), one with an empty
 * entry produces nothing, and one with rows produces at most that many. Leaving
 * it out therefore reads every roster stage as fabricating, which is the
 * stricter count — a protocol whose rosters are unknown here must still refuse
 * up front rather than run out of values partway through the draw.
 *
 * `nodeConstraints` is what tells a row the run could draw from one it could
 * not: a row whose own values the type's rules already reject builds no node on
 * any seed, so counting it claims people, pairs and value spends that nothing
 * reaches — see {@link drawableRosterRows}. It is asked only of the node types
 * a roster stage draws people of, and omitting it counts every row, in the same
 * direction as omitting `externalData`.
 *
 * `askedAfter` says which variables the forms after each stage ask, which
 * decides the values that a roster row is judged by (`valuesNoLaterFormAsks`).
 * It is read from `stages` unless a caller that counts only the first stages of
 * a protocol gives the one read from the whole protocol, since a form after the
 * counted stages still lets the participant change a row's value.
 */
export function worstCaseEntityCounts(
  stages: Stage[],
  config: GenerationConfig,
  externalData?: Record<string, NcNode[]>,
  nodeConstraints?: NodeConstraintsFor,
  respectSkipLogicAndFiltering = false,
  askedAfter: AskedAfter = writtenAfter(stages, new Set(stages)),
): WorstCaseCounts {
  const base = new Map<string, number>();
  const node: NodeCounts = new Map();

  const constraintsByType = new Map<string, EntityConstraints | undefined>();
  /**
   * A roster stage's drawable rows, keeping `externalData`'s three-way meaning:
   * `undefined` is a stage with no roster entry, which fabricates.
   */
  const drawableRosterPool = (
    stage: StageOfType<'NameGeneratorRoster'>,
    stageIndex: number,
    nodeType: string,
    pool: NcNode[] | undefined,
  ): NcNode[] | undefined => {
    if (pool === undefined || nodeConstraints === undefined) return pool;

    if (!constraintsByType.has(nodeType)) {
      constraintsByType.set(nodeType, nodeConstraints(nodeType));
    }
    const constraints = constraintsByType.get(nodeType);
    if (constraints === undefined) return pool;

    return drawableRosterRows(
      stage,
      pool,
      constraints,
      askedAfter({ entity: 'node', type: nodeType }, stageIndex),
    );
  };

  // The node types whose whole population is paired for each edge type, and
  // the stages that pair only the people they build themselves.
  //
  // One pair count per node type rather than per prompt, because
  // `createEdgesForPairs` now looks the pair up on `draft.edges` before drawing
  // and reuses whatever it finds, exactly as the interview's `edgeExists` does.
  // Edges carry no stage or prompt provenance, so that lookup spans the whole
  // run: two prompts of one census, two censuses, and a Sociogram elsewhere in
  // the protocol all draw from the same set of pairs and leave at most one edge
  // of the type on each. Summing them would count edges the draw cannot create.
  //
  // Node types are summed against each other, not unioned: a pair is two nodes
  // of one type, so a stage over `person` and a stage over `place` reach
  // disjoint sets of pairs even when both create the same edge type.
  const paired = new Map<string, Map<string, PopulationPairing>>();
  const ownNodeEdges: OwnNodeEdges[] = [];

  function pairsWith(
    edgeType: string,
    nodeType: string,
    stageIndex: number,
  ): void {
    const byNodeType =
      paired.get(edgeType) ?? new Map<string, PopulationPairing>();
    const existing = byNodeType.get(nodeType);
    // The largest pair set and the latest stage reaching it, which for a
    // population that only ever grows are the same stage. Recorded apart all
    // the same: the maximum is what bounds the type, while the index is what
    // says which stage-local edge sets are inside that bound.
    byNodeType.set(nodeType, {
      maxPairs: Math.max(existing?.maxPairs ?? 0, pairsSoFar(nodeType, node)),
      lastIndex: Math.max(existing?.lastIndex ?? -1, stageIndex),
    });
    paired.set(edgeType, byNodeType);
  }

  const protocol = protocolWrites(stages);
  for (let stageIndex = 0; stageIndex < stages.length; stageIndex++) {
    const stage = stages[stageIndex]!;
    // One pass, in stage order, because a pair set is bounded by the population
    // standing when its stage runs rather than by the one the protocol ends
    // with. `generateNetwork` walks this same list once and only forwards —
    // `resolveSkipLogicDestinationIndex` resolves a destination only when it is
    // strictly after the owning stage — so nodes accumulate monotonically and
    // the tally read at a stage is that stage's whole candidate pool. A skipped
    // stage or an early drop-out leaves fewer nodes than counted here, never
    // more, so the reading stays an upper bound either way.
    if (isNodeCreationStage(stage)) {
      const nodeType = getSubjectType(stage.subject, 'node');
      if (nodeType === undefined) continue;

      const tally = tallyFor(node, nodeType);
      const bounds = getNodeCountBounds(stage, config);
      const { maxNodes } = bounds;
      // Only a roster stage is held to its rows. Every other node-creation
      // stage may fabricate, so a roster it also draws from lowers nothing. Of
      // those rows, only the ones the rules admit bound it — a pool none of
      // them can be drawn from ends the stage exactly as an exhausted one does.
      const pool =
        stage.type === 'NameGeneratorRoster'
          ? drawableRosterPool(
              stage,
              stageIndex,
              nodeType,
              externalData?.[stage.id],
            )
          : undefined;

      if (pool === undefined) {
        const writes =
          stage.type === 'NetworkComposer'
            ? [
                {
                  count: maxNodes,
                  variables: nodeVariablesAskedOnCreation(stage, protocol)
                    .always,
                },
              ]
            : stage.type === 'NameGeneratorRoster'
              ? []
              : stage.prompts
                  .map((prompt, promptIndex) => ({
                    count: fabricatedPromptNodeCeiling(promptIndex, bounds),
                    variables: declaresNodeCollection(stage, prompt)
                      ? nodeVariablesAskedOnCreation(stage, protocol).always
                      : ('all' as const),
                  }))
                  .filter(({ count }) => count > 0);
        tally.fabricated.push({
          count: maxNodes,
          stageIndex,
          writes,
          ...(stage.type === 'NameGeneratorRoster'
            ? { given: madeUpRosterValues(stage, bounds) }
            : {}),
        });
      } else {
        const drawn = Math.min(maxNodes, pool.length);
        tally.rosterDrawn += drawn;
        addRosterRows(tally.rosterRows, pool);
        tally.rosterStages.push({ stageIndex, drawn, pool });
      }

      if (stage.type === 'NetworkComposer') {
        // Pairs of the stage's own new nodes, not of the type's whole
        // population: `handleNetworkComposer` hands `createEdgesForPairs` the
        // `newNodes` it just built, so people an earlier stage added are never
        // among them. The protocol-wide total would count pairs the handler
        // cannot form — a five-person name generator ahead of a composer capped
        // at two claims 21 edges for a stage able to create one.
        //
        // The ceiling is `getNodeCountBounds`'s, which is what
        // `createNodesForStage` caps the stage at, and it reads an inverted
        // configured range as the draw does. A composer never draws from a
        // roster — `handleNetworkComposer` passes no pool and allows
        // fabrication — so nothing narrows the stage below it.
        const pairs = createsEdges(config.networkComposerEdgeProbability)
          ? pairCount(maxNodes)
          : 0;
        // Once per distinct type, not once per definition: the handler pushes
        // each definition's edges onto the draft before the next one runs, so
        // two definitions naming one type share the stage's pairs between them.
        // Mirrors `handleNetworkComposer`'s read exactly (no `entity` check),
        // so this count can never be lower than what the generator produces.
        const edgeTypes = new Set<string>();
        for (const edgeDef of stage.edges ?? []) {
          const edgeType = edgeDef.subject?.type;
          if (edgeType !== undefined) edgeTypes.add(edgeType);
        }
        for (const edgeType of edgeTypes) {
          ownNodeEdges.push({ edgeType, nodeType, count: pairs, stageIndex });
        }
      }
      continue;
    }

    if (isPairEdgeStage(stage)) {
      const nodeType = getSubjectType(stage.subject, 'node');
      if (nodeType === undefined) continue;
      // A census whose configured probability cannot rise above zero creates
      // nothing at all, so it puts no pair of its own into the count. It may
      // still WRITE onto a pair it meets — `handleTieStrengthCensus` fills its
      // `edgeVariable` over reused edges as well as new ones — but every edge
      // it could meet was created by some other stage, and is counted there.
      if (!createsEdges(config.censusEdgeProbability)) continue;
      for (const prompt of stage.prompts) {
        const edgeType = prompt.createEdge;
        if (edgeType) pairsWith(edgeType, nodeType, stageIndex);
      }
      continue;
    }

    if (stage.type === 'Sociogram') {
      const nodeType = getSubjectType(stage.subject, 'node');
      if (nodeType === undefined) continue;
      if (!createsEdges(config.sociogramEdgeProbability)) continue;
      for (const prompt of stage.prompts) {
        const edgeType = prompt.edges?.create;
        if (edgeType) pairsWith(edgeType, nodeType, stageIndex);
      }
      continue;
    }
  }

  for (const [edgeType, byNodeType] of paired) {
    for (const { maxPairs } of byNodeType.values()) {
      add(base, edgeType, maxPairs);
    }
  }

  for (const { edgeType, nodeType, count, stageIndex } of ownNodeEdges) {
    // A composer's people are part of their type's population, so where a
    // census or Sociogram pairs that whole population for this edge type LATER
    // in the run, this stage's edges are inside that pair set and the census
    // reuses whichever of them it meets — `createEdgesForPairs` looks the pair
    // up before drawing. Counting them again would double a pair.
    //
    // Strictly later, because a pairing stage that ran BEFORE this one never
    // saw these people: they did not exist yet, so its pair set excludes them
    // and cannot hold these edges. Where nothing pairs the type afterwards,
    // each composer contributes its own edges and they sum — two composers
    // build disjoint sets of people — and that sum can never exceed the type's
    // whole pair count, since every ceiling is inside `nodeTotal` and pairs
    // grow faster than nodes.
    if ((paired.get(edgeType)?.get(nodeType)?.lastIndex ?? -1) > stageIndex) {
      continue;
    }

    add(base, edgeType, count);
  }

  for (const [nodeType, askers] of lastExistingAskerByType(
    stages,
    respectSkipLogicAndFiltering,
  )) {
    tallyFor(node, nodeType).asked = askers;
  }

  return {
    node,
    edge: base,
  };
}

/**
 * How many edges of `type` a form asks one of `variableIds` on, in a field
 * that it always shows: the edges that exist when the last Alter Edge Form
 * that asks one of them runs, and the edges that each later Network Composer
 * whose edge form asks one of them creates (`edgeAskersByType`). An edge that
 * a stage creates after the last form that asks the variable is never asked
 * it, so the interview checks its `unique` rule on none of those edges.
 *
 * Returns a function of the edge type and the variables, which keeps the
 * counts that it reads.
 */
export function edgeCounter(
  stages: Stage[],
  config: GenerationConfig,
  externalData?: Record<string, NcNode[]>,
  nodeConstraints?: NodeConstraintsFor,
  respectSkipLogicAndFiltering = false,
): (type: string, variableIds: readonly string[]) => number {
  const askers = edgeAskersByType(stages, respectSkipLogicAndFiltering);
  const before = new Map<number, EdgeCounts>();
  // Read from the whole protocol, so the rows counted before a stage are judged
  // as the draw judges them (`worstCaseEntityCounts`).
  const askedAfter = writtenAfter(stages, new Set(stages));
  const edgesBefore = (stageIndex: number): EdgeCounts => {
    const known = before.get(stageIndex);
    if (known !== undefined) return known;
    const counted = worstCaseEntityCounts(
      stages.slice(0, stageIndex),
      config,
      externalData,
      nodeConstraints,
      respectSkipLogicAndFiltering,
      askedAfter,
    ).edge;
    before.set(stageIndex, counted);
    return counted;
  };
  const total = edgesBefore(stages.length);

  return (type, variableIds) => {
    const asking = (askers.get(type) ?? []).filter(({ variables }) =>
      variableIds.some((id) => variables.has(id)),
    );
    const lastOnExisting = Math.max(
      -1,
      ...asking
        .filter(({ onExisting }) => onExisting)
        .map(({ stageIndex }) => stageIndex),
    );
    let count =
      lastOnExisting < 0 ? 0 : (edgesBefore(lastOnExisting).get(type) ?? 0);
    for (const { stageIndex, onExisting } of asking) {
      if (onExisting || stageIndex < lastOnExisting) continue;
      const stage = stages[stageIndex];
      if (stage === undefined || !isNodeCreationStage(stage)) continue;
      if (!createsEdges(config.networkComposerEdgeProbability)) continue;
      count += pairCount(getNodeCountBounds(stage, config).maxNodes);
    }
    return Math.min(count, total.get(type) ?? 0);
  };
}
