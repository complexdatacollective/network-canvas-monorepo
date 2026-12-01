import { getStageLayoutUses } from '@codaco/protocol-validation';
import {
  type FocalRole,
  isDirectedEdgeType,
  resolveFocalRole,
} from '@codaco/protocol-validation/edge-type-rules';
import {
  type DyadCensusMetadataItem,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { generateAttributesForEntity } from './attributes.ts';
import {
  type EntityScopeRef,
  scopeKey,
  uniqueSlotMembers,
} from './constraints/generateEntityAttributes.ts';
import { withRuleTiedVariables } from './constraints/stageWrites.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';
import type {
  GenerationContext,
  NetworkDraft,
  SociogramWrites,
  StageOfType,
} from './context.ts';
import { createEdgesForPairs } from './edges.ts';
import { getStageFilteredEdges, getStageFilteredNodes } from './filtering.ts';
import {
  createNodesForStage,
  getNodeCountBounds,
  type RosterDraw,
} from './nodes.ts';
import {
  getEdgeSubjectType,
  getSingleStageNodeType,
  getStageNodeTypes,
} from './subject.ts';

export function handleNameGenerators(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<
    'NameGenerator' | 'NameGeneratorQuickAdd' | 'NameGeneratorRoster'
  >,
): void {
  const roster: RosterDraw = {
    pool: ctx.externalData?.[stage.id],
    used: ctx.usedRosterUids,
    allowFabrication: stage.type !== 'NameGeneratorRoster',
  };

  // A stage form needs no fill pass of its own: `createNodesForStage` fills the
  // variables this creating stage collects as it builds each node.
  let stageNodeCount = 0;
  for (const prompt of stage.prompts) {
    const newNodes = createNodesForStage(
      ctx,
      stage,
      prompt,
      draft.nodes.length,
      stageNodeCount,
      roster,
    );
    stageNodeCount += newNodes.length;
    draft.nodes.push(...newNodes);
  }
}

/**
 * Places each node at a random position in `layoutId`. A stage being edited
 * in an Architect preview may not name its layout yet, so none is written.
 */
function writeLayoutPositions(
  ctx: GenerationContext,
  nodes: readonly NcNode[],
  layoutId: string | undefined,
): void {
  if (typeof layoutId !== 'string' || layoutId === '') return;
  for (const node of nodes) {
    node[entityAttributesProperty][layoutId] = {
      x: ctx.valueGen.randomFloat(
        ctx.config.sociogramLayoutRange.min,
        ctx.config.sociogramLayoutRange.max,
      ),
      y: ctx.valueGen.randomFloat(
        ctx.config.sociogramLayoutRange.min,
        ctx.config.sociogramLayoutRange.max,
      ),
    };
  }
}

export function handleSociogram(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'Sociogram'>,
): void {
  // Nodes are placed only on a stage that lays them out: a prompt that lets
  // participants position nodes, or the automatic layout. Otherwise the stage
  // shows the positions an earlier stage gave them.
  const laysOutNodes = getStageLayoutUses(stage).some(
    ({ access }) => access === 'sets',
  );
  if (laysOutNodes) {
    for (const type of getStageNodeTypes(stage) ?? []) {
      writeLayoutPositions(
        ctx,
        getStageFilteredNodes(ctx, draft, stage, type),
        stage.layout,
      );
    }
  }

  // Only placed nodes can be tapped, so highlighting and connecting act on
  // the nodes that have a position in the layout.
  const isPlaced = (node: NcNode) =>
    node[entityAttributesProperty][stage.layout] != null;

  // Nodes of every type the stage shows, in subject order; the edge type's
  // rules decide which of them may be joined.
  const subjectNodes = (getStageNodeTypes(stage) ?? []).flatMap((type) =>
    getStageFilteredNodes(ctx, draft, stage, type).filter(isPlaced),
  );

  const writes: SociogramWrites = { edges: [], attributes: new Map() };
  draft.sociogramWrites.set(stage.id, writes);

  for (const prompt of stage.prompts) {
    const createdEdgeType = prompt.edges?.create;
    if (createdEdgeType !== undefined) {
      const { created } = createEdgesForPairs(
        ctx,
        subjectNodes,
        createdEdgeType,
        ctx.valueGen.randomFloat(
          ctx.config.sociogramEdgeProbability.min,
          ctx.config.sociogramEdgeProbability.max,
        ),
        draft.edges,
      );
      // Reused pairs need nothing written: `toggleEdge` only adds or deletes,
      // and the Sociogram collects no variable of its own on an edge.
      const createdEdges = created.map(({ edge }) => edge);
      draft.edges.push(...createdEdges);
      writes.edges.push(...createdEdges);
    }
    // Tapping a node toggles the attribute its type's highlight entry names,
    // so the synthetic walk settles each entry's attribute on the nodes of
    // that entry's type.
    for (const entry of prompt.highlight ?? []) {
      const nodes = getStageFilteredNodes(ctx, draft, stage, entry.type).filter(
        isPlaced,
      );
      const before = nodes.map((node) => ({
        ...node[entityAttributesProperty],
      }));
      highlightNodes(ctx, nodes, entry.type, entry.variable);
      nodes.forEach((node, index) => {
        recordAttributeWrites(writes, node, before[index]!);
      });
    }
  }
}

/** Records each attribute `node` no longer has as it was in `before`. */
function recordAttributeWrites(
  writes: SociogramWrites,
  node: NcNode,
  before: Record<string, VariableValue>,
): void {
  const after = node[entityAttributesProperty];
  let recorded = writes.attributes.get(node);
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] === after[key]) continue;
    if (recorded === undefined) {
      recorded = new Map();
      writes.attributes.set(node, recorded);
    }
    const earlier = recorded.get(key);
    recorded.set(key, {
      before: earlier === undefined ? before[key] : earlier.before,
      written: after[key],
    });
  }
}

