import type { Stage } from '@codaco/protocol-validation';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import type { GenerationConfig } from '../config.ts';
import type { StageOfType } from '../context.ts';
import {
  getNodeCountBounds,
  type NodeCreationStage,
  requiredNodeCount,
} from '../nodes.ts';
import {
  censusPromptNodeTypes,
  getSingleStageNodeType,
  getStageNodeTypes,
} from '../subject.ts';
import { ruleBrokenByFixedValues } from './brokenRules.ts';
import {
  declaresNodeCollection,
  lastExistingAskerByType,
  nodeVariablesAskedOnCreation,
  nodeVariablesDrawnOnCreation,
  protocolWrites,
  valuesNoLaterFormAsks,
  writtenAfter,
} from './stageWrites.ts';
import type { EntityConstraints } from './types.ts';
import { valueKey } from './uniqueRegistry.ts';

type RequiredCounts = {
  node: NodeCounts;
  /**
   * The edge types that some stage may create. No stage requires an edge: a
   * participant may answer "no" for every pair of a census, and draw no edge
   * on a Sociogram or a Network Composer. So the fewest edges that a run must
   * create is none, and no edge is counted.
   */
  edge: ReadonlySet<string>;
};

/**
 * The people that one stage must add, of one node type.
 *
 * Roster-drawn nodes are counted apart from fabricated ones because their
 * values come from rows that are shared: rows are drawn without replacement
 * across every prompt and stage, so two stages reading one roster cannot each
 * have all of it.
 */
type NodeCreation = {
  /** The fewest people the stage must add (`requiredNodeCount`). */
  count: number;
  stageIndex: number;
  /**
   * The variables that the stage asks, in a field that its form always
   * shows, of every person that it adds through any prompt
   * (`nodeVariablesAskedOnCreation`), or the conservative whole-type
   * fallback.
   */
  writes: ReadonlySet<string> | 'all';
  /**
   * The variables that the stage asks, in a field that its form always
   * shows, of every person whom a participant adds through its form or
   * quick-add field (`nodeVariablesAskedOnCreation`). These are `writes`,
   * except on a stage with a data file's panel, whose people from the panel
   * are asked nothing. The generator makes up the people whom it does not take
   * from a row, so it asks them these.
   */
  askedThroughForm: ReadonlySet<string> | 'all';
  /**
   * For a roster that has no rows, the values that it gives every person
   * that the generator makes up for it, through any prompt: the attributes
   * of its column mapping, less those that the prompt gives. No form checks
   * them, but the `unique` rule of a later form reads every person's value,
   * so they are counted where a later stage must ask one of them
   * ({@link nodeCountFor}).
   */
  given?: ReadonlySet<string>;
};

