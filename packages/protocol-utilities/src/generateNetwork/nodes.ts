import { v4 as uuid } from 'uuid';

import type { AdditionalAttributes, Stage } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import {
  claimFixedValues,
  definedAttributesOf,
  drawAnswers,
  generateAttributesForEntity,
  releaseRosterValues,
  reserveRosterValues,
  rosterRowIsDrawable,
  rosterRowIsHeldBack,
} from './attributes.ts';
import type { GenerationConfig } from './config.ts';
import { ruleBrokenByFixedValues } from './constraints/brokenRules.ts';
import {
  completionCheckFor,
  type EntityScopeRef,
} from './constraints/generateEntityAttributes.ts';
import {
  declaresNodeCollection,
  nodeVariablesDrawnOnCreation,
  valuesNoLaterFormAsks,
} from './constraints/stageWrites.ts';
import type { EntityConstraints } from './constraints/types.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';
import type { GenerationContext, StageOfType } from './context.ts';
import { getSingleStageNodeType } from './subject.ts';

/**
 * Node-subject stages that fabricate nodes: the three name-generator variants
 * and NetworkComposer (a from-scratch builder).
 */
export type NodeCreationStage = StageOfType<
  | 'NameGenerator'
  | 'NameGeneratorQuickAdd'
  | 'NameGeneratorRoster'
  | 'NetworkComposer'
>;

/**
 * Minimal prompt shape node creation needs: an id (for `promptIDs`) and any
 * additional attributes to stamp onto created nodes. NetworkComposer, which is
 * promptless, passes a synthetic `{ id }`.
 */
type NodeDrawPrompt = {
  id?: string;
  additionalAttributes?: AdditionalAttributes;
};

/**
 * The form that settles each person that a stage makes up, before the person
 * is built (`createNodesForStage`).
 */
export type CreationForm = Readonly<{
  /**
   * The variables that the form asks. The interview stores a new person's
   * answers over the values that the prompt gives (`NodeForm` in
   * `@codaco/interview`), so the prompt's value for a variable that the form
   * asks is not held while the form is answered: the form's answer replaces
   * it, and it stays only where the form leaves that field without an
   * answer (`answerForm`).
   */
  asks: ReadonlySet<string>;
  /**
   * Settles the attributes of the person, given the person's id, the nodes
   * that this call built before it (not yet in the network), `draw`, which
   * draws the variables it is given, except those that the person holds
   * without the form, with the rules that compare them with another variable
   * reading `answers`, and the rules of `shown`, the answers that the form
   * shows; and the prompt's values for variables that the form asks
   * (`given`), and `restore`, which gives the person those of them that the
   * form leaves without an answer.
   */
  settle: (
    owner: string,
    attributes: Record<string, VariableValue>,
    earlier: readonly NcNode[],
    draw: (
      variables: ReadonlySet<string>,
      answers: Readonly<Record<string, VariableValue>>,
      shown: ReadonlySet<string>,
    ) => ReadonlySet<string>,
    given: Readonly<Record<string, VariableValue>>,
    restore: (values: Readonly<Record<string, VariableValue>>) => void,
  ) => void;
}>;

/**
 * Roster state for a name-generator stage.
 *
 * `pool` is the stage's unfiltered roster rows; the drawable rows are those in
 * `pool` not already in `used`. Presence of `pool` is load-bearing and
 * three-way: `undefined` means "no roster known" (the stage had no external
 * data entry), an empty array means "roster known to be empty" (the asset
 * resolved and parsed but yielded no rows, or a panel filtered them all out),
 * and a non-empty array is a roster with rows. A `NameGeneratorRoster` stage
 * fabricates only in the first case; a known-empty or exhausted roster produces
 * zero nodes. See `createNodesForStage`.
 */