function highlightNodes(
  ctx: GenerationContext,
  nodes: readonly NetworkDraft['nodes'][number][],
  nodeType: string,
  highlightVariable: string,
): void {
  const nodeTypeDef = ctx.codebook.node?.[nodeType];
  const scope: EntityScopeRef = { entity: 'node', type: nodeType };
  const connected = withRuleTiedVariables(
    nodeTypeDef?.variables,
    new Set([highlightVariable]),
  );
  const highlightRules = ctx.entityConstraints.node
    .get(nodeType)
    ?.get(highlightVariable)?.constraints;
  const requiresConstraintDraw =
    connected.size > 1 || highlightRules?.unique === true;

  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    const node = nodes[nodeIndex]!;
    if (!requiresConstraintDraw) {
      node[entityAttributesProperty][highlightVariable] =
        ctx.valueGen.randomFloat(0, 1) <
        ctx.config.sociogramHighlightProbability;
      continue;
    }

    // A highlight is a write onto an existing node. When its variable is
    // tied to another value, or is unique across nodes, redraw the whole
    // connected component so both the finished attributes and the unique
    // registry continue to describe the same valid assignment.
    Object.assign(
      node[entityAttributesProperty],
      generateAttributesForEntity(ctx, scope, nodeIndex, {
        existing: existingForRegeneration(node, connected),
        only: connected,
      }),
    );
    clearOutOfBandWrites(node, connected);
  }
}

/**
 * The nodes a census pairs: those of every type the stage shows, in subject
 * order. The edge type's rules decide which of them may be joined, and in
 * which direction; `createEdgesForPairs` walks each pair they allow, both
 * directions of a directed type, so each metadata tuple keeps the source
 * before the target. A One-to-Many prompt walks only the pairs that it asks
 * about: see `oneToManyAsksAbout`.
 */
function censusNodes(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<
    'DyadCensus' | 'OneToManyDyadCensus' | 'TieStrengthCensus'
  >,
): NcNode[] {
  return (getStageNodeTypes(stage) ?? []).flatMap((type) =>
    getStageFilteredNodes(ctx, draft, stage, type),
  );
}

/**
 * Whether a One-to-Many prompt asks about an edge from `source` to `target`:
 * one of the two is of a focal type of the prompt, at the end of the edge that
 * `resolveFocalRole` gives that type on the stage. An undirected edge has no
 * ends, so either node being of a focal type is enough.
 */
function oneToManyAsksAbout(
  ctx: GenerationContext,
  stage: StageOfType<'OneToManyDyadCensus'>,
  prompt: StageOfType<'OneToManyDyadCensus'>['prompts'][number],
): (source: NcNode, target: NcNode) => boolean {
  const stageTypes = getStageNodeTypes(stage) ?? [];
  const focalTypes = prompt.focalTypes ?? stageTypes;
  const roleOf = (type: string): FocalRole | undefined =>
    focalTypes.includes(type)
      ? resolveFocalRole(
          ctx.codebook,
          prompt.createEdge,
          type,
          stageTypes,
          prompt.focalRole === 'target' ? 'target' : 'source',
        )
      : undefined;
  if (!isDirectedEdgeType(ctx.codebook, prompt.createEdge)) {
    return (source, target) =>
      roleOf(source.type) !== undefined || roleOf(target.type) !== undefined;
  }
  return (source, target) =>
    roleOf(source.type) === 'source' || roleOf(target.type) === 'target';
}

