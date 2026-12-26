import {
  codebookDynamicAttributeStarts,
  type DynamicValueRole,
  dynamicValueLabelOnlyRolesAt,
  dynamicValueNameFor,
  dynamicValueNamesIn,
  getStageNodeTypes,
  networkReadThrough,
  parseDynamicValueName,
  type ResolvedSubject,
  resolveSubjectValue,
  type Stage,
  type TextReadStart,
  textReads,
  type ValuesCodebook,
} from '@codaco/protocol-validation';

import type { ConnectivityIndex } from './connectivity.ts';
import type { NetworkIndex } from './networkIndex.ts';
import type { InterviewValues, LogicSources } from './sources.ts';
import type { ValueCache } from './valueCache.ts';

/**
 * The sources of logic on a stage, before any entity is on screen. The
 * interview's own values are always given.
 */
export type StageLogicSources = LogicSources &
  Readonly<{
    interviewValues: InterviewValues;
  }>;

/** A stage that asks about pairs of nodes. */
export type CensusStage = Extract<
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
 * network's nodes in order and how they are connected, the interview's
 * own values, today's date, the participant's attributes), and everything else
 * follows from the stage: its conditions and functions, and the type of its
 * subject. A host that leaves the network out reads Node number and Number of
 * nodes as missing, so it may do that only for a stage that reads neither, and
 * one that leaves out how the network is connected may do that only for a stage
 * that asks about no edges (`stageNetworkReads`). `values` keeps the values of
 * dynamic attributes between readings, for as long as the network, the codebook
 * and the date stay the same (see `ValueCache`).
 *
 * The node or edge that a form describes is of the stage's subject type
 * (`stageSubjectOf`). The type of any other entity (the nodes a census asks
 * about, an edge's ends) comes with it (`withLogicEntities`). Where the nodes a
 * census asks about can be of several types, text names them only by their
 * labels (`labelOnlyRoles`).
 */
export const stageLogicSources = (
  stage: Stage,
  {
    codebook,
    egoAttributes,
    interviewValues,
    networkIndex,
    connectivity,
    today,
    values,
  }: Readonly<{
    codebook: ValuesCodebook | undefined;
    egoAttributes: Readonly<Record<string, unknown>>;
    interviewValues: InterviewValues;
    networkIndex: NetworkIndex | undefined;
    connectivity: ConnectivityIndex | undefined;
    today: string | undefined;
    values?: ValueCache | undefined;
  }>,
): StageLogicSources => {
  const resolved = stageSubjectOf(stage);
  const subject = resolved?.entity === 'ego' ? undefined : resolved;
  return {
    interviewValues,
    codebook,
    today,
    values,
    attributes: { ego: egoAttributes },
    conditions: stage.conditions,
    functions: stage.functions,
    networkIndex,
    types: subject === undefined ? {} : { [subject.entity]: subject.type },
    connectivity,
    labelOnlyRoles: dynamicValueLabelOnlyRolesAt(
      stage,
      'prompt',
      stageNodeTypeCount(stage),
    ),
  };
};

type RoleValues<T> = Readonly<Partial<Record<DynamicValueRole, T | undefined>>>;

/**
 * The entities on screen, by role. A role given `undefined` is taken off
 * screen.
 */
export type LogicEntities = Readonly<{
  attributes?: RoleValues<Readonly<Record<string, unknown>>>;
  /**
   * The label that each node on screen shows, which the stage's own text shows
   * as its Label, so that the text names a node as the node shows itself,
   * decrypted where the node is. No text of the codebook reads it.
   */
  labels?: RoleValues<string>;
  /**
   * The id of each entity that is in the network, by which a condition or a
   * function that asks about a node's edges finds them. One that is not saved
   * yet (a node that a form is adding) has none, and so no edges, unless the
   * stage draws it already.
   */
  ids?: RoleValues<string>;
  /**
   * The entity type of each node and edge on screen, whose variables describe
   * its attributes and whose dynamic attributes text shows for it. The node or
   * edge that a form describes is of the stage's subject type where none is
   * given (`stageLogicSources`).
   */
  types?: RoleValues<string>;
  /**
   * The Node number of each node on screen that is not in the network yet (a
   * node that a form is adding).
   */
  nodeNumbers?: RoleValues<number>;
  /**
   * The roles whose node text shows only by its label, where they differ
   * from the stage's (a census prompt's own).
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
}>;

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
 * synthetic data all read the same values.
 */
export const withLogicEntities = <S extends LogicSources>(
  sources: S,
  {
    attributes,
    labels,
    ids,
    types,
    nodeNumbers,
    labelOnlyRoles,
  }: LogicEntities,
): S => ({
  ...sources,
  ...(labelOnlyRoles !== undefined && { labelOnlyRoles }),
  attributes: withRoles(sources.attributes, attributes),
  labelOverrides: withRoles(sources.labelOverrides ?? {}, labels),
  entityIds: withRoles(sources.entityIds ?? {}, ids),
  types: withRoles(sources.types ?? {}, types),
  nodeNumbers: withRoles(sources.nodeNumbers ?? {}, nodeNumbers),
});

/**
 * The names of the contextual attributes that the text of a stage uses, in
 * whatever part of the stage each piece of text is.
 */
const contextualAttributeNamesIn = (value: unknown): readonly string[] => {
  if (typeof value === 'string') {
    if (!value.includes('{')) return [];
    return dynamicValueNamesIn(value).filter(
      (name) => parseDynamicValueName(name)?.kind === 'contextualAttribute',
    );
  }
  return typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(contextualAttributeNamesIn)
    : [];
};

/**
 * What the text and logic on `stage` can read of the network besides its
 * entities' answers (`textReads`): whether a condition or a function asks about
 * edges (`edges`), and whether a function or a contextual attribute reads the
 * order or number of the nodes (`nodes`). Its logic may read any of its conditions and functions, and its
 * text may show any dynamic attribute of any entity type that is on screen or
 * of the interview, so the walk starts from all of them. The label of each
 * node on screen is given where the stage's own text shows it, so that is not
 * followed. Text outside a stage (`stage` undefined) shows only the
 * interview's dynamic attributes.
 */
export const stageNetworkReads = (
  stage: Stage | undefined,
  codebook: ValuesCodebook | undefined,
): Readonly<{ edges: boolean; nodes: boolean }> => {
  const place = {
    kind: 'stage',
    conditions: stage?.conditions,
    functions: stage?.functions,
  } as const;
  const starts: TextReadStart[] = [
    ...Object.keys(stage?.conditions ?? {}).map((conditionId) => ({
      name: dynamicValueNameFor({ kind: 'condition', conditionId }),
      place,
    })),
    ...Object.keys(stage?.functions ?? {}).map((id) => ({
      name: dynamicValueNameFor({ kind: 'function', id }),
      place,
    })),
    ...contextualAttributeNamesIn(stage).map((name) => ({ name, place })),
    ...codebookDynamicAttributeStarts(
      stage === undefined ? { interview: codebook?.interview } : codebook,
    ),
  ];
  const { edges, nodeOrder, countedTypes } = networkReadThrough(
    textReads(starts, codebook),
  );
  return { edges, nodes: nodeOrder || countedTypes.length > 0 };
};
