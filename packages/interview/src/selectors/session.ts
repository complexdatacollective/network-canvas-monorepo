import { createSelector } from '@reduxjs/toolkit';
import { intersection, invariant } from 'es-toolkit';
import { filter, includes } from 'es-toolkit/compat';

import {
  type NodeColorSequence,
  type NodeShapeProp,
} from '@codaco/fresco-ui/Node';
import { filteredNetwork, type RuleReads } from '@codaco/network-query';
import {
  type Codebook,
  type EdgeColor,
  FAMILY_PEDIGREE_BUILD_PROMPT_ID,
  type FamilyPedigreeNominationPrompt,
  getSingleStageNodeType as getSingleStageNodeTypeOf,
  getStageNodeTypes as getStageNodeTypesOf,
  type LocalizedString,
  type NodeDefinition,
  type NodeShapeReference,
  type Prompt,
  type ResolvedSubject,
  resolveSubjectValue,
  type VariableOption,
  type VariableOptions,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';
import {
  type EntityPrimaryKey,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import { getCodebook, getStages } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { getInterviewReads } from './interviewReads';
import { calculateProgress, progressStepCount } from './utils';

type NavigationInfo = {
  progress: number;
  currentStep: number;
  promptIndex: number;
  isFirstPrompt: boolean;
  isLastPrompt: boolean;
  isFirstStage: boolean;
  isLastStage: boolean;
  canMoveForward: boolean;
  canMoveBackward: boolean;
};

export const getActiveSession = (state: RootState) => {
  return state.session;
};

export const getInterviewId = (state: RootState) => state.session.id;

/**
 * The package no longer stores currentStep in Redux, so every selector that
 * needs it must accept it from the caller. Current step should be derived from
 * the URL in consumers.
 */
export const getStageIndex = (_state: RootState, currentStep: number): number =>
  currentStep;

export const getStageMetadata = createSelector(
  getActiveSession,
  getStageIndex,
  (session, stageIndex) => {
    // Guard against an undefined index (not a falsy one): stage index 0 is a
    // valid step and its metadata must be readable.
    if (stageIndex === undefined) return undefined;
    return session?.stageMetadata?.[stageIndex] ?? undefined;
  },
);

export const getCurrentStage = createSelector(
  getStages,
  getStageIndex,
  (stages, currentStep) => {
    const result = stages[currentStep];

    // This use of invariant is okay, because this genuinely should never happen
    invariant(result, 'getCurrentStage: No stage found');

    return result;
  },
);

/**
 * Returns the subject for the current stage, or `null` for subjectless stages
 * (Information, Anonymisation, LanguageChooser, FinishSession, and the
 * census stages).
 *
 * This selector must never throw because Redux dispatches trigger synchronous
 * subscription notifications. During stage transitions, components from the
 * *previous* stage still have active `connect()` subscriptions (React cleans
 * them up asynchronously via `useEffect`). If the new stage is subjectless and
 * this selector threw, those stale subscriptions would crash.
 */
export const getStageSubject = createSelector(
  getCurrentStage,
  (stage): ResolvedSubject | null => {
    invariant(stage, 'getStageSubject: No current stage found');

    if (
      stage.type === 'FinishSession' ||
      stage.type === 'LanguageChooser' ||
      stage.type === 'Information' ||
      stage.type === 'Anonymisation' ||
      // NarrativePedigree has no stage subject: it reads the captured pedigree
      // from the shared network filtered to its source FamilyPedigree stage's
      // node/edge types, so it owns no subject of its own.
      stage.type === 'NarrativePedigree' ||
      // Each census prompt names the node types it asks about.
      stage.type === 'DyadCensus' ||
      stage.type === 'TieStrengthCensus' ||
      stage.type === 'OneToManyDyadCensus'
    ) {
      return null;
    }

    if (stage.type === 'EgoForm') {
      return {
        entity: 'ego' as const,
      };
    }

    // A Network Composer is about one node type only when it has one node
    // entry; each entry otherwise names its own.
    if (stage.type === 'NetworkComposer') {
      const [only, ...others] = stage.nodes;
      return only !== undefined && others.length === 0 ? only.subject : null;
    }

    // A node stage resolves to one subject only when it runs one node type.
    return resolveSubjectValue(stage.subject) ?? null;
  },
);

/** The node types the current stage runs; empty for a stage with none. */
const getStageNodeTypes = createSelector(getCurrentStage, (stage) =>
  stage ? getStageNodeTypesOf(stage) : [],
);

/** The current stage's node type, when it runs exactly one. */
export const getSingleStageNodeType = createSelector(
  getCurrentStage,
  (stage) => (stage ? getSingleStageNodeTypeOf(stage) : undefined),
);

export const getCurrentStageId = createSelector(
  getCurrentStage,
  (currentStage) => {
    return currentStage.id;
  },
);

export const getPromptIndex = createSelector(
  getActiveSession,
  (session) => session?.promptIndex ?? 0,
);

/**
 * A prompt the session steps through: one of a stage's own, or, on a family
 * pedigree, the step that builds the family or a nomination prompt.
 */
type SessionPrompt =
  | Prompt
  | { id: typeof FAMILY_PEDIGREE_BUILD_PROMPT_ID; text: LocalizedString }
  | FamilyPedigreeNominationPrompt;

export const getPrompts = createSelector(
  getCurrentStage,
  (stage): SessionPrompt[] | null => {
    if (!stage) {
      return null;
    }

    if ('prompts' in stage) {
      return stage.prompts;
    }

    // The family pedigree's own prompt builds the family; each nomination
    // prompt after it is asked of the family once drawn. Together they are the
    // stage's prompts, which navigation steps through.
    if (stage.type === 'FamilyPedigree') {
      return [
        { id: FAMILY_PEDIGREE_BUILD_PROMPT_ID, text: stage.prompt },
        ...(stage.nominationPrompts ?? []),
      ];
    }

    return null;
  },
);

const stagePromptIds = createSelector(getPrompts, (prompts) => {
  if (!prompts) {
    return [];
  }
  return prompts.map((prompt) => prompt.id);
});

export const getCurrentPrompt = createSelector(
  getPrompts,
  getPromptIndex,
  (prompts, promptIndex) => {
    if (!prompts) {
      return null;
    }

    return prompts[promptIndex];
  },
);

// Explicit signature: the enlarged stage union makes the inferred selector
// type too large for TS to serialize (TS7056).
export const getPromptAdditionalAttributes: (
  state: RootState,
  currentStep: number,
) => Record<string, boolean> = createSelector(
  getCurrentPrompt,
  (prompt): Record<string, boolean> => {
    if (!prompt || !('additionalAttributes' in prompt)) {
      return {};
    }

    return (prompt.additionalAttributes ?? []).reduce(
      (acc, { variable, value }) => ({
        ...acc,
        [variable]: value,
      }),
      {} as Record<string, boolean>,
    );
  },
);

export const getPromptCount = createSelector(
  getPrompts,
  (prompts) => prompts?.length ?? 1, // If there are no prompts we have "1" prompt
);

const getIsFirstPrompt = createSelector(
  getPromptIndex,
  (promptIndex) => promptIndex === 0,
);

const getIsLastPrompt = createSelector(
  getPromptIndex,
  getPromptCount,
  (promptIndex, promptCount) => promptIndex === promptCount - 1,
);

const getIsFirstStage = createSelector(
  getStageIndex,
  (currentStep) => currentStep === 0,
);

const getIsLastStage = createSelector(
  getStageIndex,
  getStages,
  (currentStep, stages) => currentStep === stages.length - 1,
);

export const getProgressStageCount = createSelector(
  getStages,
  progressStepCount,
);

const getSessionProgress = createSelector(
  getStageIndex,
  getProgressStageCount,
  getPromptIndex,
  getPromptCount,
  calculateProgress,
);

export const getNavigationInfo: (
  state: RootState,
  currentStep: number,
) => NavigationInfo = createSelector(
  getSessionProgress,
  getStageIndex,
  getPromptIndex,
  getIsFirstPrompt,
  getIsLastPrompt,
  getIsFirstStage,
  getIsLastStage,
  (
    progress,
    currentStep,
    promptIndex,
    isFirstPrompt,
    isLastPrompt,
    isFirstStage,
    isLastStage,
  ) => {
    return {
      progress,
      currentStep,
      promptIndex,
      isFirstPrompt,
      isLastPrompt,
      isFirstStage,
      isLastStage,
      canMoveForward: !(isLastPrompt && isLastStage),
      canMoveBackward: !(isFirstPrompt && isFirstStage),
    };
  },
);

export const getNetwork = createSelector(
  getActiveSession,
  (session) => session.network,
);

const getStageFilter = createSelector(getCurrentStage, (stage) => {
  if (!stage) {
    return null;
  }

  if ('filter' in stage) {
    return stage.filter;
  }

  return null;
});

/** The uses of functions that the current stage's rules name. */
const getStageFunctions = createSelector(
  getCurrentStage,
  (stage) => stage?.functions,
);

/** What the current stage's rules read. Explicit signature, as below. */
export const getStageRuleReads: (
  state: RootState,
  currentStep: number,
) => RuleReads = createSelector(
  getInterviewReads,
  getStageFunctions,
  (interview, functions) => ({ interview, functions }),
);

// Filtered network. Explicit signature: the enlarged stage union makes the
// inferred type of every selector built on this one too large for TS to
// serialize (TS7056).
const getFilteredNetwork: (
  state: RootState,
  currentStep: number,
) => NcNetwork | null = createSelector(
  getNetwork,
  getStageFilter,
  getStageRuleReads,
  (network, nodeFilter, reads) =>
    network ? filteredNetwork(network, nodeFilter, reads) : null,
);

export const getNetworkNodes = createSelector(
  getFilteredNetwork,
  (network) => network?.nodes ?? [],
);

const getNetworkEgo = createSelector(
  getFilteredNetwork,
  (network) => network?.ego ?? null,
);

export const getEgoAttributes = createSelector(
  getNetworkEgo,
  (ego) => ego?.[entityAttributesProperty] ?? {},
);

export const getNetworkEdges = createSelector(
  getFilteredNetwork,
  (network) => network?.edges ?? [],
);

// Explicit signature: the enlarged codebook types make the inferred selector
// type too large for TS to serialize (TS7056).
export const makeGetNodeById: (
  state: RootState,
  currentStep: number,
) => (nodeId: NcNode[EntityPrimaryKey]) => NcNode | null = createSelector(
  getNetworkNodes,
  (nodes) => (nodeId: NcNode[EntityPrimaryKey]) => {
    if (!nodes) {
      return null;
    }

    const node = nodes.find(
      (candidate) => candidate[entityPrimaryKeyProperty] === nodeId,
    );
    return node ?? null;
  },
);

export const getNodeTypeDefinition: (
  state: RootState,
  currentStep: number,
) => NodeDefinition | null = createSelector(
  getCodebook,
  getStageSubject,
  (codebook, subject) => {
    if (!subject || subject.entity === 'ego') {
      return null;
    }
    return codebook.node?.[subject.type] ?? null;
  },
);

// Explicit signature: the enlarged stage union makes the inferred selector
// type too large for TS to serialize (TS7056).
export const getNodeColorSelector: (
  state: RootState,
  currentStep: number,
) => NodeColorSequence = createSelector(
  getCodebook,
  getSingleStageNodeType,
  (codebook, nodeType): NodeColorSequence => {
    if (!nodeType) {
      return 'node-color-seq-1';
    }

    return codebook.node?.[nodeType]?.color ?? 'node-color-seq-1';
  },
);

const resolveShapeReference = (
  shapeDef: NodeDefinition['shape'],
  attributes: Record<string, unknown>,
): NodeShapeReference => {
  if (!shapeDef.dynamic) return shapeDef.default;

  const variableValue = attributes[shapeDef.dynamic.variable];

  if (shapeDef.dynamic.type === 'discrete') {
    // Categorical (multi-select) variables store their value as an array, so
    // match against the array members; scalar variables compare directly.
    const match = shapeDef.dynamic.map.find((entry) =>
      Array.isArray(variableValue)
        ? variableValue.some((v) => v === entry.value)
        : entry.value === variableValue,
    );
    return match?.shape ?? shapeDef.default;
  }

  // Breakpoints: value must be numeric
  if (typeof variableValue !== 'number') return shapeDef.default;
  const { thresholds } = shapeDef.dynamic;

  // Walk thresholds in reverse — return the first shape whose threshold
  // the value meets or exceeds.
  for (let i = thresholds.length - 1; i >= 0; i--) {
    if (variableValue >= thresholds[i]!.value) {
      return thresholds[i]!.shape;
    }
  }
  return shapeDef.default;
};

/**
 * Resolves a node's shape from its codebook node definition and the node's
 * attributes. Uses the dynamic mapping (discrete or breakpoints) when
 * configured, falling back to the default shape. `shapeSvgs` holds the loaded
 * SVG text of the protocol's custom shapes by asset id (see
 * `useCustomShapeSvgs`); a custom shape the node type does not define, or
 * whose SVG has not loaded, draws as a circle.
 */
export function resolveNodeShape(
  nodeDefinition: Pick<NodeDefinition, 'shape' | 'customShapes'>,
  attributes: Record<string, unknown>,
  shapeSvgs: Readonly<Record<string, string>>,
): NodeShapeProp {
  return resolveNodeShapeReference(
    resolveShapeReference(nodeDefinition.shape, attributes),
    nodeDefinition.customShapes,
    shapeSvgs,
  );
}

// Explicit signature: the enlarged stage union makes the inferred selector
// type too large for TS to serialize (TS7056) via the makeGetEdgeColor export.
const getEdgeColor: (state: RootState, currentStep: number) => EdgeColor =
  createSelector(getCodebook, getStageSubject, (codebook, stageSubject) => {
    if (stageSubject?.entity !== 'edge') {
      return 'edge-color-seq-1';
    }

    const edgeType = stageSubject.type;

    return (
      (codebook as Codebook)?.edge?.[edgeType]?.color ?? 'edge-color-seq-1'
    );
  });

export const getEdgeColorForType = (
  type: Extract<ResolvedSubject, { entity: 'edge' }>['type'],
) =>
  createSelector(getCodebook, (codebook) => {
    if (!type) {
      return 'edge-color-seq-1';
    }

    return (codebook as Codebook)?.edge?.[type]?.color ?? 'edge-color-seq-1';
  });

export const makeGetEdgeColor = () => getEdgeColor;

export const getCategoricalOptions: (
  state: RootState,
  currentStep: number,
  props: Record<string, string>,
) => VariableOptions = createSelector(
  getCodebook,
  getSingleStageNodeType,
  (_state: RootState, _currentStep: number, props: Record<string, string>) =>
    props.variableId ?? null,
  (
    codebook,
    subjectType: string | undefined,
    variableId: string | null,
  ): VariableOptions => {
    if (!subjectType || !variableId) {
      return [];
    }

    const variable = (codebook as Codebook).node?.[subjectType]?.variables?.[
      variableId
    ];
    if (!variable || !('options' in variable) || !variable.options) {
      return [];
    }
    // A generic codebook lookup widens `options` to include boolean-variable
    // options; categorical/ordinal options are string/number-valued.
    return variable.options.filter(
      (option): option is VariableOption => typeof option.value !== 'boolean',
    );
  },
);

/**
 * makeNetworkEdgesForType()
 * Get the current prompt/stage subject, and filter the network by this edge type.
 */

export const getNetworkEdgesForType: (
  state: RootState,
  currentStep: number,
) => NcEdge[] = createSelector(
  getNetworkEdges,
  getStageSubject,
  (edges, subject) => {
    if (!subject || subject.entity === 'ego') {
      return [];
    }

    return edges.filter((edge) => edge.type === subject.type);
  },
);

export const getNetworkNodesForType: (
  state: RootState,
  currentStep: number,
) => NcNode[] = createSelector(
  getNetworkNodes,
  getStageNodeTypes,
  (nodes, nodeTypes) => {
    if (!nodes) return [];
    return nodes.filter((node) => nodeTypes.includes(node.type));
  },
);

export const getStageNodeCount: (
  state: RootState,
  currentStep: number,
) => number = createSelector(
  getNetworkNodesForType,
  stagePromptIds,
  (nodes, promptIds: string[]) =>
    filter(
      nodes,
      (node) => intersection(node.promptIDs ?? [], promptIds).length > 0,
    ).length,
);

export const getPromptId = createSelector(
  getPrompts,
  getPromptIndex,
  (prompts, promptIndex) => {
    if (!prompts) {
      return null;
    }

    return prompts[promptIndex]?.id ?? null;
  },
);

export const getNetworkNodesForPrompt: (
  state: RootState,
  currentStep: number,
) => NcNode[] = createSelector(
  getNetworkNodesForType,
  getPromptId,
  (nodes, promptId) =>
    filter(nodes, (node) => includes(node.promptIDs ?? [], promptId)),
);
