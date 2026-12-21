import {
  buildConnectivityIndex,
  type ConnectivityIndex,
  createNetworkIndex,
  type NetworkIndex,
  networkPanelNodes,
  type StageLogicSources,
  stageLogicSources,
  withLogicEntities,
} from '@codaco/network-query';
import { getStageLayoutUses, type Stage } from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';
import {
  type DyadCensusMetadataItem,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { drawAnswers } from './attributes.ts';
import type { EntityScopeRef } from './constraints/generateEntityAttributes.ts';
import { edgeVariablesDrawnOnCreation } from './constraints/stageWrites.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';
import type {
  GenerationContext,
  NetworkDraft,
  SociogramWrites,
  StageOfType,
} from './context.ts';
import { createEdgesForPairs } from './edges.ts';
import {
  getStageFilteredEdges,
  getStageFilteredNetwork,
  getStageFilteredNodes,
} from './filtering.ts';
import { answerForm, readForm } from './formAnswers.ts';
import {
  type CreationForm,
  createNodesForStage,
  getNodeCountBounds,
  type RosterDraw,
} from './nodes.ts';
import {
  censusPromptNodeTypes,
  getEdgeSubjectType,
  getSingleStageNodeType,
  getStageNodeTypes,
} from './subject.ts';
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
  // roster row's, a prompt's) is the interface's, not the form's, and stays,
  // except a prompt's value for a variable that the form asks: the form's
  // answer replaces it (`CreationForm.asks`).
  const reading =
    stage.type === 'NameGenerator'
      ? readForm(stage.form, ctx.formLanguage, ctx.formLocalization)
      : undefined;
  // A stage without a node type creates no nodes.
  const nodeType = getSingleStageNodeType(stage);
  const form: CreationForm | undefined =
    reading === undefined || nodeType === undefined
      ? undefined
      : {
          asks: new Set(reading.fieldVariables.values()),
          settle: (owner, attributes, earlier, draw, given, restore) => {
            // The network as the interview has it while the node is added:
            // with the nodes added before it, on this stage too, and not the
            // node.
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
                // The interview stores the form's answers over the prompt's
                // values (`NodeForm`).
                given,
                restore,
                // A field's answer that the node holds is one that the form
                // showed again, and is drawn again.
                draw,
                discard: (hidden) => removeAnswers(attributes, hidden),
              },
              { alwaysAnswered: true },
            );
          },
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
      form,
    );
    stageNodeCount += newNodes.length;
    draft.nodes.push(...newNodes);
    stageNodeCount += addFromNetworkPanels(
      ctx,
      draft,
      stage,
      prompt,
      stageNodeCount,
    );
  }
}

/**
 * Adds to `prompt` some of the people that the stage's panels list from the
 * interview's network (`dataSource: 'existing'`), as a participant drags
 * them onto the prompt. The panels list the people whom the interview's
 * panels list (`networkPanelNodes`), and adding a person does what the
 * interview does (`addNodeToPrompt` in @codaco/interview): the person is put
 * on the prompt, and the prompt's values are written over the person's own.
 * No form shows those values, so their rules are not checked
 * (`assignGivenValue`).
 *
 * A person counts towards the stage's `maxNodes` once they are on one of its
 * prompts. Once the stage has `maxNodes` people, the interview holds back
 * only the people new to the stage (`isPanelNodeDisabled` in NameGenerator):
 * a person who is already on another of its prompts does not raise the count,
 * so they can still be added. As in the interview, the limit is the stage's
 * own `maxNodes`: a stage that sets none has no limit here, whatever the
 * generation config's nodeCount.
 * Returns how many people were put on one of the stage's prompts for the
 * first time.
 */
