import type { Codebook } from '@codaco/protocol-validation';
import {
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

import {
  draftComposerNodeTypes,
  draftSubjectNodeTypes,
} from '../../sections/useStageSubject.ts';

/**
 * A node type whose nodes the protocol's stages connect with an edge type,
 * and the stages that do (their ids, in the order of the interview).
 */
export type EdgeEndNodeType = Readonly<{
  nodeType: string;
  stages: readonly string[];
}>;

/** Which end of an edge: its `from` node, or its `to` node. */
type EdgeEnd = 'first' | 'second';

/** The node types of the source and the target of an edge, in that order. */
type TypePair = readonly [source: string, target: string];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const promptsOf = (
  stage: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>>[] =>
  Array.isArray(stage.prompts) ? stage.prompts.filter(isRecord) : [];

/** A prompt's list of node types under `key`, read leniently. */
const typesOf = (
  prompt: Readonly<Record<string, unknown>>,
  key: string,
): string[] => {
  const listed = prompt[key];
  return Array.isArray(listed)
    ? listed.filter(
        (type): type is string => typeof type === 'string' && type !== '',
      )
    : [];
};

/** Every ordered pair of `sources` and `targets`. */
const pairsOf = (
  sources: readonly string[],
  targets: readonly string[],
): TypePair[] =>
  sources.flatMap((source) =>
    targets.map((target): TypePair => [source, target]),
  );

/**
 * The pairs of node types between whose nodes `stage` can create edges of
 * `edgeType`, before the edge type's own rules are applied. Empty when the
 * stage creates no such edges.
 */
const candidatePairs = (
  stage: Readonly<Record<string, unknown>>,
  edgeType: string,
): TypePair[] => {
  switch (stage.type) {
    case 'Sociogram': {
      const creates = promptsOf(stage).some(
        (prompt) => isRecord(prompt.edges) && prompt.edges.create === edgeType,
      );
      const types = draftSubjectNodeTypes(stage.subject) ?? [];
      return creates ? pairsOf(types, types) : [];
    }
    case 'DyadCensus':
    case 'TieStrengthCensus':
      // A census has no subject: each prompt names the types it pairs up.
      return promptsOf(stage)
        .filter((prompt) => prompt.createEdge === edgeType)
        .flatMap((prompt) => {
          const types = typesOf(prompt, 'nodeTypes');
          return pairsOf(types, types);
        });
    case 'OneToManyDyadCensus':
      // The focal node is the source of each edge, or its target where the
      // prompt says so.
      return promptsOf(stage)
        .filter((prompt) => prompt.createEdge === edgeType)
        .flatMap((prompt) => {
          const focal = typesOf(prompt, 'focalTypes');
          const listed = typesOf(prompt, 'listedTypes');
          return prompt.focalRole === 'target'
            ? pairsOf(listed, focal)
            : pairsOf(focal, listed);
        });
    case 'NetworkComposer': {
      const draws = (Array.isArray(stage.edges) ? stage.edges : []).some(
        (edge: unknown) =>
          isRecord(edge) &&
          isRecord(edge.subject) &&
          edge.subject.type === edgeType,
      );
      const types = draftComposerNodeTypes(stage.nodes) ?? [];
      return draws ? pairsOf(types, types) : [];
    }
    case 'FamilyPedigree': {
      const stores =
        isRecord(stage.edgeConfiguration) &&
        stage.edgeConfiguration.type === edgeType;
      const types = draftSubjectNodeTypes(stage.subject) ?? [];
      return stores ? pairsOf(types, types) : [];
    }
    default:
      return [];
  }
};

/**
 * The node types that can be at the `end` end of an edge of `edgeType` that
 * the protocol's stages create, in the order in which the interview first
 * connects them, each with the stages that do. A stage connects nodes of the
 * types it shows: each Sociogram prompt that creates such edges, each Dyad
 * Census, Tie Strength Census and One-to-Many Dyad Census prompt that does,
 * each Network Composer that draws them, and each Family Pedigree that stores
 * family relationships as them. The edge type's rules then decide which of
 * those types can be at each end; an undirected edge type's ends are
 * interchangeable. Empty where no stage creates such edges.
 */
export const edgeEndNodeTypes = (
  stages: readonly unknown[],
  edgeType: string,
  end: EdgeEnd,
  codebook: Readonly<Codebook>,
): EdgeEndNodeType[] => {
  const directed = isDirectedEdgeType(codebook, edgeType);
  const byType = new Map<string, string[]>();
  for (const stage of stages) {
    if (!isRecord(stage)) continue;
    const stageId = typeof stage.id === 'string' ? stage.id : '';
    const types = new Set(
      candidatePairs(stage, edgeType)
        .filter(([source, target]) =>
          edgeTypeAllowsEndpoints(codebook, edgeType, source, target),
        )
        .flatMap(([source, target]) =>
          directed ? [end === 'first' ? source : target] : [source, target],
        ),
    );
    for (const nodeType of types) {
      byType.set(nodeType, [...(byType.get(nodeType) ?? []), stageId]);
    }
  }
  return [...byType].map(([nodeType, stageIds]) => ({
    nodeType,
    stages: stageIds,
  }));
};