export type RosterDraw = {
  pool?: NcNode[];
  /**
   * Roster rows already drawn, shared across all prompts and stages.
   *
   * Keyed by primary key, and read both to build a call's drawable pool and
   * again for every candidate that call judges — so a key drawn earlier in the
   * same draw turns away the rows repeating it, exactly as a key drawn by an
   * earlier stage does. One key admits one node per run: the interview's roster
   * excludes every entry sharing a key the moment one of them is added, and its
   * session reducer refuses a second node arriving under a key the network
   * already holds. Which of the rows a caller gave one key is drawn is settled
   * by the walk rather than by their order — see `createNodesForStage`.
   */
  used: Set<string>;
  /** Whether the stage may fabricate nodes beyond the roster. */
  allowFabrication: boolean;
};

function getPromptAdditionalAttributes(
  additional: AdditionalAttributes | undefined,
): Record<string, boolean> {
  if (!additional) return {};
  return additional.reduce<Record<string, boolean>>(
    (acc, { variable, value }) => ({ ...acc, [variable]: value }),
    {},
  );
}

/**
 * The values that prompts' `additionalAttributes` can write onto nodes, keyed
 * by variable id and then by the value's registry key. See
 * {@link countPromptFixedValues}.
 */
export type PromptFixedValues = Map<
  string,
  Map<string, Readonly<{ value: VariableValue }>>
>;

/** The name-generator variants, the only stages whose prompts fix a value. */
type PromptedNodeStage = StageOfType<
  'NameGenerator' | 'NameGeneratorQuickAdd' | 'NameGeneratorRoster'
>;

function isPromptedNodeStage(stage: Stage): stage is PromptedNodeStage {
  return (
    stage.type === 'NameGenerator' ||
    stage.type === 'NameGeneratorQuickAdd' ||
    stage.type === 'NameGeneratorRoster'
  );
}

/**
 * The most nodes the prompt at `index` can create when the stage fabricates.
 *
 * `createNodesForStage` counts every prompt of a stage against one `maxNodes`
 * and draws at least `minNodes` of whatever that ceiling still leaves, so by
 * the time the prompt at `index` is reached the stage has already spent at
 * least `min(index * minNodes, maxNodes)`. Where that is the whole ceiling the
 * prompt returns before it draws — on every seed, not only on the ones where
 * the prompts before it drew generously — and its `additionalAttributes` reach
 * no node at all.
 *
 * This is the reachability test of a prompt (`promptCanDraw`).
 */
function fabricatedPromptNodeCeiling(
  index: number,
  { minNodes, maxNodes }: { minNodes: number; maxNodes: number },
): number {
  return Math.max(maxNodes - Math.min(index * minNodes, maxNodes), 0);
}

function promptCanDraw(
  index: number,
  bounds: { minNodes: number; maxNodes: number },
): boolean {
  return fabricatedPromptNodeCeiling(index, bounds) > 0;
}

/**
 * The values that prompts' `additionalAttributes` can write onto nodes, keyed
 * by node type, which the draw holds back from the stages that run before
 * them (`reservePromptFixedValues`).
 *
 * A prompt that the stage's node ceiling leaves nothing for writes its values
 * onto no node: a fabricating stage spends at least its minimum on every
 * prompt before it. A roster stage is the one place a prompt's value can fail
 * to land: the row's own value for the variable wins there (see
 * `createNodesForStage`), so a value is counted only where some row leaves the
 * variable unset.
 */
