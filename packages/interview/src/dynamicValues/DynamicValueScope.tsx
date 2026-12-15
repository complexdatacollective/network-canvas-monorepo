'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import {
  type Codebook,
  type DynamicValueRole,
  dynamicValueLabelOnlyRolesAt,
  getStageNodeTypes,
  type IntrinsicDynamicValue,
  type ResolvedSubject,
  resolveSubjectValue,
  type Stage,
  type Variable,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import {
  EMPTY_CONNECTIVITY,
  getConnectivityIndex,
} from '../nodeLabels/connectivity';
import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { conditionReadsNetwork } from './conditions';
import {
  type DynamicValueSources,
  showsDynamicValues,
} from './resolveDynamicText';

const DynamicValueScopeContext = createContext<DynamicValueSources | null>(
  null,
);

/**
 * The values text can show where it is rendered, or null outside a stage.
 * Read by the protocol text resolver; nothing else needs it.
 */
export const useDynamicValueSources = (): DynamicValueSources | null =>
  useContext(DynamicValueScopeContext);

const StageShowsValuesContext = createContext(false);

/**
 * Whether any of the stage's text shows or chooses its wording by a value.
 * A form follows its answers as they are given only on such a stage, since
 * nothing else would read them.
 */
export const useStageShowsDynamicValues = (): boolean =>
  useContext(StageShowsValuesContext);

const NO_ATTRIBUTES: Readonly<Record<string, unknown>> = {};
const NO_LABELS: Readonly<Partial<Record<DynamicValueRole, string>>> = {};

type EntityVariables = Readonly<Record<string, Variable>> | undefined;

type CensusStage = Extract<
  Stage,
  { type: 'DyadCensus' | 'TieStrengthCensus' | 'OneToManyDyadCensus' }
>;

type CensusPrompt = CensusStage['prompts'][number];

const isCensusStage = (stage: Stage): stage is CensusStage =>
  stage.type === 'DyadCensus' ||
  stage.type === 'TieStrengthCensus' ||
  stage.type === 'OneToManyDyadCensus';

/**
 * The node types that the nodes census prompts are about can be of, each
 * once: a Dyad Census or Tie Strength Census prompt's node types, or a
 * One-to-Many Dyad Census prompt's focal types.
 */
const censusShownNodeTypes = (prompts: readonly CensusPrompt[]): string[] => [
  ...new Set(
    prompts.flatMap((prompt) =>
      'nodeTypes' in prompt ? prompt.nodeTypes : prompt.focalTypes,
    ),
  ),
];

/**
 * The subject whose attributes the stage's text can show. A census stage has
 * none of its own: its text can show the attributes of the one node type
 * that its prompts are about, when there is only one.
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

const subjectVariables = (
  codebook: Codebook | undefined,
  stage: Stage,
): Readonly<Record<'node' | 'edge', EntityVariables>> => {
  const subject = stageSubjectOf(stage);
  if (subject === undefined || subject.entity === 'ego') {
    return { node: undefined, edge: undefined };
  }
  const variables =
    subject.entity === 'node'
      ? codebook?.node?.[subject.type]?.variables
      : codebook?.edge?.[subject.type]?.variables;
  return {
    node: subject.entity === 'node' ? (variables ?? {}) : undefined,
    edge: subject.entity === 'edge' ? (variables ?? {}) : undefined,
  };
};

/**
 * Supplies a stage's dynamic values to the text inside it: today's date, the
 * participant's attributes and the stage's conditions, read live from the
 * network so a correction made earlier shows at once. Entities the stage's
 * interface is on are added beneath it by `DynamicValueEntity`.
 *
 * `now` is when the stage was shown, so the text does not change while the
 * participant reads it.
 */