export function handleDyadCensus(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'DyadCensus' | 'OneToManyDyadCensus'>,
  stageIndex: number,
): void {
  const subjectNodes = censusNodes(ctx, draft, stage);

  // Both answers, as DyadCensus records them: a "yes" writes
  // `[promptIndex, a, b, true]` alongside the edge it may or may not have had
  // to create, and a "no" writes the same tuple with `false`. A pair reusing a
  // sibling prompt's edge is a "yes" — the interface pre-selects it from the
  // shared graph — so it belongs here rather than among the negatives, and
  // without it a resumed synthetic session would read that pair as unanswered.
  //
  // OneToManyDyadCensus shares this handler but records no stage metadata of
  // its own in the runtime, so its tuples are inert. Left as they were: the
  // divergence predates this and removing it is not a question about duplicate
  // edges.
  const responses: DyadCensusMetadataItem[] = [];
  for (let promptIndex = 0; promptIndex < stage.prompts.length; promptIndex++) {
    const createEdgeType = stage.prompts[promptIndex]!.createEdge;
    if (!createEdgeType) continue;

    const probability = ctx.valueGen.randomFloat(
      ctx.config.censusEdgeProbability.min,
      ctx.config.censusEdgeProbability.max,
    );
    const { created, reused, negativeIndices } = createEdgesForPairs(
      ctx,
      subjectNodes,
      createEdgeType,
      probability,
      draft.edges,
      stage.type === 'OneToManyDyadCensus'
        ? oneToManyAsksAbout(ctx, stage, stage.prompts[promptIndex]!)
        : undefined,
    );
    draft.edges.push(...created.map(({ edge }) => edge));

    for (const { indices } of [...created, ...reused]) {
      const [a, b] = indices;
      responses.push([
        promptIndex,
        subjectNodes[a]![entityPrimaryKeyProperty],
        subjectNodes[b]![entityPrimaryKeyProperty],
        true,
      ]);
    }

    for (const [a, b] of negativeIndices) {
      responses.push([
        promptIndex,
        subjectNodes[a]![entityPrimaryKeyProperty],
        subjectNodes[b]![entityPrimaryKeyProperty],
        false,
      ]);
    }
  }

  if (responses.length > 0) {
    draft.stageMetadata[stageIndex] = responses;
  }
}

export function handleTieStrengthCensus(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'TieStrengthCensus'>,
  stageIndex: number,
): void {
  const subjectNodes = censusNodes(ctx, draft, stage);

  // Negatives only, unlike DyadCensus: TieStrengthCensus records an ordinal
  // answer as the value on the edge and *removes* any metadata entry for the
  // pair, so its metadata never holds a positive tuple. A reused pair is an
  // ordinal answer, so it writes nothing here.
  const negativeResponses: DyadCensusMetadataItem[] = [];
  for (let promptIndex = 0; promptIndex < stage.prompts.length; promptIndex++) {
    const prompt = stage.prompts[promptIndex]!;
    const createEdgeType = prompt.createEdge;
    const edgeVariable = prompt.edgeVariable;
    if (!createEdgeType) continue;

    const probability = ctx.valueGen.randomFloat(
      ctx.config.censusEdgeProbability.min,
      ctx.config.censusEdgeProbability.max,
    );
    const { created, reused, negativeIndices } = createEdgesForPairs(
      ctx,
      subjectNodes,
      createEdgeType,
      probability,
      draft.edges,
    );

    if (edgeVariable) {
      // Over the reused edges as well as the new ones: an ordinal answer on a
      // pair that already has an edge dispatches `updateEdge` with just
      // `{ [edgeVariable]: value }`, and the reducer merges it into whatever
      // the edge already held. Regeneration goes through the draw machinery,
      // which releases the value it is replacing before drawing another.
      const answered = [...created, ...reused];
      for (let edgeIdx = 0; edgeIdx < answered.length; edgeIdx++) {
        const attrs = answered[edgeIdx]!.edge[entityAttributesProperty];
        Object.assign(
          attrs,
          generateAttributesForEntity(
            ctx,
            { entity: 'edge', type: createEdgeType },
            edgeIdx,
            { existing: attrs, only: new Set([edgeVariable]) },
          ),
        );
      }
    }

    draft.edges.push(...created.map(({ edge }) => edge));

    for (const [a, b] of negativeIndices) {
      negativeResponses.push([
        promptIndex,
        subjectNodes[a]![entityPrimaryKeyProperty],
        subjectNodes[b]![entityPrimaryKeyProperty],
        false,
      ]);
    }
  }

  if (negativeResponses.length > 0) {
    draft.stageMetadata[stageIndex] = negativeResponses;
  }
}

