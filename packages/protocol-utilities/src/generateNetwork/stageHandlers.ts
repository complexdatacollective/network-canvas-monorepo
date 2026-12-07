import {
  buildConnectivityIndex,
  type ConnectivityIndex,
  createNetworkIndex,
  type NetworkIndex,
  type StageLogicSources,
  stageLogicSources,
  withLogicEntities,
} from '@codaco/network-query';
import type { Stage } from '@codaco/protocol-validation';
import {
  type DyadCensusMetadataItem,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { drawAnswers } from './attributes.ts';
import type { EntityScopeRef } from './constraints/generateEntityAttributes.ts';
import { withRuleTiedVariables } from './constraints/stageWrites.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';
import type {
  GenerationContext,
  NetworkDraft,
  StageOfType,
} from './context.ts';
import { createEdgesForPairs } from './edges.ts';
import { getStageFilteredEdges, getStageFilteredNodes } from './filtering.ts';
import { answerForm, readForm } from './formAnswers.ts';
import { createNodesForStage, type RosterDraw } from './nodes.ts';
import { getSubjectType } from './subject.ts';
import {
  answerClaims,
  release,
  type UniqueSlot,
  uniqueSlotFor,
} from './uniqueClaims.ts';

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

  // `createNodesForStage` draws the fields of a stage form that are always
  // shown as it builds each node (`nodeVariablesDrawnOnCreation`), and the
  // form then answers the fields of each logic block that those answers show
  // (`answerForm`). A value that the node was given rather than drawn (a
  // roster row's, a prompt's) is the interface's, not the form's, and stays.
  const reading =
    stage.type === 'NameGenerator'
      ? readForm(stage.form, ctx.formLanguage, ctx.formLocalization)
      : undefined;
  // A stage without a node type creates no nodes.
  const nodeType = getSubjectType(stage.subject, 'node');
  const settleAttributes =
    reading === undefined || nodeType === undefined
      ? undefined
      : (
          owner: string,
          attributes: Record<string, VariableValue>,
          fixed: Readonly<Record<string, VariableValue>>,
          earlier: readonly NcNode[],
          draw: (
            variables: ReadonlySet<string>,
            answers: Readonly<Record<string, VariableValue>>,
            shown: ReadonlySet<string>,
          ) => ReadonlySet<string>,
        ) => {
          // The network as the interview has it while the node is added: with
          // the nodes added before it, on this stage too, and not the node.
          const network = networkOf([...draft.nodes, ...earlier]);
          answerForm(
            {
              ...answerClaims(
                ctx,
                { entity: 'node', type: nodeType },
                owner,
                attributes,
              ),
              reading,
              attributes,
              subjects: {
                ...withLogicEntities(
                  formSourcesOf(ctx, draft, stage, network),
                  {
                    attributes: { node: attributes },
                    // A node not saved yet has no edges, and the next Node
                    // number of its type.
                    nodeNumbers: { node: network.countOf(nodeType) + 1 },
                  },
                  ctx.codebook,
                ),
                answers: 'node',
              },
              // The interview gives the person the prompt's attributes with
              // the form's answers, whatever the form shows.
              kept: new Set(Object.keys(fixed)),
              // A field's answer that the node holds is one that the form
              // showed again, and is drawn again.
              draw,
              discard: (hidden) => removeAnswers(attributes, hidden),
            },
            { alwaysAnswered: true },
          );
        };

  let stageNodeCount = 0;
  for (const prompt of stage.prompts) {
    const newNodes = createNodesForStage(
      ctx,
      stage,
      prompt,
      draft.nodes.length,
      stageNodeCount,
      roster,
      settleAttributes,
    );
    stageNodeCount += newNodes.length;
    draft.nodes.push(...newNodes);
  }
}