function addFromNetworkPanels(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<
    'NameGenerator' | 'NameGeneratorQuickAdd' | 'NameGeneratorRoster'
  >,
  prompt: StageOfType<'NameGenerator'>['prompts'][number],
  stageNodeCount: number,
): number {
  if (stage.type === 'NameGeneratorRoster') return 0;
  const panels = (stage.panels ?? []).filter(
    (panel) => panel.dataSource === 'existing',
  );
  const nodeType = getSingleStageNodeType(stage);
  if (panels.length === 0 || nodeType === undefined) return 0;

  const network = getStageFilteredNetwork(ctx, draft, stage);
  const nodesOfType = network.nodes.filter((node) => node.type === nodeType);
  const listed = new Set(
    panels.flatMap((panel) =>
      networkPanelNodes(
        { nodes: nodesOfType, edges: network.edges, ego: network.ego },
        prompt.id,
        panel.filter,
      ).map((node) => node[entityPrimaryKeyProperty]),
    ),
  );

  const maxNodes = stage.behaviours?.maxNodes ?? Number.POSITIVE_INFINITY;
  const promptIds = new Set<string>(stage.prompts.map(({ id }) => id));
  const scope: EntityScopeRef = { entity: 'node', type: nodeType };
  let added = 0;
  // The people are taken in the order that the network has them, as the
  // panel lists them.
  for (const node of draft.nodes) {
    if (!listed.has(node[entityPrimaryKeyProperty])) continue;
    const onStage = (node.promptIDs ?? []).some((id) => promptIds.has(id));
    if (!onStage && stageNodeCount + added >= maxNodes) continue;
    if (
      ctx.valueGen.randomFloat(0, 1) >= ctx.config.networkPanelAddProbability
    ) {
      continue;
    }
    node.promptIDs = [...(node.promptIDs ?? []), prompt.id];
    for (const { variable, value } of prompt.additionalAttributes ?? []) {
      assignGivenValue(
        ctx,
        node,
        scope,
        variable,
        value,
        uniqueSlotFor(ctx, scope, variable),
      );
    }
    if (!onStage) added += 1;
  }
  return added;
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
    // that entry's type. No form shows the highlight, so the interview checks
    // none of its rules, and any person may be highlighted (`StageWrite`).
    for (const entry of prompt.highlight ?? []) {
      const nodes = getStageFilteredNodes(ctx, draft, stage, entry.type).filter(
        isPlaced,
      );
      const scope: EntityScopeRef = { entity: 'node', type: entry.type };
      const uniqueSlot = uniqueSlotFor(ctx, scope, entry.variable);
      for (const node of nodes) {
        const before = { ...node[entityAttributesProperty] };
        assignGivenValue(
          ctx,
          node,
          scope,
          entry.variable,
          ctx.valueGen.randomFloat(0, 1) <
            ctx.config.sociogramHighlightProbability,
          uniqueSlot,
        );
        recordAttributeWrites(writes, node, before);
      }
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

/**
 * The nodes a census prompt pairs: those of every type the prompt asks about,
 * in the prompt's order of types (see `censusPromptNodeTypes`). The edge
 * type's rules decide which of them may be joined, and in which direction;
 * `createEdgesForPairs` walks each pair they allow, both directions of a
 * directed type, so each metadata tuple keeps the source before the target. A
 * One-to-Many prompt walks only the pairs that it asks about: see
 * `oneToManyAsksAbout`.
 */
function censusNodes(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<
    'DyadCensus' | 'OneToManyDyadCensus' | 'TieStrengthCensus'
  >,
  prompt: object,
): NcNode[] {
  return censusPromptNodeTypes(prompt).flatMap((type) =>
    getStageFilteredNodes(ctx, draft, stage, type),
  );
}

/**
 * Whether a One-to-Many prompt asks about an edge from `source` to `target`:
 * one end is of a focal type and the other of a listed type, the focal node
 * being at the end the prompt's `focalRole` names. An undirected edge has no
 * ends, so either node may be the focal one.
 */
function oneToManyAsksAbout(
  ctx: GenerationContext,
  prompt: StageOfType<'OneToManyDyadCensus'>['prompts'][number],
): (source: NcNode, target: NcNode) => boolean {
  const asks = (focal: NcNode, listed: NcNode) =>
    prompt.focalTypes.includes(focal.type) &&
    prompt.listedTypes.includes(listed.type);
  if (!isDirectedEdgeType(ctx.codebook, prompt.createEdge)) {
    return (source, target) => asks(source, target) || asks(target, source);
  }
  return prompt.focalRole === 'target'
    ? (source, target) => asks(target, source)
    : (source, target) => asks(source, target);
}

export function handleDyadCensus(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: StageOfType<'DyadCensus' | 'OneToManyDyadCensus'>,
  stageIndex: number,
): void {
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
    const prompt = stage.prompts[promptIndex]!;
    const createEdgeType = prompt.createEdge;
    if (!createEdgeType) continue;
    const subjectNodes = censusNodes(ctx, draft, stage, prompt);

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
        ? { asksAbout: oneToManyAsksAbout(ctx, stage.prompts[promptIndex]!) }
        : {},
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
    const subjectNodes = censusNodes(ctx, draft, stage, prompt);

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

    const edgeDefinition = edgeVariable
      ? ctx.codebook.edge?.[createEdgeType]?.variables?.[edgeVariable]
      : undefined;
    const edgeOptions =
      edgeDefinition !== undefined && 'options' in edgeDefinition
        ? (edgeDefinition.options ?? []).map((option) => option.value)
        : [];
    if (edgeVariable && edgeOptions.length > 0) {
      // Over the reused edges as well as the new ones: an ordinal answer on a
      // pair that already has an edge dispatches `updateEdge` with just
      // `{ [edgeVariable]: value }`, and the reducer merges it into whatever
      // the edge already held. The participant picks one of the options
      // without a form, so the interview checks none of the variable's rules
      // (`StageWrite`).
      const edgeScope: EntityScopeRef = {
        entity: 'edge',
        type: createEdgeType,
      };
      const uniqueSlot = uniqueSlotFor(ctx, edgeScope, edgeVariable);
      for (const { edge } of [...created, ...reused]) {
        assignGivenValue(
          ctx,
          edge,
          edgeScope,
          edgeVariable,
          edgeOptions[ctx.valueGen.randomInt(0, edgeOptions.length - 1)]!,
          uniqueSlot,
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
 * Writes a value that a stage gives without a form onto a node or an edge,
 * and squares the `unique` registry with it: the bin that a binning stage
 * places a person in, a Sociogram's highlight, and a Tie Strength Census
 * answer.
 *
 * The value is not claimed. None of these interfaces renders a form field for
 * the variable — OrdinalBin renders no `Field` at all, CategoricalBin one only
 * for a prompt's `otherVariable` — so the interview never validates it, and
 * two people sharing a bin is an arrangement the interface offers rather than
 * a duplicate to be prevented (49142e017).
 *
 * What the write does do is overwrite the value the entity held, so the
 * entity's claim on it is given back: no entity holds it any more, and leaving
 * it claimed drains a space feasibility sized against the entity count. A
 * value the entity already held displaces nothing, and the claim still
 * describes what the entity holds. The claim is the entity's own, so giving it
 * back never frees a value that another entity holds.
 */
function assignGivenValue(
  ctx: GenerationContext,
  entity: NcNode | NcEdge,
  scope: EntityScopeRef,
  variableId: string,
  value: VariableValue,
  uniqueSlot: UniqueSlot | undefined,
): void {
  const attrs = entity[entityAttributesProperty];
  const previous = attrs[variableId];
  attrs[variableId] = value;

  if (uniqueSlot === undefined) return;
  if (previous !== undefined && valueKey(value) === valueKey(previous)) return;
  release(ctx, scope, uniqueSlot, entity[entityPrimaryKeyProperty]);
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

    const uniqueSlot = uniqueSlotFor(ctx, scope, prompt.variable);

    for (const node of subjectNodes) {
      const optionIndex = ctx.valueGen.randomInt(0, variableOptions.length - 1);
      assignGivenValue(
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
      assignGivenValue(ctx, node, scope, prompt.variable, picked, uniqueSlot);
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
    typeOf: (nodeId) => built().typeOf(nodeId),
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

  const subjectType = getSingleStageNodeType(stage);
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

  const subjectType = getEdgeSubjectType(stage);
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
  // node entry's type (populating the variables that the entry asks) and draw
  // edges of each configured edge type among them, across entries wherever
  // the edge type allows the pair. It is promptless, so a synthetic prompt id
  // seeds creation, and it never draws from a roster. The entries share the
  // stage's node bounds, so each is told how many nodes the entries before it
  // created.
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
        newNodes.length,
        { used: ctx.usedRosterUids, allowFabrication: true },
        undefined,
        nodeType,
        shares?.[index],
      ),
    );
  });
  writeLayoutPositions(ctx, newNodes, stage.layout);
  draft.nodes.push(...newNodes);

  const drawnOnEdges = edgeVariablesDrawnOnCreation(stage);
  for (const [index, edgeDef] of (stage.edges ?? []).entries()) {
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
      // The fields that the definition's edge form asks on each edge.
      { drawn: drawnOnEdges[index] },
    );
    // Pushed inside the loop so two edge definitions naming one type see each
    // other's edges, the way the composer's own canvas would.
    draft.edges.push(...created.map(({ edge }) => edge));
  }
}