/**
 * The variables each node holds a value for that the `unique` registry did not
 * issue it — today a binning stage's prompt variable, the only attribute
 * written outside a form that a `unique` rule can reach (layout and location
 * variables take no validation at all).
 *
 * Read where a node is regenerated: the release a redraw makes gives back the
 * value the registry issued that node, and a value listed here is not one of
 * them.
 *
 * Keyed by the node itself rather than threaded through {@link
 * GenerationContext}, so it lives exactly as long as the nodes of the run that
 * wrote it. Every entry is unreachable once its run's network is, and the only
 * other entry point that builds a context — `SyntheticInterview`'s direct draw —
 * runs no stage handler and so has nothing to carry.
 */
const outOfBandWrites = new WeakMap<NcNode, Set<string>>();

/** The `unique` slot a node variable's value is issued from, if any. */
function uniqueSlotFor(
  ctx: GenerationContext,
  nodeType: string,
  variableId: string,
): { slot: string; memberIds: string[] } | undefined {
  const entity = ctx.entityConstraints.node.get(nodeType);
  if (entity === undefined) return undefined;

  for (const [slot, memberIds] of uniqueSlotMembers(entity)) {
    if (memberIds.includes(variableId)) return { slot, memberIds };
  }

  return undefined;
}

/**
 * Writes the value a binning stage's interaction decides onto a node, and
 * squares the `unique` registry with it.
 *
 * The value is not claimed. Neither binning interface renders a form field for
 * its prompt variable — OrdinalBin renders no `Field` at all, CategoricalBin one
 * only for a prompt's `otherVariable` — so the interview never validates it, and
 * two nodes sharing a bin is an arrangement the interface offers rather than a
 * duplicate to be prevented (49142e017).
 *
 * What the write does do is take off the node whatever the registry issued it
 * for that variable, and two things follow from that. The displaced value is
 * given back, because no node holds it any more and leaving it claimed drains a
 * space feasibility sized against the entity count. And the variable is recorded
 * as one the registry did not issue: a later form regenerating it is handed the
 * value the node currently holds, and would otherwise release a claim that is
 * not this node's — where two bin assignments collided, releasing that value for
 * the second node frees the first node's claim and the draw can issue it a
 * second time.
 */
function assignBinValue(
  ctx: GenerationContext,
  node: NcNode,
  scope: EntityScopeRef,
  variableId: string,
  value: VariableValue,
  uniqueSlot: { slot: string; memberIds: string[] } | undefined,
): void {
  const attrs = node[entityAttributesProperty];
  const previous = attrs[variableId];
  attrs[variableId] = value;

  if (uniqueSlot === undefined) return;

  const written = outOfBandWrites.get(node) ?? new Set<string>();
  // A value an earlier bin wrote was never issued to this node, so there is
  // nothing of this node's for this write to displace.
  const wasIssued = previous !== undefined && !written.has(variableId);

  // A bin landing on the value the node already carried displaces nothing: the
  // registry's claim still describes what the node holds, and the redraw a later
  // form makes should give it back as it always did.
  if (wasIssued && valueKey(value) === valueKey(previous)) return;

  written.add(variableId);
  outOfBandWrites.set(node, written);

  if (!wasIssued) return;

  // A `sameAs` sibling still carrying the issued value leaves the node holding
  // it, so the claim stays; dropping this variable from a later regeneration's
  // `existing` is what points the redraw's release at the sibling.
  const previousKey = valueKey(previous);
  const stillHeld = uniqueSlot.memberIds.some((id) => {
    const held = attrs[id];
    return held !== undefined && valueKey(held) === previousKey;
  });
  if (stillHeld) return;

  ctx.uniqueRegistry.release(scopeKey(scope), uniqueSlot.slot, previous);
}