export function StageDynamicValues({
  stage,
  children,
}: {
  /** Absent where no stage is shown, which leaves text without values. */
  stage: Stage | undefined;
  children: ReactNode;
}) {
  const [now] = useState(() => new Date());
  const codebook = useSelector(getCodebook);
  const egoAttributes = useSelector(
    (state: RootState) =>
      state.session.network?.ego?.[entityAttributesProperty] ?? NO_ATTRIBUTES,
  );

  // Followed only by a stage whose conditions ask about edges, so that text
  // elsewhere is not read again each time the network changes.
  const readsNetwork = useMemo(
    () => Object.values(stage?.conditions ?? {}).some(conditionReadsNetwork),
    [stage],
  );
  const connectivity = useSelector((state: RootState) =>
    readsNetwork ? getConnectivityIndex(state) : EMPTY_CONNECTIVITY,
  );

  const sources = useMemo((): DynamicValueSources | null => {
    if (stage === undefined) return null;
    const variables = subjectVariables(codebook, stage);
    const intrinsics: Record<IntrinsicDynamicValue, unknown> = { now };
    const subject = stageSubjectOf(stage);
    return {
      intrinsics,
      attributes: { ego: egoAttributes },
      labels: NO_LABELS,
      conditions: stage.conditions,
      nodeType: subject?.entity === 'node' ? subject.type : undefined,
      connectivity,
      labelOnlyRoles: dynamicValueLabelOnlyRolesAt(
        stage,
        'prompt',
        stageNodeTypeCount(stage),
      ),
      variablesFor: (role) => {
        if (role === 'ego') return codebook?.ego?.variables ?? {};
        if (role === 'edge') return variables.edge;
        // An edge's ends are nodes of any type, shown only by their labels.
        if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
        return variables.node;
      },
    };
  }, [codebook, stage, egoAttributes, now, connectivity]);
  const showsValues = useMemo(
    () => stage !== undefined && showsDynamicValues(stage),
    [stage],
  );

  return (
    <StageShowsValuesContext.Provider value={showsValues}>
      <DynamicValueScopeContext.Provider value={sources}>
        {children}
      </DynamicValueScopeContext.Provider>
    </StageShowsValuesContext.Provider>
  );
}

/** Everything text inside a stage reads about its dynamic values. */
export type DynamicValueScope = Readonly<{
  sources: DynamicValueSources | null;
  showsValues: boolean;
}>;

/**
 * The dynamic values where it is called, to supply again with
 * `RestoreDynamicValueScope` where content written here is rendered elsewhere
 * in the tree, as a stage's controls in the navigation.
 */
export const useDynamicValueScope = (): DynamicValueScope => {
  const sources = useContext(DynamicValueScopeContext);
  const showsValues = useContext(StageShowsValuesContext);
  return useMemo(() => ({ sources, showsValues }), [sources, showsValues]);
};

/** Supplies the dynamic values read by `useDynamicValueScope` to its children. */
export function RestoreDynamicValueScope({
  scope,
  children,
}: {
  scope: DynamicValueScope;
  children: ReactNode;
}) {
  return (
    <StageShowsValuesContext.Provider value={scope.showsValues}>
      <DynamicValueScopeContext.Provider value={scope.sources}>
        {children}
      </DynamicValueScopeContext.Provider>
    </StageShowsValuesContext.Provider>
  );
}

type RoleValues<T> = Readonly<Partial<Record<DynamicValueRole, T | undefined>>>;

/**
 * The entities on screen for text, as `DynamicValueEntity` puts them there:
 * each role's attributes, and each node role's label (`useNodeLabel`).
 */