type NodeTally = {
  /** From stages nothing external bounds. */
  fabricated: NodeCreation[];
  /** For each roster-bounded stage, its drawable rows and the fewest people it must add from them. */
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
 * counts every row of that type — see {@link requiredEntityCounts}.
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

/** The parts of a codebook the edge type rules read. */
type EdgeRulesCodebook = Parameters<typeof edgeTypeAllowsAnyPair>[0];

/**
 * The values that a roster with no rows gives every person that the
 * generator makes up for it, through any of its prompts (`NodeCreation.given`).
 * These are drawn as `createNodesForStage` draws them: the mapped attributes,
 * less those that the prompt gives, whose one value is counted with the
 * prompt's values instead.
 */
function madeUpRosterValues(
  stage: StageOfType<'NameGeneratorRoster'>,
): ReadonlySet<string> {
  return intersectionOf(
    stage.prompts.map((prompt) => {
      const fixed = promptFixedValues(prompt);
      return new Set(
        [...nodeVariablesDrawnOnCreation(stage, prompt)].filter(
          (id) => !(id in fixed),
        ),
      );
    }),
  );
}

/** The variables that every set of `sets` names: none when there are none. */
function intersectionOf(
  sets: readonly ReadonlySet<string>[],
): ReadonlySet<string> {
  const [first, ...rest] = sets;
  if (first === undefined) return new Set();
  return new Set(
    [...first].filter((id) => rest.every((other) => other.has(id))),
  );
}

/**
 * What a name generator asks of every person that it adds, whichever prompt
 * adds them: the fields that its form always shows, or every variable where
 * no prompt declares a collection (`declaresNodeCollection`). A Network
 * Composer asks the quick-add field and form of the node entry of `nodeType`.
 */
function askedOfEveryPerson(
  stage: NodeCreationStage,
  protocol: ReturnType<typeof protocolWrites>,
  nodeType: string,
): ReadonlySet<string> | 'all' {
  if (stage.type === 'NetworkComposer') {
    return nodeVariablesAskedOnCreation(stage, protocol, false, nodeType)
      .always;
  }
  if (stage.type === 'NameGeneratorRoster') return new Set();
  // A prompt that declares no collection asks every variable, so it asks
  // whatever the others ask too.
  const declares = stage.prompts.some((prompt) =>
    declaresNodeCollection(stage, prompt),
  );
  return declares || stage.prompts.length === 0
    ? nodeVariablesAskedOnCreation(stage, protocol).always
    : 'all';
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

/** Per node type, the tallies {@link nodeCountFor} combines. */
export type NodeCounts = Map<string, NodeTally>;

function isNodeCreationStage(stage: Stage): stage is NodeCreationStage {
  return (
    stage.type === 'NameGenerator' ||
    stage.type === 'NameGeneratorQuickAdd' ||
    stage.type === 'NameGeneratorRoster' ||
    stage.type === 'NetworkComposer'
  );
}

function tallyFor(tallies: NodeCounts, nodeType: string): NodeTally {
  const existing = tallies.get(nodeType);
  if (existing) return existing;

  const tally: NodeTally = {
    fabricated: [],
    rosterStages: [],
    asked: new Map(),
  };
  tallies.set(nodeType, tally);
  return tally;
}

/**
 * Which of a node type's people hold a value of one of `variableIds` that a
 * `unique` rule of them reads: `fabricated` says it of the people that one
 * stage adds without rows, and `roster` of the people that a roster adds from
 * its rows (`asked`, where a later form asks one of them of every person;
 * `holding`, where only the people that a later stage adds are asked, and
 * the rows' values are read by their rule).
 *
 * The people that a stage adds hold a value where it asks one of them in a
 * field that its form always shows, or a later form asks one of them of every
 * person who exists by then. A roster with no rows gives the people that the
 * generator makes up a value for each mapped attribute, which is read where a
 * later stage that must add people asks one of them.
 */
function holdersOf(
  tally: NodeTally,
  variableIds: readonly string[],
): {
  fabricated: (creation: NodeCreation) => boolean;
  roster: (stageIndex: number) => 'asked' | 'holding' | undefined;
} {
  const names = (variables: ReadonlySet<string> | 'all'): boolean =>
    variables === 'all' || variableIds.some((id) => variables.has(id));

  // The last stage that asks one of them on the people who were there before
  // it ran, and the last that must ask one of them on the people that it adds.
  let askedAt = -1;
  for (const id of variableIds) {
    const at = tally.asked.get(id);
    if (at !== undefined) askedAt = Math.max(askedAt, at);
  }
  let askedOnCreationAt = -1;
  for (const { count, stageIndex, writes } of tally.fabricated) {
    if (count > 0 && names(writes)) {
      askedOnCreationAt = Math.max(askedOnCreationAt, stageIndex);
    }
  }

  return {
    fabricated: ({ stageIndex, writes, given }) =>
      names(writes) ||
      stageIndex <= askedAt ||
      (stageIndex < askedOnCreationAt && given !== undefined && names(given)),
    roster: (stageIndex) =>
      stageIndex <= askedAt
        ? 'asked'
        : stageIndex < askedOnCreationAt
          ? 'holding'
          : undefined,
  };
}

/**
 * How many distinct values of `variableIds` the people of `type` must hold
 * between them in every interview — one variable, or every member of a group
 * held to a single value. Only the stages after `after` are counted.
 *
 * Each stage is counted at the fewest people that it must add
 * (`requiredNodeCount`), not the most that it can: a protocol is refused only
 * when no interview can be completed, and a participant may add only the
 * people that a stage requires. A stage's people are counted where they hold
 * a value (`holdersOf`): the interview checks a variable's `unique` rule only
 * when a form that shows its field is submitted (`StageWrite`). A value that
 * a prompt gives is not counted.
 *
 * The people of a roster with rows are counted by {@link rosterCarrierCount},
 * which counts them as the rows the run could actually draw rather than as the
 * rows it was handed, read across `rowIds` (the whole equality group, where it
 * differs).
 */
export function nodeCountFor(
  counts: NodeCounts,
  type: string,
  variableIds: readonly string[],
  rowIds: readonly string[] = variableIds,
  after = -1,
): number {
  const tally = counts.get(type);
  if (tally === undefined) return 0;
  const holders = holdersOf(tally, variableIds);

  let fabricated = 0;
  for (const creation of tally.fabricated) {
    if (creation.stageIndex > after && holders.fabricated(creation)) {
      fabricated += creation.count;
    }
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
    if (stageIndex <= after) continue;
    const use = holders.roster(stageIndex);
    if (use === 'asked') {
      addRosterRows(asked, pool);
      askedDrawn += drawn;
    } else if (use === 'holding') {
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

/**
 * Whether the people that the stage at `stageIndex` adds, of `type`, hold a
 * value of one of `variableIds` that a `unique` rule of them reads
 * (`holdersOf`). The generator adds no more of them than the values left
 * allow.
 */
export function stageAddsHolders(
  counts: NodeCounts,
  type: string,
  variableIds: readonly string[],
  stageIndex: number,
): boolean {
  const tally = counts.get(type);
  if (tally === undefined) return false;
  const holders = holdersOf(tally, variableIds);
  return (
    tally.fabricated.some(
      (creation) =>
        creation.stageIndex === stageIndex && holders.fabricated(creation),
    ) ||
    tally.rosterStages.some(
      (roster) =>
        roster.stageIndex === stageIndex &&
        holders.roster(stageIndex) !== undefined,
    )
  );
}

/**
 * Whether the stage at `stageIndex` asks one of `variableIds`, in a field
 * that its form always shows, of the people of `type` whom it adds without a
 * row (`NodeCreation.askedThroughForm`). The generator makes up no more of
 * them than the values left allow.
 */
export function stageAsksMadeUpPeople(
  counts: NodeCounts,
  type: string,
  variableIds: readonly string[],
  stageIndex: number,
): boolean {
  return (counts.get(type)?.fabricated ?? []).some(
    ({ stageIndex: at, askedThroughForm }) =>
      at === stageIndex &&
      (askedThroughForm === 'all' ||
        variableIds.some((id) => askedThroughForm.has(id))),
  );
}

/**
 * The fewest people of `type` that the stage at `stageIndex` must add
 * without a row (`requiredNodeCount`).
 */
export function requiredAddedAt(
  counts: NodeCounts,
  type: string,
  stageIndex: number,
): number {
  let count = 0;
  for (const creation of counts.get(type)?.fabricated ?? []) {
    if (creation.stageIndex === stageIndex) count += creation.count;
  }
  return count;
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
 * The people of each node type that a protocol's stages must add in every
 * interview, used to decide `unique` feasibility, and the edge types that
 * they may create.
 *
 * Every stage is counted at the fewest people that it must add
 * (`requiredNodeCount`): its `minNodes`, or none where it declares none. A
 * participant may add only those people, and a protocol is refused only when
 * no interview can be completed. The generator adds more people only where
 * the values left allow it (`createNodesForStage`). Node counts sum across
 * stages producing the same type, since a `unique` constraint spans the whole
 * run.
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
 * entry makes up its people, one with an empty entry produces nothing, and
 * one with rows produces at most that many.
 *
 * `nodeConstraints` is what tells a row the run could draw from one it could
 * not: a row whose own values the type's rules already reject builds no node on
 * any seed — see {@link drawableRosterRows}. It is asked only of the node types
 * a roster stage draws people of, and omitting it counts every row.
 *
 * `askedAfter` says which variables the forms after each stage ask, which
 * decides the values that a roster row is judged by (`valuesNoLaterFormAsks`).
 * It is read from `stages` unless a caller that counts only the first stages of
 * a protocol gives the one read from the whole protocol, since a form after the
 * counted stages still lets the participant change a row's value.
 *
 * `codebook` supplies each edge type's endpoint rules: a stage creates no
 * edge of a type whose rules allow no pair of the node types that it pairs.
 * Without a codebook every edge type is read as unrestricted.
 */
export function requiredEntityCounts(
  stages: Stage[],
  config: GenerationConfig,
  externalData?: Record<string, NcNode[]>,
  nodeConstraints?: NodeConstraintsFor,
  respectSkipLogicAndFiltering = false,
  codebook?: EdgeRulesCodebook,
  askedAfter: AskedAfter = writtenAfter(stages, new Set(stages)),
): RequiredCounts {
  const node: NodeCounts = new Map();
  const edge = new Set<string>();

  const constraintsByType = new Map<string, EntityConstraints | undefined>();
  /**
   * A roster stage's drawable rows, keeping `externalData`'s three-way meaning:
   * `undefined` is a stage with no roster entry, which makes up its people.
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

  /** Whether an edge of `edgeType` may join any pair of `nodeTypes`. */
  const mayCreate = (edgeType: string, nodeTypes: readonly string[]) =>
    nodeTypes.length > 0 &&
    (codebook === undefined ||
      edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes));

  const protocol = protocolWrites(stages);
  for (let stageIndex = 0; stageIndex < stages.length; stageIndex++) {
    const stage = stages[stageIndex]!;
    if (isNodeCreationStage(stage)) {
      // A Network Composer adds people of each of its node entries' types.
      const nodeTypes =
        stage.type === 'NetworkComposer'
          ? (getStageNodeTypes(stage) ?? [])
          : [getSingleStageNodeType(stage)].filter(
              (type): type is string => type !== undefined,
            );
      // A stage adds at most its ceiling, so it must add no more than that.
      const required = Math.min(
        requiredNodeCount(stage, respectSkipLogicAndFiltering),
        getNodeCountBounds(stage, config).maxNodes,
      );
      // A stage without a prompt adds nobody. A Network Composer requires
      // nobody (`requiredNodeCount`), of any of its node entries' types.
      const count =
        stage.type !== 'NetworkComposer' && stage.prompts.length === 0
          ? 0
          : required;

      for (const nodeType of nodeTypes) {
        const tally = tallyFor(node, nodeType);
        // Only a roster stage is held to its rows. Every other node-creation
        // stage may fabricate, so a roster it also draws from lowers nothing.
        // Of those rows, only the ones the rules admit bound it — a pool none
        // of them can be drawn from ends the stage exactly as an exhausted one
        // does.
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
          const writes = askedOfEveryPerson(stage, protocol, nodeType);
          tally.fabricated.push({
            count,
            stageIndex,
            writes,
            askedThroughForm:
              writes === 'all' || stage.type === 'NameGeneratorRoster'
                ? writes
                : nodeVariablesAskedOnCreation(stage, protocol, true, nodeType)
                    .always,
            ...(stage.type === 'NameGeneratorRoster'
              ? { given: madeUpRosterValues(stage) }
              : {}),
          });
        } else {
          tally.rosterStages.push({
            stageIndex,
            drawn: Math.min(count, pool.length),
            pool,
          });
        }
      }

      if (
        stage.type === 'NetworkComposer' &&
        createsEdges(config.networkComposerEdgeProbability)
      ) {
        // Mirrors `handleNetworkComposer`'s read exactly (no `entity` check).
        for (const edgeDef of stage.edges ?? []) {
          const edgeType = edgeDef.subject?.type;
          if (edgeType !== undefined && mayCreate(edgeType, nodeTypes)) {
            edge.add(edgeType);
          }
        }
      }
      continue;
    }

    if (
      stage.type === 'DyadCensus' ||
      stage.type === 'OneToManyDyadCensus' ||
      stage.type === 'TieStrengthCensus'
    ) {
      // A census whose configured probability cannot rise above zero creates
      // nothing at all.
      if (!createsEdges(config.censusEdgeProbability)) continue;
      // Each prompt pairs the nodes of its own node types.
      for (const prompt of stage.prompts) {
        const edgeType = prompt.createEdge;
        if (edgeType && mayCreate(edgeType, censusPromptNodeTypes(prompt))) {
          edge.add(edgeType);
        }
      }
      continue;
    }

    if (stage.type === 'Sociogram') {
      if (!createsEdges(config.sociogramEdgeProbability)) continue;
      const nodeTypes = getStageNodeTypes(stage) ?? [];
      for (const prompt of stage.prompts) {
        const edgeType = prompt.edges?.create;
        if (edgeType && mayCreate(edgeType, nodeTypes)) edge.add(edgeType);
      }
    }
  }

  for (const [nodeType, askers] of lastExistingAskerByType(
    stages,
    respectSkipLogicAndFiltering,
  )) {
    tallyFor(node, nodeType).asked = askers;
  }

  return { node, edge };
}