export function handleOrdinalBin(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'OrdinalBin'>,
): void {
  const subjectType = getSingleStageNodeType(stage);
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const nodeTypeDef = ctx.codebook.node?.[subjectType];
  const scope: EntityScopeRef = { entity: 'node', type: subjectType };

  for (const prompt of stage.prompts) {
    const varDef = nodeTypeDef?.variables?.[prompt.variable];
    if (!varDef) continue;

    const variableOptions = 'options' in varDef ? (varDef.options ?? []) : [];
    if (variableOptions.length === 0) continue;

    const uniqueSlot = uniqueSlotFor(ctx, subjectType, prompt.variable);

    for (const node of subjectNodes) {
      const optionIndex = ctx.valueGen.randomInt(0, variableOptions.length - 1);
      assignBinValue(
        ctx,
        node,
        scope,
        prompt.variable,
        variableOptions[optionIndex]!.value,
        uniqueSlot,
      );
    }
  }
}

export function handleCategoricalBin(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'CategoricalBin'>,
): void {
  const subjectType = getSingleStageNodeType(stage);
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const nodeTypeDef = ctx.codebook.node?.[subjectType];
  const scope: EntityScopeRef = { entity: 'node', type: subjectType };

  for (const prompt of stage.prompts) {
    const varDef = nodeTypeDef?.variables?.[prompt.variable];
    if (!varDef) continue;

    const variableOptions =
      'options' in varDef
        ? (varDef.options?.filter((o) => typeof o.value !== 'boolean') ?? [])
        : [];
    if (variableOptions.length === 0) continue;

    const uniqueSlot = uniqueSlotFor(ctx, subjectType, prompt.variable);

    for (const node of subjectNodes) {
      const count = ctx.valueGen.randomInt(
        1,
        Math.min(2, variableOptions.length),
      );
      const picked: (string | number)[] = [];
      const startIdx = ctx.valueGen.randomInt(0, variableOptions.length - 1);
      for (let c = 0; c < count; c++) {
        picked.push(
          variableOptions[(startIdx + c) % variableOptions.length]!.value,
        );
      }
      assignBinValue(ctx, node, scope, prompt.variable, picked, uniqueSlot);
    }
  }
}

export function handleEgoForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
): void {
  Object.assign(
    draft.egoAttributes,
    generateAttributesForEntity(ctx, { entity: 'ego' }, 0),
  );
}

/**
 * The values a regeneration resolves against, with the ones a stage wrote out of
 * band dropped from the variables being redrawn.
 *
 * A redraw gives a `unique` slot's value back before drawing the replacement,
 * and reads that value from `existing`. That is right for a value the registry
 * issued this entity, and wrong for one a binning stage wrote: the registry's
 * claim on such a value, if it holds one at all, belongs to whichever entity was
 * issued it, so handing it back frees a value somebody else still carries. A
 * variable being redrawn contributes nothing else through `existing` — a
 * comparison or `differentFrom` rule resolves against the *other* variables'
 * values — so dropping it costs the draw nothing.
 */
function existingForRegeneration(
  node: NcNode,
  regenerated: ReadonlySet<string>,
): Record<string, VariableValue> {
  const attrs = node[entityAttributesProperty];
  const written = outOfBandWrites.get(node);
  if (written === undefined) return attrs;

  const dropped = [...written].filter((id) => regenerated.has(id));
  if (dropped.length === 0) return attrs;

  const existing = { ...attrs };
  for (const id of dropped) delete existing[id];
  return existing;
}

/** Marks regenerated variables as the registry's again, now it has issued them. */
function clearOutOfBandWrites(
  node: NcNode,
  regenerated: ReadonlySet<string>,
): void {
  const written = outOfBandWrites.get(node);
  if (written === undefined) return;

  for (const id of regenerated) written.delete(id);
  if (written.size === 0) outOfBandWrites.delete(node);
}

export function handleAlterForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'AlterForm'>,
): void {
  const form = stage.form;
  if (!form) return;

  const subjectType = getSingleStageNodeType(stage);
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const formVarIds = new Set(form.fields.map((field) => field.variable));

  for (let nodeIndex = 0; nodeIndex < subjectNodes.length; nodeIndex++) {
    const node = subjectNodes[nodeIndex]!;
    Object.assign(
      node[entityAttributesProperty],
      generateAttributesForEntity(
        ctx,
        { entity: 'node', type: subjectType },
        nodeIndex,
        {
          existing: existingForRegeneration(node, formVarIds),
          only: formVarIds,
        },
      ),
    );
    clearOutOfBandWrites(node, formVarIds);
  }
}