export function countPromptFixedValues(
  stages: Stage[],
  config: GenerationConfig,
  externalData: Record<string, NcNode[]> | undefined,
): Map<string, PromptFixedValues> {
  const byType = new Map<string, PromptFixedValues>();

  for (const stage of stages) {
    if (!isPromptedNodeStage(stage)) continue;

    const nodeType = getSingleStageNodeType(stage);
    if (nodeType === undefined) continue;

    const bounds = getNodeCountBounds(stage, config);
    const { maxNodes } = bounds;
    const pool =
      stage.type === 'NameGeneratorRoster'
        ? externalData?.[stage.id]
        : undefined;
    // NameGenerator and QuickAdd may fabricate even when they were handed
    // rows. Roster does so only for its deliberate missing-entry fallback.
    const fabricates =
      stage.type !== 'NameGeneratorRoster' || pool === undefined;

    const forType: PromptFixedValues = byType.get(nodeType) ?? new Map();

    for (const [index, prompt] of stage.prompts.entries()) {
      const promptCeiling = fabricatedPromptNodeCeiling(index, bounds);
      // A fabricating stage spends at least its minimum on every predecessor,
      // so its capacity runs out for good. A row-bound roster may draw fewer
      // than its minimum under one prompt and still reach a later one.
      if (fabricates && promptCeiling === 0) break;

      for (const { variable, value } of prompt.additionalAttributes ?? []) {
        const carriers =
          !fabricates && pool
            ? Math.min(
                maxNodes,
                pool.filter(
                  (row) =>
                    row[entityAttributesProperty][variable] === undefined,
                ).length,
              )
            : promptCeiling;
        if (carriers === 0) continue;

        const forVariable =
          forType.get(variable) ??
          new Map<string, Readonly<{ value: VariableValue }>>();
        // Keyed as the registry keys it, so the same values are held back
        // that the registry would judge equal.
        forVariable.set(valueKey(value), { value });
        forType.set(variable, forVariable);
      }
    }

    if (forType.size > 0) byType.set(nodeType, forType);
  }

  return byType;
}

/** The values that one prompt gives every node it creates, and the prompt. */
type PromptFixedAssignment = Readonly<{
  stageIndex: number;
  promptIndex: number;
  values: Record<string, VariableValue>;
}>;

/**
 * The values one prompt's `additionalAttributes` write onto every node it
 * creates, keyed by node type, for the prompts whose whole set is certain to
 * land together.
 *
 * A value the protocol fixes leaves the draw nothing to choose, so it either
 * satisfies the rules as the protocol states it or nothing can make it —
 * decidable before any drawing. That holds of one value against its own rules
 * as much as of a pair against a rule spanning them, so a prompt fixing a
 * single variable is carried here too.
 *
 * A roster stage holding rows is left out. A row's own value wins over the
 * prompt's there, so which of a prompt's values reach one node depends on the
 * row drawn — data rather than protocol, settled at the draw by passing the row
 * over. A roster stage with no rows fabricates every node it makes, so its
 * prompt's values all land and it is counted here like any other.
 *
 * A prompt the stage's node ceiling leaves nothing for is left out too. Its
 * values are written onto no node on any seed, so nothing the protocol says
 * about them can be broken — see {@link promptCanDraw}.
 */
export function collectPromptFixedAssignments(
  stages: Stage[],
  config: GenerationConfig,
  externalData: Record<string, NcNode[]> | undefined,
): Map<string, PromptFixedAssignment[]> {
  const byType = new Map<string, PromptFixedAssignment[]>();

  for (const [stageIndex, stage] of stages.entries()) {
    if (!isPromptedNodeStage(stage)) continue;
    if (
      stage.type === 'NameGeneratorRoster' &&
      externalData?.[stage.id] !== undefined
    ) {
      continue;
    }

    const nodeType = getSingleStageNodeType(stage);
    if (nodeType === undefined) continue;

    const bounds = getNodeCountBounds(stage, config);

    for (const [index, prompt] of stage.prompts.entries()) {
      if (!promptCanDraw(index, bounds)) break;

      const additional = prompt.additionalAttributes ?? [];
      if (additional.length === 0) continue;

      const values: Record<string, VariableValue> = {};
      for (const { variable, value } of additional) values[variable] = value;

      const forType = byType.get(nodeType) ?? [];
      forType.push({ stageIndex, promptIndex: index, values });
      byType.set(nodeType, forType);
    }
  }

  return byType;
}

/**
 * Applies one hold to every `unique` value the rows of a stage's external data
 * carry, if the stage draws people from external data at all.
 */