export function handleSociogram(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'Sociogram'>,
): void {
  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const nodeTypeDef = ctx.codebook.node?.[subjectType];
  const scope: EntityScopeRef = { entity: 'node', type: subjectType };

  for (const prompt of stage.prompts) {
    const createEdge = prompt.edges?.create;
    if (createEdge) {
      const { created } = createEdgesForPairs(
        ctx,
        subjectNodes,
        createEdge,
        ctx.valueGen.randomFloat(
          ctx.config.sociogramEdgeProbability.min,
          ctx.config.sociogramEdgeProbability.max,
        ),
        draft.edges,
      );
      // Reused pairs need nothing written: `toggleEdge` only adds or deletes,
      // and the Sociogram collects no variable of its own on an edge.
      draft.edges.push(...created.map(({ edge }) => edge));
    }

    const layoutVariable = prompt.layout?.layoutVariable;
    if (layoutVariable) {
      for (const node of subjectNodes) {
        node[entityAttributesProperty][layoutVariable] = {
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

    // Tapping a node toggles the prompt's highlight variable, so the synthetic
    // walk must settle it here now that node creation no longer fills unrelated
    // variables. Gate it exactly as the interface does: highlighting is the
    // alternative to edge creation and only runs when explicitly enabled.
    const highlightVariable =
      prompt.highlight?.allowHighlighting === true && !createEdge
        ? prompt.highlight.variable
        : undefined;
    if (highlightVariable) {
      const connected = withRuleTiedVariables(
        nodeTypeDef?.variables,
        new Set([highlightVariable]),
      );
      const highlightRules = ctx.entityConstraints.node
        .get(subjectType)
        ?.get(highlightVariable)?.constraints;
      const requiresConstraintDraw =
        connected.size > 1 || highlightRules?.unique === true;

      for (let nodeIndex = 0; nodeIndex < subjectNodes.length; nodeIndex++) {
        const node = subjectNodes[nodeIndex]!;
        if (!requiresConstraintDraw) {
          node[entityAttributesProperty][highlightVariable] =
            ctx.valueGen.randomFloat(0, 1) <
            ctx.config.sociogramHighlightProbability;
          continue;
        }

        // A highlight is a write onto an existing node. When its variable is
        // tied to another value, or is unique across nodes, it is drawn
        // against the values that the node holds, so both the finished
        // attributes and the unique registry continue to describe the same
        // valid assignment. The stage writes no other variable: one that a
        // rule ties to the highlight and the node does not hold is absent,
        // and its rules do not apply (`presentConstraints`). Where no value
        // meets its rules, the highlight is left blank, and a value that the
        // node held for it is removed with its claim.
        const attributes = node[entityAttributesProperty];
        const blank = drawAnswers(
          ctx,
          scope,
          nodeIndex,
          node[entityPrimaryKeyProperty],
          attributes,
          { existing: attributes, only: new Set([highlightVariable]) },
        );
        for (const variable of blank) delete attributes[variable];
      }
    }
  }
}

export function handleDyadCensus(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'DyadCensus' | 'OneToManyDyadCensus'>,
  stageIndex: number,
): void {
  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);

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
  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);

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
      // whose claim replaces the edge's claim on the value it held. Where no
      // value meets its rules, the answer is left blank, and a value that the
      // edge held for it is removed with its claim.
      const answered = [...created, ...reused];
      for (let edgeIdx = 0; edgeIdx < answered.length; edgeIdx++) {
        const { edge } = answered[edgeIdx]!;
        const attrs = edge[entityAttributesProperty];
        const blank = drawAnswers(
          ctx,
          { entity: 'edge', type: createEdgeType },
          edgeIdx,
          edge[entityPrimaryKeyProperty],
          attrs,
          { existing: attrs, only: new Set([edgeVariable]) },
        );
        for (const variable of blank) delete attrs[variable];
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
 * Writes the value a binning stage's interaction decides onto a node, and
 * squares the `unique` registry with it.
 *
 * The value is not claimed. Neither binning interface renders a form field for
 * its prompt variable — OrdinalBin renders no `Field` at all, CategoricalBin one
 * only for a prompt's `otherVariable` — so the interview never validates it, and
 * two nodes sharing a bin is an arrangement the interface offers rather than a
 * duplicate to be prevented (49142e017).
 *
 * What the write does do is overwrite the value the node held, so the node's
 * claim on it is given back: no node holds it any more, and leaving it claimed
 * drains a space feasibility sized against the entity count. A bin landing on
 * the value the node already carried displaces nothing, and the claim still
 * describes what the node holds. The claim is the node's own, so giving it back
 * never frees a value that another node holds.
 */
function assignBinValue(
  ctx: GenerationContext,
  node: NcNode,
  scope: EntityScopeRef,
  variableId: string,
  value: VariableValue,
  uniqueSlot: UniqueSlot | undefined,
): void {
  const attrs = node[entityAttributesProperty];
  const previous = attrs[variableId];
  attrs[variableId] = value;

  if (uniqueSlot === undefined) return;
  if (previous !== undefined && valueKey(value) === valueKey(previous)) return;
  release(ctx, scope, uniqueSlot, node[entityPrimaryKeyProperty]);
}

export function handleOrdinalBin(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'OrdinalBin'>,
): void {
  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const nodeTypeDef = ctx.codebook.node?.[subjectType];
  const scope: EntityScopeRef = { entity: 'node', type: subjectType };

  for (const prompt of stage.prompts) {
    const varDef = nodeTypeDef?.variables?.[prompt.variable];
    if (!varDef) continue;

    const variableOptions = 'options' in varDef ? (varDef.options ?? []) : [];
    if (variableOptions.length === 0) continue;

    const uniqueSlot = uniqueSlotFor(ctx, scope, prompt.variable);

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
  const subjectType = getSubjectType(stage.subject, 'node');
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

    const uniqueSlot = uniqueSlotFor(ctx, scope, prompt.variable);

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

/**
 * Answers an Ego Form as the interview submits one
 * (`formValuesToAttributePatch`): it writes the fields that its document
 * shows in the participant's language (`answerForm`), clears those that it
 * asks but hides, and leaves every other ego attribute as an earlier form
 * stored it. A later Ego Form therefore never answers a field that only an
 * earlier form asks, nor clears one, whether the earlier form showed it or
 * hid it.
 */
export function handleEgoForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'EgoForm'>,
): void {
  const reading = readForm(stage.form, ctx.formLanguage, ctx.formLocalization);
  if (reading.fieldVariables.size === 0) return;
  const scope: EntityScopeRef = { entity: 'ego' };
  answerForm({
    ...answerClaims(ctx, scope, draft.egoUid, draft.egoAttributes),
    reading,
    attributes: draft.egoAttributes,
    subjects: { ...formSourcesOf(ctx, draft, stage), answers: 'ego' },
    draw: (variables, answers, shown) =>
      drawAnswers(ctx, scope, 0, draft.egoUid, draft.egoAttributes, {
        existing: answers,
        only: new Set(variables),
        checked: shown,
        answers: shown,
      }),
    discard: (variables) => removeAnswers(draft.egoAttributes, variables),
  });
}

/**
 * How the network's nodes are connected, for the conditions that a form's
 * logic reads. The nodes and edges are indexed only when a condition first
 * asks about edges, and the index is then kept, so ask for it again once
 * nodes or edges are added.
 */
const connectivityOf = (draft: NetworkDraft): ConnectivityIndex => {
  let index: ConnectivityIndex | undefined;
  const built = () =>
    (index ??= buildConnectivityIndex(draft.nodes, draft.edges));
  return {
    edgesOf: (nodeId) => built().edgesOf(nodeId),
    degree: (nodeId, edgeType) => built().degree(nodeId, edgeType),
    extremes: (nodeType, edgeType) => built().extremes(nodeType, edgeType),
  };
};

/**
 * The network's nodes in order, for Node number and Number of nodes. The
 * index is built only when a function first reads it, from `nodes` as they
 * are when this is called.
 */
const networkOf = (nodes: readonly NcNode[]): NetworkIndex => {
  const listed = [...nodes];
  let index: NetworkIndex | undefined;
  const built = () => (index ??= createNetworkIndex(listed));
  return {
    positionOf: (nodeId) => built().positionOf(nodeId),
    countOf: (type) => built().countOf(type),
    orderSignature: (type) => built().orderSignature(type),
  };
};

/**
 * What a form's logic on `stage` reads before the form's entity is on
 * screen, as the interview gives it (`stageLogicSources`): the stage's
 * conditions and functions, the participant's attributes, the codebook's
 * variables, the interview's language, and the network (`network`, else the
 * network as it is now). Synthetic data knows no protocol name or interview
 * id; logic reads today's date and the form's labels as `formShownFields`
 * gives them.
 */
const formSourcesOf = (
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: Stage,
  network: NetworkIndex = networkOf(draft.nodes),
): StageLogicSources =>
  stageLogicSources(stage, {
    codebook: ctx.codebook,
    egoAttributes: draft.egoAttributes,
    intrinsics: { interviewLanguage: ctx.formLanguage },
    network,
    connectivity: connectivityOf(draft),
  });

/** Removes the answers to `variables` from `attributes`. */
function removeAnswers(
  attributes: Record<string, VariableValue>,
  variables: ReadonlySet<string>,
): void {
  for (const variable of variables) delete attributes[variable];
}

export function handleAlterForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'AlterForm'>,
): void {
  const form = stage.form;
  if (!form) return;

  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  const subjectNodes = getStageFilteredNodes(ctx, draft, stage, subjectType);
  const scope: EntityScopeRef = { entity: 'node', type: subjectType };
  // Only the fields that the form's document places are asked.
  const reading = readForm(form, ctx.formLanguage, ctx.formLocalization);
  const base = formSourcesOf(ctx, draft, stage);

  for (let nodeIndex = 0; nodeIndex < subjectNodes.length; nodeIndex++) {
    const node = subjectNodes[nodeIndex]!;
    const attributes = node[entityAttributesProperty];
    answerForm({
      ...answerClaims(ctx, scope, node[entityPrimaryKeyProperty], attributes),
      reading,
      attributes,
      subjects: {
        ...withLogicEntities(
          base,
          {
            attributes: { node: attributes },
            ids: { node: node[entityPrimaryKeyProperty] },
          },
          ctx.codebook,
        ),
        answers: 'node',
      },
      draw: (variables, answers, shown) =>
        drawAnswers(
          ctx,
          scope,
          nodeIndex,
          node[entityPrimaryKeyProperty],
          attributes,
          {
            existing: answers,
            only: new Set(variables),
            checked: shown,
            answers: shown,
          },
        ),
      discard: (variables) => removeAnswers(attributes, variables),
    });
  }
}

export function handleAlterEdgeForm(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'AlterEdgeForm'>,
): void {
  const form = stage.form;
  if (!form) return;

  const subjectType = getSubjectType(stage.subject, 'edge');
  if (subjectType === undefined) return;

  const subjectEdges = getStageFilteredEdges(ctx, draft, stage, subjectType);
  const scope: EntityScopeRef = { entity: 'edge', type: subjectType };
  // Only the fields that the form's document places are asked.
  const reading = readForm(form, ctx.formLanguage, ctx.formLocalization);
  const base = formSourcesOf(ctx, draft, stage);
  const nodeById = new Map(
    draft.nodes.map((node) => [node[entityPrimaryKeyProperty], node]),
  );

  for (let edgeIndex = 0; edgeIndex < subjectEdges.length; edgeIndex++) {
    const edge = subjectEdges[edgeIndex]!;
    const attrs = edge[entityAttributesProperty];
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    const subjects = {
      ...withLogicEntities(
        base,
        {
          attributes: {
            edge: attrs,
            ...(from === undefined
              ? {}
              : { edgeFrom: from[entityAttributesProperty] }),
            ...(to === undefined
              ? {}
              : { edgeTo: to[entityAttributesProperty] }),
          },
          ids: {
            edge: edge[entityPrimaryKeyProperty],
            edgeFrom: edge.from,
            edgeTo: edge.to,
          },
          types: {
            ...(from === undefined ? {} : { edgeFrom: from.type }),
            ...(to === undefined ? {} : { edgeTo: to.type }),
          },
        },
        ctx.codebook,
      ),
      answers: 'edge' as const,
    };
    answerForm({
      ...answerClaims(ctx, scope, edge[entityPrimaryKeyProperty], attrs),
      reading,
      attributes: attrs,
      subjects,
      draw: (variables, answers, shown) =>
        drawAnswers(
          ctx,
          scope,
          edgeIndex,
          edge[entityPrimaryKeyProperty],
          attrs,
          {
            existing: answers,
            only: new Set(variables),
            checked: shown,
            answers: shown,
          },
        ),
      discard: (variables) => removeAnswers(attrs, variables),
    });
  }
}

export function handleGeospatial(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'Geospatial'>,
): void {
  const subjectType = getSubjectType(stage.subject, 'node');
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

export function handleNetworkComposer(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'NetworkComposer'>,
): void {
  const subjectType = getSubjectType(stage.subject, 'node');
  if (subjectType === undefined) return;

  // Network Composer builds the network from scratch: create nodes of the
  // subject type (populating their codebook attributes) and draw edges of each
  // configured edge type among them. It is promptless, so a synthetic prompt id
  // seeds creation, and it never draws from a roster.
  const newNodes = createNodesForStage(
    ctx,
    stage,
    { id: stage.id },
    draft.nodes.length,
    0,
    { used: ctx.usedRosterUids, allowFabrication: true },
  );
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