export function handleAlterEdgeForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'AlterEdgeForm'>,
): void {
  const form = stage.form;
  if (!form) return;

  const subjectType = getEdgeSubjectType(stage);
  if (subjectType === undefined) return;

  const subjectEdges = getStageFilteredEdges(ctx, draft, stage, subjectType);
  const formVarIds = new Set(form.fields.map((field) => field.variable));

  for (let edgeIndex = 0; edgeIndex < subjectEdges.length; edgeIndex++) {
    const attrs = subjectEdges[edgeIndex]![entityAttributesProperty];
    Object.assign(
      attrs,
      generateAttributesForEntity(
        ctx,
        { entity: 'edge', type: subjectType },
        edgeIndex,
        { existing: attrs, only: formVarIds },
      ),
    );
  }
}

export function handleGeospatial(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'Geospatial'>,
): void {
  const subjectType = getSingleStageNodeType(stage);
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);

  for (const prompt of stage.prompts) {
    const varId = prompt.variable;
    if (!varId) continue;

    for (const node of subjectNodes) {
      // ±180/±90 are the world-coordinate bounds (the coordinate space), not a
      // tuning knob, so they stay as literals.
      node[entityAttributesProperty][varId] = {
        x: ctx.valueGen.randomFloat(-180, 180),
        y: ctx.valueGen.randomFloat(-90, 90),
      };
    }
  }
}

/**
 * How many nodes each of a Network Composer's `entryCount` node entries
 * creates: one total drawn from the stage's bounds, with one node for each
 * entry while the total allows and the rest given to entries at random.
 * Undefined for a stage with one entry, which draws its own count.
 */
function composerNodeShares(
  ctx: GenerationContext,
  stage: StageOfType<'NetworkComposer'>,
  entryCount: number,
): number[] | undefined {
  if (entryCount < 2) return undefined;
  const { minNodes, maxNodes } = getNodeCountBounds(stage, ctx.config);
  // At least one node of each entry's type wherever the ceiling allows, so
  // the network shows every entry.
  const total = ctx.valueGen.randomInt(
    Math.max(minNodes, Math.min(entryCount, maxNodes)),
    maxNodes,
  );
  const shares = Array.from({ length: entryCount }, (_, index): number =>
    index < total ? 1 : 0,
  );
  for (let left = total - entryCount; left > 0; left -= 1) {
    const index = ctx.valueGen.randomInt(0, entryCount - 1);
    shares[index] = (shares[index] ?? 0) + 1;
  }
  return shares;
}

export function handleNetworkComposer(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'NetworkComposer'>,
): void {
  // Network Composer builds the network from scratch: create nodes of each
  // node entry's type (populating their codebook attributes) and draw edges
  // of each configured edge type among them, across entries wherever the
  // edge type allows the pair. It is promptless, so a synthetic prompt id
  // seeds creation, and it never draws from a roster. The entries share the
  // stage's node bounds.
  const newNodes: NcNode[] = [];
  const nodeTypes = getStageNodeTypes(stage) ?? [];
  const shares = composerNodeShares(ctx, stage, nodeTypes.length);
  nodeTypes.forEach((nodeType, index) => {
    newNodes.push(
      ...createNodesForStage(
        ctx,
        stage,
        { id: stage.id },
        draft.nodes.length + newNodes.length,
        0,
        { used: ctx.usedRosterUids, allowFabrication: true },
        nodeType,
        shares?.[index],
      ),
    );
  });
  writeLayoutPositions(ctx, newNodes, stage.layout);
  draft.nodes.push(...newNodes);

  for (const edgeDef of stage.edges ?? []) {
    const edgeType = edgeDef.subject?.type;
    if (!edgeType) continue;
    const { created } = createEdgesForPairs(
      ctx,
      newNodes,
      edgeType,
      // A from-scratch builder rendered across several edge types at once; a
      // per-pair 30-50% probability produced a near-complete graph in the
      // preview, so this range keeps it sparse and readable.
      ctx.valueGen.randomFloat(
        ctx.config.networkComposerEdgeProbability.min,
        ctx.config.networkComposerEdgeProbability.max,
      ),
      draft.edges,
    );
    // Pushed inside the loop so two edge definitions naming one type see each
    // other's edges, the way the composer's own canvas would.
    draft.edges.push(...created.map(({ edge }) => edge));
  }
}