export type DynamicValueEntities = Readonly<{
  attributes?: RoleValues<Readonly<Record<string, unknown>>>;
  labels?: RoleValues<string>;
  /**
   * The id of each entity that is saved in the network, which a condition
   * that asks about a node's edges finds them by. One not saved yet (a node
   * a form is adding) has none, and so no edges.
   */
  ids?: RoleValues<string>;
  /** Whether each node that may be the participant is. */
  participants?: RoleValues<boolean>;
  /**
   * The type of the nodes on screen and their codebook variables, where they
   * are not of the stage's subject (a Network Composer node entry's, or the
   * one node type of a census prompt).
   */
  node?: Readonly<{
    type: string;
    variables: Readonly<Record<string, Variable>>;
  }>;
  /**
   * The roles whose node text shows only by its label, where they differ
   * from the stage's (a census prompt's own, see `useCensusPromptValues`).
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
}>;

/** `values` with each role in `given` replaced, and each given undefined removed. */
const withRoles = <T,>(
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

// The roles that are not a node of the stage's subject.
const NOT_SUBJECT_NODE_ROLES: ReadonlySet<DynamicValueRole> =
  new Set<DynamicValueRole>(['ego', 'edge', 'edgeFrom', 'edgeTo']);

/**
 * `sources` with `entities` on screen, for text resolved outside the React
 * tree below a `DynamicValueEntity` (a dialog opened from an event).
 */
export const withDynamicValueEntities = (
  sources: DynamicValueSources,
  {
    attributes,
    labels,
    ids,
    participants,
    node,
    labelOnlyRoles,
  }: DynamicValueEntities,
): DynamicValueSources => ({
  ...sources,
  attributes: withRoles(sources.attributes, attributes),
  labels: withRoles(sources.labels, labels),
  entityIds: withRoles(sources.entityIds ?? {}, ids),
  participants: withRoles(sources.participants ?? {}, participants),
  ...(node !== undefined && {
    nodeType: node.type,
    variablesFor: (role) =>
      NOT_SUBJECT_NODE_ROLES.has(role)
        ? sources.variablesFor(role)
        : node.variables,
  }),
  ...(labelOnlyRoles !== undefined && { labelOnlyRoles }),
});

/**
 * Puts entities on screen for the text inside: the node a form describes,
 * the pair a census asks about, the focal node of a one-to-many census.
 * Their attributes are read as given, so a caller passes live values (a
 * form's answers so far over what is stored) where the text should follow
 * them, and each node's label as it shows it. A role given `undefined` is not
 * on screen, and its values read as missing. Outside a stage it does nothing.
 */
export function DynamicValueEntity({
  attributes,
  labels,
  ids,
  participants,
  node,
  labelOnlyRoles,
  children,
}: DynamicValueEntities & { children: ReactNode }) {
  const parent = useContext(DynamicValueScopeContext);
  const sources = useMemo(
    () =>
      parent === null
        ? null
        : withDynamicValueEntities(parent, {
            attributes,
            labels,
            ids,
            participants,
            node,
            labelOnlyRoles,
          }),
    [parent, attributes, labels, ids, participants, node, labelOnlyRoles],
  );

  return (
    <DynamicValueScopeContext.Provider value={sources}>
      {children}
    </DynamicValueScopeContext.Provider>
  );
}

/**
 * What the text of a census prompt can show about the nodes the prompt is
 * about: the attributes of its node type when it is about one (for a
 * One-to-Many Dyad Census prompt, one focal type), or only their labels when
 * it is about several. Pass the result to the `DynamicValueEntity` that puts
 * the prompt's nodes on screen.
 */
export function useCensusPromptValues(
  stage: CensusStage,
  prompt: CensusPrompt,
): Pick<DynamicValueEntities, 'node' | 'labelOnlyRoles'> {
  const codebook = useSelector(getCodebook);
  return useMemo(() => {
    const nodeTypes = censusShownNodeTypes([prompt]);
    const [only, ...others] = nodeTypes;
    return {
      labelOnlyRoles: dynamicValueLabelOnlyRolesAt(
        stage,
        'prompt',
        nodeTypes.length,
      ),
      ...(only !== undefined &&
        others.length === 0 && {
          node: {
            type: only,
            variables: codebook?.node?.[only]?.variables ?? {},
          },
        }),
    };
  }, [codebook, stage, prompt]);
}
