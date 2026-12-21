import {
  codebookDynamicAttributeStarts,
  type DynamicValueRole,
  dynamicValueLabelOnlyRolesAt,
  dynamicValueNameFor,
  getStageNodeTypes,
  type IntrinsicDynamicValue,
  type ResolvedSubject,
  resolveSubjectValue,
  type Stage,
  type TextReadsCodebook,
  type TextReadStart,
  textReads,
  type Variable,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { ConnectivityIndex } from './connectivity.ts';
import type { NetworkIndex } from './networkIndex.ts';
import type { LogicSources } from './sources.ts';
import { networkReadThrough } from './textReads.ts';

type Variables = Readonly<Record<string, Variable>>;

/**
 * What of a codebook the logic of a stage reads: the variables of the
 * participant and of each node and edge type (Find attribute looks among
 * them). A full codebook is one, and so is the structural codebook that
 * synthetic data is made from.
 */
export type VariablesCodebook = Readonly<{
  ego?: Readonly<{ variables?: Variables | undefined }> | undefined;
  node?:
    | Readonly<Record<string, Readonly<{ variables?: Variables | undefined }>>>
    | undefined;
  edge?:
    | Readonly<Record<string, Readonly<{ variables?: Variables | undefined }>>>
    | undefined;
}>;

/**
 * The sources of logic on a stage, before any entity is on screen. The
 * interview values and the codebook variables are always given.
 */
export type StageLogicSources = LogicSources &
  Readonly<{
    intrinsics: Readonly<Partial<Record<IntrinsicDynamicValue, unknown>>>;
    variablesFor: (role: DynamicValueRole) => Variables | undefined;
  }>;

type CensusStage = Extract<
  Stage,
  { type: 'DyadCensus' | 'TieStrengthCensus' | 'OneToManyDyadCensus' }
>;

/** A prompt of a census stage. */
export type CensusPrompt = CensusStage['prompts'][number];

const isCensusStage = (stage: Stage): stage is CensusStage =>
  stage.type === 'DyadCensus' ||
  stage.type === 'TieStrengthCensus' ||
  stage.type === 'OneToManyDyadCensus';

/**
 * The node types that the nodes census prompts are about can be of, each
 * once: a Dyad Census or Tie Strength Census prompt's node types, or a
 * One-to-Many Dyad Census prompt's focal types.
 */
export const censusShownNodeTypes = (
  prompts: readonly CensusPrompt[],
): string[] => [
  ...new Set(
    prompts.flatMap((prompt) =>
      'nodeTypes' in prompt ? prompt.nodeTypes : prompt.focalTypes,
    ),
  ),
];

/**
 * The subject whose attributes the stage's text and logic can read. A census
 * stage has none of its own: its text can read the attributes of the one
 * node type that its prompts are about, when there is only one. A stage of
 * several node types has none either.
 */
const stageSubjectOf = (stage: Stage): ResolvedSubject | undefined => {
  if (isCensusStage(stage)) {
    const [only, ...others] = censusShownNodeTypes(stage.prompts);
    return only !== undefined && others.length === 0
      ? { entity: 'node', type: only }
      : undefined;
  }
  return 'subject' in stage ? resolveSubjectValue(stage.subject) : undefined;
};

/** The number of node types that the nodes the stage's text is about can be of. */
const stageNodeTypeCount = (stage: Stage): number =>
  isCensusStage(stage)
    ? censusShownNodeTypes(stage.prompts).length
    : getStageNodeTypes(stage).length;

/**
 * What logic on `stage` reads before any entity is on screen, wherever it
 * is read: by the interview as it shows the stage, and by synthetic data as
 * it answers the stage's forms. Each host supplies what it knows (the
 * network's nodes in order and how they are connected, the interview
 * values, the participant's attributes), and everything else follows from
 * the stage: its conditions and functions, and the codebook variables of its
 * subject. A host that leaves the network out reads Node number and Number of
 * nodes as missing, so it may do that only for a stage that reads neither,
 * and one that leaves out how the network is connected may do that only for
 * a stage that asks about no edges (`stageNetworkReads`).
 *
 * The node roles (a form's node, the nodes a census asks about) are nodes of
 * the stage's subject type (`stageSubjectOf`); an edge's ends are nodes of
 * any type, whose variables `withLogicEntities` gives once their types are
 * known. Where the nodes a census asks about can be of several types, text
 * names them only by their labels (`labelOnlyRoles`).
 */
export const stageLogicSources = (
  stage: Stage,
  {
    codebook,
    egoAttributes,
    intrinsics,
    network,
    connectivity,
  }: Readonly<{
    codebook: VariablesCodebook | undefined;
    egoAttributes: Readonly<Record<string, unknown>>;
    intrinsics: Readonly<Partial<Record<IntrinsicDynamicValue, unknown>>>;
    network: NetworkIndex | undefined;
    connectivity: ConnectivityIndex | undefined;
  }>,
): StageLogicSources => {
  const resolved = stageSubjectOf(stage);
  const subject = resolved?.entity === 'ego' ? undefined : resolved;
  const subjectVariables =
    subject === undefined
      ? undefined
      : ((subject.entity === 'node'
          ? codebook?.node?.[subject.type]?.variables
          : codebook?.edge?.[subject.type]?.variables) ?? {});
  return {
    intrinsics,
    attributes: { ego: egoAttributes },
    conditions: stage.conditions,
    functions: stage.functions,
    network,
    types: subject === undefined ? {} : { [subject.entity]: subject.type },
    nodeType: subject?.entity === 'node' ? subject.type : undefined,
    connectivity,
    labelOnlyRoles: dynamicValueLabelOnlyRolesAt(
      stage,
      'prompt',
      stageNodeTypeCount(stage),
    ),
    variablesFor: (role) => {
      if (role === 'ego') return codebook?.ego?.variables ?? {};
      if (role === 'edge') {
        return subject?.entity === 'edge' ? subjectVariables : undefined;
      }
      // An edge's ends are nodes of any type: what shows them gives their
      // types (`withLogicEntities`).
      if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
      return subject?.entity === 'node' ? subjectVariables : undefined;
    },
  };
};

type RoleValues<T> = Readonly<Partial<Record<DynamicValueRole, T | undefined>>>;

/**
 * The entities on screen, by role: each one's attributes, label, id (for
 * one saved in the network), entity type, Node number (for a node not in the
 * network yet), and whether it is the participant. A role given `undefined`
 * is taken off screen.
 */
export type LogicEntities = Readonly<{
  attributes?: RoleValues<Readonly<Record<string, unknown>>>;
  labels?: RoleValues<string>;
  ids?: RoleValues<string>;
  types?: RoleValues<string>;
  nodeNumbers?: RoleValues<number>;
  participants?: RoleValues<boolean>;
  /**
   * The type of the nodes on screen and their codebook variables, where they
   * are not of the stage's subject (a Network Composer node entry's, or the
   * one node type of a census prompt).
   */
  node?: Readonly<{ type: string; variables: Variables }>;
  /**
   * The roles whose node text shows only by its label, where they differ
   * from the stage's (a census prompt's own).
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
}>;

// The roles that are not a node of the stage's subject.
const NOT_SUBJECT_NODE_ROLES: ReadonlySet<DynamicValueRole> =
  new Set<DynamicValueRole>(['ego', 'edge', 'edgeFrom', 'edgeTo']);

/** `values` with each role in `given` replaced, and each given undefined removed. */
const withRoles = <T>(
  values: Readonly<Partial<Record<DynamicValueRole, T>>>,
  given: RoleValues<T> | undefined,
): Readonly<Partial<Record<DynamicValueRole, T>>> => {
  if (given === undefined) return values;
  const merged: Partial<Record<DynamicValueRole, T>> = { ...values };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- RoleValues is keyed only by DynamicValueRole, which Object.entries types as string
  for (const [role, value] of Object.entries(given) as [
    DynamicValueRole,
    T | undefined,
  ][]) {
    if (value === undefined) delete merged[role];
    else merged[role] = value;
  }
  return merged;
};

/**
 * `sources` with `entities` on screen: what every reader of the logic of a
 * place where entities are shown (a form, a census) gives it, so that the
 * interview's text, its judgement of which fields a form shows, and
 * synthetic data all read the same values. The ends of an edge (`edgeFrom`,
 * `edgeTo`) are nodes of any type, so their attributes are described by the
 * node type of `codebook` that `types` gives each.
 */
export const withLogicEntities = <S extends LogicSources>(
  sources: S,
  {
    attributes,
    labels,
    ids,
    types,
    nodeNumbers,
    participants,
    node,
    labelOnlyRoles,
  }: LogicEntities,
  codebook: VariablesCodebook | undefined,
): S => {
  const typesOnScreen = withRoles(sources.types ?? {}, types);
  const variablesFor =
    node === undefined
      ? sources.variablesFor
      : (role: DynamicValueRole) =>
          NOT_SUBJECT_NODE_ROLES.has(role)
            ? sources.variablesFor?.(role)
            : node.variables;
  return {
    ...sources,
    ...(node !== undefined && { nodeType: node.type }),
    ...(labelOnlyRoles !== undefined && { labelOnlyRoles }),
    attributes: withRoles(sources.attributes, attributes),
    labelOverrides: withRoles(sources.labelOverrides ?? {}, labels),
    entityIds: withRoles(sources.entityIds ?? {}, ids),
    types: typesOnScreen,
    nodeNumbers: withRoles(sources.nodeNumbers ?? {}, nodeNumbers),
    participants: withRoles(sources.participants ?? {}, participants),
    variablesFor: (role: DynamicValueRole) => {
      const known = variablesFor?.(role);
      if (known !== undefined || (role !== 'edgeFrom' && role !== 'edgeTo')) {
        return known;
      }
      const type = typesOnScreen[role];
      return type === undefined || codebook?.node === undefined
        ? undefined
        : readOwnProperty(codebook.node, type)?.variables;
    },
  };
};

/**
 * What the text and logic on `stage` can read of the network besides its
 * entities' answers (`textReads`): whether a condition asks about edges
 * (`edges`), and whether a function reads the order or number of the nodes
 * (`nodes`). Its logic may read any of its conditions and functions, and its
 * text may show any dynamic attribute of any entity type that is on screen,
 * so the walk starts from all of them. It follows them through the dynamic
 * attributes and node Labels that they show, the default Label's Node
 * number included. The label of each node on screen is given where the
 * stage's own text shows it, so that is not followed.
 */
export const stageNetworkReads = (
  stage: Stage,
  codebook: TextReadsCodebook | undefined,
): Readonly<{ edges: boolean; nodes: boolean }> => {
  const place = {
    kind: 'stage',
    conditions: stage.conditions,
    functions: stage.functions,
  } as const;
  const starts: TextReadStart[] = [
    ...Object.keys(stage.conditions ?? {}).map((conditionId) => ({
      name: dynamicValueNameFor({ kind: 'condition', conditionId }),
      place,
    })),
    ...Object.keys(stage.functions ?? {}).map((id) => ({
      name: dynamicValueNameFor({ kind: 'function', id }),
      place,
    })),
    ...codebookDynamicAttributeStarts(codebook),
  ];
  const { edges, nodeOrder, counts } = networkReadThrough(
    textReads(starts, codebook),
  );
  return { edges, nodes: nodeOrder || counts };
};