function applyStageRosterHold(
  ctx: GenerationContext,
  stage: Stage,
  apply: (
    ctx: GenerationContext,
    ref: EntityScopeRef,
    rows: readonly NcNode[],
  ) => void,
): void {
  if (!isPromptedNodeStage(stage)) return;

  const rows = ctx.externalData?.[stage.id];
  if (rows === undefined || rows.length === 0) return;

  const nodeType = getSingleStageNodeType(stage);
  if (nodeType === undefined) return;

  apply(ctx, { entity: 'node', type: nodeType }, rows);
}

/**
 * Holds back every `unique` value a roster row carries, for every stage that
 * draws people from external data and before any stage draws.
 *
 * A row is a real person the run may still add, carrying values the researcher
 * supplied rather than ones the registry issued. Held only while the row's own
 * stage was drawing, that guards nothing against the stages before it: a
 * fabricated node takes the value first, the row is then a duplicate of what
 * the network already holds, and `rosterRowIsDrawable` passes it over for good
 * — so the roster the protocol was written around loses a person that a
 * different draw would have left room for. The rows are data the run is given
 * up front, exactly as a prompt's `additionalAttributes` are protocol given up
 * front, so they are kept out of the earlier draws' way the same way.
 *
 * Reserved rather than claimed for the reason `reservePromptFixedValues` gives:
 * a row the draw never reaches holds nothing, and a draw left with nowhere else
 * to go takes a reserved value anyway.
 */
export function reserveExternalRosterValues(
  ctx: GenerationContext,
  stages: Stage[],
): void {
  for (const stage of stages) {
    applyStageRosterHold(ctx, stage, reserveRosterValues);
  }
}

/**
 * Gives a stage's roster hold back, once the stage has had its chance to draw.
 *
 * Rows are drawn per stage — `externalData` is keyed by stage id — so once a
 * stage is behind the run its undrawn rows are people nobody is waiting for,
 * and holding their values any longer would narrow every draw that follows for
 * nothing. A row that was drawn keeps its value through the claim made when it
 * arrived, so it needs no hold either. Each stage holds separately, so a stage
 * still to come that lists the same row keeps its own.
 *
 * A stage the run never reaches — skipped over by a skip-logic destination, or
 * past the point a simulated drop-out ended the interview — keeps its hold, as
 * a prompt whose stage is never reached keeps the one `reservePromptFixedValues`
 * took. Neither refuses a draw anything: a reservation only redirects.
 */
export function releaseExternalRosterValues(
  ctx: GenerationContext,
  stage: Stage,
): void {
  applyStageRosterHold(ctx, stage, releaseRosterValues);
}

/**
 * How the run can use a roster row: `completes` for a row the draw can build a
 * whole node around, `heldBack` for such a row with a `unique` value that
 * another node holds for an answer that a later stage may ask it
 * (`rosterRowIsHeldBack`), `leavesBlank` for a row the network can take
 * although the draw would have to leave an answer blank, and `undefined` for
 * a row the network cannot take.
 */
type RosterRowUse = 'completes' | 'heldBack' | 'leavesBlank' | undefined;

/**
 * Takes a roster row the run can use from the drawable window `pool[from..]`,
 * swapping it into `pool[from]` so drawn rows stay behind the window.
 *
 * The participant chooses whom to add, so a row that the draw can complete is
 * taken first, then one that the draw can complete although another node
 * holds one of its values for a later answer, and then one that leaves an
 * answer blank. Each is taken only when the window holds no row of the kinds
 * before it: a roster stage adds its people from its rows, and the interview
 * does not let the participant add fewer than the stage's minimum.
 *
 * The starting point is random, as an undrawn pool is drawn in random order,
 * and the search walks on from there — so a pool with nothing to pass over
 * consumes exactly the one random number it always did, and picks exactly the
 * row it always did. `undefined` means the window holds no row the network can
 * still take, which is a roster whose remaining values are all spoken for or
 * whose remaining rows all break a rule between values nothing draws.
 */
function takeDrawableRosterRow(
  ctx: GenerationContext,
  pool: NcNode[],
  from: number,
  useOf: (row: NcNode) => RosterRowUse,
): NcNode | undefined {
  const window = pool.length - from;
  if (window <= 0) return undefined;

  const start = ctx.valueGen.randomInt(from, pool.length - 1);
  let heldBackIndex: number | undefined;
  let blankIndex: number | undefined;

  for (let step = 0; step < window; step++) {
    const index = from + ((start - from + step) % window);
    const use = useOf(pool[index]!);
    if (use === 'completes') return takeRosterRow(pool, from, index);
    if (use === 'heldBack') heldBackIndex ??= index;
    if (use === 'leavesBlank') blankIndex ??= index;
  }

  const fallback = heldBackIndex ?? blankIndex;
  return fallback === undefined
    ? undefined
    : takeRosterRow(pool, from, fallback);
}

/** Swaps the row at `index` into `pool[from]` and returns it. */
function takeRosterRow(pool: NcNode[], from: number, index: number): NcNode {
  const row = pool[index]!;
  pool[index] = pool[from]!;
  pool[from] = row;
  return row;
}

export function getNodeCountBounds(
  stage: NodeCreationStage,
  config: GenerationConfig,
): { minNodes: number; maxNodes: number } {
  const behaviours = 'behaviours' in stage ? stage.behaviours : undefined;
  const minNodes =
    behaviours && 'minNodes' in behaviours && behaviours.minNodes !== undefined
      ? behaviours.minNodes
      : config.nodeCount.min;
  const maxNodes =
    behaviours && 'maxNodes' in behaviours && behaviours.maxNodes !== undefined
      ? behaviours.maxNodes
      : config.nodeCount.max;
  // A configured minNodes above the max is honoured by raising the ceiling to
  // meet it. `maxNodes` is also the stage's capacity, so leaving the range
  // inverted would clamp the stage below the minimum the protocol asks for.
  return { minNodes, maxNodes: Math.max(maxNodes, minNodes) };
}

/**
 * The fewest people that `stage` must add in every interview: its `minNodes`,
 * as the interview reads it (`useNodeLimits`), or none where it declares
 * none. A Network Composer requires nobody. With
 * `respectSkipLogicAndFiltering`, a stage with skip logic may be skipped, so
 * it requires nobody either.
 */
export function requiredNodeCount(
  stage: NodeCreationStage,
  respectSkipLogicAndFiltering = false,
): number {
  if (respectSkipLogicAndFiltering && stage.skipLogic !== undefined) return 0;
  const behaviours = 'behaviours' in stage ? stage.behaviours : undefined;
  return behaviours && 'minNodes' in behaviours
    ? (behaviours.minNodes ?? 0)
    : 0;
}

/**
 * The variables drawn on a person added from a row of a data file, by a
 * roster or from a panel: none.
 */
const NOTHING_DRAWN: ReadonlySet<string> = new Set();

export function createNodesForStage(
  ctx: GenerationContext,
  stage: NodeCreationStage,
  prompt: NodeDrawPrompt,
  existingNodeCount: number,
  stageNodeCount: number,
  roster: RosterDraw,
  /**
   * The form that settles each new node that is not added from a row: a name
   * generator's form answers the fields that its logic shows
   * (`formAnswers.ts`).
   */
  form?: CreationForm,
  // A Network Composer creates nodes of each of its node entries' types.
  nodeType: string | undefined = getSingleStageNodeType(stage),
  // How many to create, where the caller has drawn it from the stage's bounds
  // itself: a Network Composer's entries share them, and each entry is called
  // with the nodes that the entries before it created as `stageNodeCount`.
  drawnCount?: number,
): NcNode[] {
  if (nodeType === undefined) return [];

  const nodeTypeDef = ctx.codebook.node?.[nodeType];
  if (!nodeTypeDef) return [];

  const { minNodes, maxNodes } = getNodeCountBounds(stage, ctx.config);
  const remaining = maxNodes - stageNodeCount;
  if (remaining <= 0) return [];

  // "Has a roster" means the stage was given a roster entry at all — the key is
  // present — regardless of how many rows it holds. This three-way distinction
  // drives NameGeneratorRoster fallback: no entry (`pool` undefined) fabricates;
  // an entry that is empty (roster known empty) or exhausted by an earlier stage
  // (drawable pool empty) produces zero nodes. The drawable pool below excludes
  // rows already used.
  const hasRoster = roster.pool !== undefined;

  const pool = roster.pool
    ? roster.pool.filter((n) => !roster.used.has(n[entityPrimaryKeyProperty]))
    : [];

  const requested = Math.min(
    drawnCount ?? ctx.valueGen.randomInt(minNodes, maxNodes),
    remaining,
  );
  const available =
    hasRoster && !roster.allowFabrication
      ? Math.min(requested, pool.length)
      : requested;
  // The stage adds no more people than the values left allow for the
  // `unique` answers that they must give (`uniqueRoom`), but never fewer than
  // it requires (`requiredNodeCount`). The stage is running, so its skip
  // logic did not skip it, and it requires its `minNodes`.
  const required = Math.min(
    Math.max(requiredNodeCount(stage) - stageNodeCount, 0),
    available,
  );
  const room = ctx.room?.nodeRoom(nodeType, prompt.id);
  const count = Math.max(
    Math.min(available, room?.people ?? available),
    required,
  );
  // The people that the generator makes up are asked the stage's form, so
  // it makes up no more of them than the values left allow (`NodeRoom`).
  const madeUpRoom = room?.madeUp ?? Infinity;
  let madeUp = 0;

  const promptId = prompt.id ?? uuid();
  const additionalAttrs = getPromptAdditionalAttributes(
    prompt.additionalAttributes,
  );
  const newNodes: NcNode[] = [];
  let drawn = 0;

  const scope = { entity: 'node', type: nodeType } as const;
  const variableIds = Object.keys(nodeTypeDef.variables ?? {});
  // A creating stage fills only what that stage collects. A shared node type
  // may also carry variables collected much later; giving
  // those to a name generator would create a network no interview path can
  // produce. A roster stores only the attributes of its column mapping, so a
  // person that it makes up is drawn those and no others. An incomplete
  // fixture with no declared collection surface keeps the conservative
  // whole-type fallback.
  const stageWrites = declaresNodeCollection(stage, prompt, nodeType)
    ? nodeVariablesDrawnOnCreation(stage, prompt, nodeType)
    : new Set(variableIds);
  // A person added from a row, by a roster or from a panel, has the row's
  // values for the mapped attributes and the prompt's values, and nothing
  // drawn: the interview asks such a person nothing, and stores nothing for a
  // column that the row leaves empty (`applyColumnMapping`).
  const drawnFor = (row: NcNode | undefined): ReadonlySet<string> =>
    row === undefined ? stageWrites : NOTHING_DRAWN;
  const constraints: EntityConstraints =
    ctx.entityConstraints.node.get(nodeType) ?? new Map();

  /** Every value the node is given rather than drawn, settled before the draw. */
  const fixedValuesFor = (
    row: NcNode | undefined,
  ): Record<string, VariableValue> => {
    if (row === undefined) return { ...additionalAttrs };

    const rosterValues = row[entityAttributesProperty];
    // The roster interface lets the roster value win a collision with a
    // prompt attribute, while a name generator panel lets the prompt win.
    return roster.allowFabrication
      ? { ...rosterValues, ...additionalAttrs }
      : { ...additionalAttrs, ...rosterValues };
  };

  const canComplete = completionCheckFor(constraints);

  // The variables that a later form asks on the nodes of this type. Such a
  // form shows the row's value as the field's initial value, and the
  // participant can change it there, so a row is judged only by the values
  // that no later form asks (`valuesNoLaterFormAsks`).
  const askedLater = ctx.writtenLater?.(scope) ?? [];

  /**
   * How the rules let the run use a row, memoised by the row itself.
   *
   * The verdict is a function of the row and the prompt's own attributes, both
   * of which stand still for the whole draw, while `takeDrawableRosterRow`
   * walks the window afresh for every node it is asked for — so a pool of
   * hundreds is judged once per row here rather than once per row per node.
   *
   * Keyed by the row rather than by its primary key. Rows are data a caller
   * hands in, and hand-built data can carry one key on two rows holding
   * different values; a memo keyed that way would settle the second of them by
   * the first one's values, copying a row the rules reject into the network or
   * passing over one they accept, depending which of the two the walk reached
   * first. The row is what the assignment is read from, so it is what the
   * verdict belongs to.
   *
   * Only what the protocol settles is memoised. Whether the network can still
   * take the assignment's `unique` values is not: that changes as nodes are
   * built, and {@link rowUse} asks it afresh for every candidate.
   */
  const rowVerdicts = new WeakMap<NcNode, RosterRowUse>();
  const rulesAllow = (
    row: NcNode,
    fixed: Record<string, VariableValue>,
  ): RosterRowUse => {
    if (rowVerdicts.has(row)) return rowVerdicts.get(row);

    const standing = valuesNoLaterFormAsks(fixed, askedLater);
    // A row whose value its own rules reject, or whose values break a rule
    // between two of them or between one of them and a value the prompt fixes,
    // is passed over exactly as one repeating a `unique` value is: no draw
    // stands between those values and the finished node, so the row is simply
    // not one this protocol can use. A row that breaks nothing itself but
    // leaves the draw no value to satisfy a rule with can still be added: the
    // draw then leaves blank the answer that no value fits. Such a row is
    // taken only when no row that the draw can complete is left, and never by
    // a stage that can make up a person instead.
    const verdict: RosterRowUse =
      ruleBrokenByFixedValues(constraints, standing) !== undefined
        ? undefined
        : canComplete(standing)
          ? 'completes'
          : roster.allowFabrication
            ? undefined
            : 'leavesBlank';
    rowVerdicts.set(row, verdict);
    return verdict;
  };

  /**
   * How the run can build a node from this row (`RosterRowUse`).
   *
   * Every judgement a row is put to reads one assignment: the values the node
   * will actually be written with, which `fixedValuesFor` settles by merging
   * the row with the prompt's `additionalAttributes` in whichever order the
   * stage's interface gives them. Judging the row as it arrived instead asks
   * about values the node may never hold — a variable the prompt overrides is
   * one the row never writes — and answers both ways round: a row the network
   * could take is passed over, and a row whose finished node repeats a value
   * the registry has already issued is drawn.
   *
   * A key the run has already spent is turned away before any of that. Rows are
   * data a caller hands in, and hand-built data can put one key on two rows, but
   * a key names one person: the roster interface drops every entry sharing a key
   * as soon as one of them is added, and the session reducer refuses a second
   * node arriving under a key the network holds. Read live rather than folded
   * into `pool`, so the copy drawn is the one this walk reaches first and is
   * judged by its own values — the reading the verdict memo above already gives
   * a repeated key, where a copy the rules reject must not answer for a copy
   * they accept.
   */
  const rowUse = (row: NcNode): RosterRowUse => {
    if (roster.used.has(row[entityPrimaryKeyProperty])) return undefined;

    const fixed = fixedValuesFor(row);
    const owner = row[entityPrimaryKeyProperty];
    if (!rosterRowIsDrawable(ctx, scope, fixed, owner)) return undefined;
    const use = rulesAllow(row, fixed);
    if (use !== 'completes' || !rosterRowIsHeldBack(ctx, scope, fixed, owner)) {
      return use;
    }
    // Like a row that leaves an answer blank, a row held back is taken only
    // by a stage that cannot make up a person instead.
    return roster.allowFabrication ? undefined : 'heldBack';
  };

  for (let i = 0; i < count; i++) {
    const nodeIndex = existingNodeCount + i;

    const madeUpSpent = madeUp >= madeUpRoom;
    const wantsRosterRow =
      drawn < pool.length &&
      (!roster.allowFabrication ||
        madeUpSpent ||
        ctx.valueGen.randomFloat(0, 1) < ctx.config.rosterDrawRatio);
    const picked = wantsRosterRow
      ? takeDrawableRosterRow(ctx, pool, drawn, rowUse)
      : undefined;

    // A roster stage builds nodes only from rows, so a pool holding none the
    // network can still take ends the stage — the alternative would be
    // fabricating a person for a stage whose people all come from the roster.
    if (wantsRosterRow && picked === undefined && !roster.allowFabrication) {
      break;
    }
    // Once the values are spent, the stage takes only rows, and stops when
    // none is left, unless it has not yet added the people that it requires.
    if (picked === undefined && madeUpSpent && i >= required) break;
    if (picked === undefined) madeUp += 1;

    let primaryKey = uuid();
    const fixed = fixedValuesFor(picked);
    // A person whom the generator makes up answers the stage's form, and the
    // form's answer to a variable that the prompt gives replaces the
    // prompt's value (`CreationForm.asks`). Such a value is not held while
    // the form is answered, and is given back only where the form leaves its
    // field without an answer.
    const given: Record<string, VariableValue> = {};
    const held = definedAttributesOf(fixed);
    if (picked === undefined && form !== undefined) {
      for (const variable of form.asks) {
        const value = held[variable];
        if (value === undefined) continue;
        given[variable] = value;
        delete held[variable];
      }
    }

    if (picked) {
      drawn += 1;

      primaryKey = picked[entityPrimaryKeyProperty];
      roster.used.add(primaryKey);
    }

    // A roster row and a prompt's `additionalAttributes` settle their variables
    // before anything is drawn, so the rest of the node is generated around the
    // values it actually ends up holding. Generating first and overwriting
    // after would leave a `sameAs`, `differentFrom` or comparator spanning a
    // fixed and a drawn variable broken on the finished node. No form shows
    // those values, so their own rules are not checked (`StageWrite`): the
    // draw names no value as `checked`, and only the rules of the variables
    // that it draws compare against them.
    // The values held without a form are recorded before the draw, so an
    // answer that the draw gives a variable held equal to one of them
    // replaces the reservation that the value made for it
    // (`claimFixedValues`).
    if (Object.keys(held).length > 0) {
      claimFixedValues(ctx, scope, held, primaryKey);
    }
    const generated = generateAttributesForEntity(
      ctx,
      scope,
      nodeIndex,
      primaryKey,
      {
        existing: held,
        // The variables of `given` are drawn when the form asks them.
        only: new Set(
          variableIds.filter(
            (id) => drawnFor(picked).has(id) && !(id in fixed),
          ),
        ),
      },
    );

    const attrs: Record<string, VariableValue> = {
      ...generated,
      ...held,
    };
    // A person added from a row answers no form.
    if (picked === undefined) {
      form?.settle(
        primaryKey,
        attrs,
        newNodes,
        (variables, answers, shown) => {
          const only = new Set(
            variableIds.filter((id) => variables.has(id) && !(id in held)),
          );
          if (only.size === 0) return new Set();
          return drawAnswers(ctx, scope, nodeIndex, primaryKey, attrs, {
            existing: answers,
            only,
            // The form checks the rules of the fields that it shows. The values
            // that the node was given without a form are present, and the
            // rules of the fields compare against them, but their own rules are
            // never checked (`StageWrite`).
            checked: shown,
            answers: new Set([...shown].filter((id) => !(id in held))),
          });
        },
        given,
        (values) => {
          Object.assign(attrs, values);
          claimFixedValues(ctx, scope, values, primaryKey);
        },
      );
    }

    const node: NcNode = {
      [entityPrimaryKeyProperty]: primaryKey,
      type: nodeType,
      [entityAttributesProperty]: attrs,
      stageId: stage.id,
      promptIDs: [promptId],
    };
    newNodes.push(node);
  }

  return newNodes;
}
