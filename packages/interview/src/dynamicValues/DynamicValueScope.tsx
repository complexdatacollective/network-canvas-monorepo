'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useSelector, useStore } from 'react-redux';

import { useFieldValueFormat } from '@codaco/fresco-ui/form/ContentLocale';
import {
  type AttributeReading,
  type CensusPrompt,
  censusShownNodeTypes,
  EMPTY_CONNECTIVITY,
  stageLogicSources,
  stageNetworkReads,
  withLogicEntities,
} from '@codaco/network-query';
import {
  type DynamicValueRole,
  dynamicValueLabelOnlyRolesAt,
  type IntrinsicDynamicValue,
  type Stage,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import {
  type DecryptionScope,
  isNumberArray,
  readCachedOutcome,
  readEncryptedAttribute,
  type StoredEncryptedAttribute,
} from '../interfaces/Anonymisation/decryptionScope';
import { useDecryptionScope } from '../interfaces/Anonymisation/useDecryptionScope';
import { getConnectivityIndex } from '../nodeLabels/connectivity';
import { getNetworkIndex } from '../selectors/networkIndex';
import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import {
  LockedAnswerContext,
  type OnLockedAnswer,
  useOnLockedAnswer,
} from './lockedAnswers';
import {
  type DynamicValueSources,
  showsDynamicValues,
} from './resolveDynamicText';
import { StageDateContext, useStageDate } from './stageDate';

const DynamicValueScopeContext = createContext<DynamicValueSources | null>(
  null,
);

/**
 * The values text can show where it is rendered: a stage's inside a stage,
 * the interview attributes elsewhere in an interview (see
 * `InterviewDynamicValues`), and null outside an interview.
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

/**
 * How text and logic read an attribute of an entity on screen that may be
 * stored encrypted: the plaintext of one that the interview's key has
 * decrypted, and an encrypted answer without plaintext otherwise, which text
 * shows as the lock. Reading never decrypts anything, nor asks to: an
 * encrypted answer without plaintext comes with `decrypt`, which tells
 * `onLocked` of it, and only text that shows the answer calls it
 * (`resolveDynamicText`). The interview then decrypts it
 * (`DecryptLockedAnswers`), as what shows a node decrypts what its label
 * shows (`useNodeLabel`). A node type's dynamic attributes may show its
 * encrypted answers wherever the node is on screen, so this is how they are
 * decrypted there.
 */
const storedAttributeReader =
  (
    nodesOf: () => readonly NcNode[],
    scope: DecryptionScope | undefined,
    onLocked: (stored: StoredEncryptedAttribute) => void,
  ): NonNullable<DynamicValueSources['readStoredAttribute']> =>
  (sources, role, variableId) => {
    const value = readOwnProperty(
      sources.attributes[role] ?? NO_ATTRIBUTES,
      variableId,
    );
    if (!isNumberArray(value)) return { kind: 'value', value };
    const variables = sources.variablesFor(role) ?? {};
    const id = sources.entityIds?.[role];
    const node =
      id === undefined
        ? undefined
        : nodesOf().find(
            (candidate) => candidate[entityPrimaryKeyProperty] === id,
          );
    if (node === undefined) {
      return variables[variableId]?.encrypted === true
        ? { kind: 'encrypted' }
        : { kind: 'value', value };
    }
    const stored = readEncryptedAttribute(
      {
        ...node,
        [entityAttributesProperty]: {
          ...node[entityAttributesProperty],
          [variableId]: value,
        },
      },
      variableId,
      variables,
    );
    if (stored === undefined) return { kind: 'value', value };
    const decrypt = () => onLocked(stored);
    if (stored.status === 'unreadable') return { kind: 'encrypted', decrypt };
    const outcome = scope ? readCachedOutcome(scope, stored.value) : undefined;
    return {
      kind: 'encrypted',
      plaintext: outcome?.readable === true ? outcome.plaintext : undefined,
      ...(outcome === undefined && { decrypt }),
    };
  };

/** `sources`, reading attributes as they are stored (`readStoredAttribute`). */
const withStoredAttributes = (
  sources: DynamicValueSources,
): DynamicValueSources => {
  const { readStoredAttribute } = sources;
  if (readStoredAttribute === undefined) return sources;
  return {
    ...sources,
    readAttribute: (role, variableId): AttributeReading =>
      readStoredAttribute(sources, role, variableId),
  };
};

const NO_NODES: readonly NcNode[] = [];

const NO_NETWORK_READS = { edges: false, nodes: false } as const;

type InterviewIntrinsics = Readonly<
  Record<IntrinsicDynamicValue, unknown> & { now: Date }
>;

/**
 * The interview attributes: today's date (`now`, fixed when the component
 * that reads it is first shown, so text does not change while the
 * participant reads it), the protocol's name, the interview language and the
 * interview's id.
 */
function useInterviewIntrinsics(): InterviewIntrinsics {
  const [now] = useState(() => new Date());
  const protocolName = useSelector(
    (state: RootState): string | undefined => state.protocol.name,
  );
  const interviewId = useSelector(
    (state: RootState): string | undefined => state.session.id,
  );
  const interviewLanguage = useFieldValueFormat().locale;
  return useMemo(
    () => ({ now, protocolName, interviewLanguage, interviewId }),
    [now, protocolName, interviewLanguage, interviewId],
  );
}

/** What text reads outside a stage: the interview attributes and nothing else. */
const interviewSources = (
  intrinsics: InterviewIntrinsics,
): DynamicValueSources => ({
  attributes: NO_ATTRIBUTES,
  intrinsics,
  variablesFor: () => undefined,
});

/**
 * Supplies the interview attributes to the text inside, for everything the
 * interview shows outside a stage: the interface text that the protocol
 * rewords (`InterfaceTextOverlay`), and the messages around the stages. A
 * stage replaces them with its own values (`StageDynamicValues`).
 */
export function InterviewDynamicValues({ children }: { children: ReactNode }) {
  const intrinsics = useInterviewIntrinsics();
  const sources = useMemo(() => interviewSources(intrinsics), [intrinsics]);
  return (
    <DynamicValueScopeContext.Provider value={sources}>
      {children}
    </DynamicValueScopeContext.Provider>
  );
}

/**
 * Supplies a stage's dynamic values to the text inside it: the interview
 * attributes (today's date, the protocol's name, the interview language and
 * the interview's id), the participant's attributes, the stage's conditions
 * and functions, and the codebook, whose entity types' dynamic attributes
 * text shows. Values are read live from the network, so a correction made
 * earlier shows at once. Entities the stage's interface is on are added
 * beneath it by `DynamicValueEntity`.
 *
 * `now` is when the stage was shown, so the text does not change while the
 * participant reads it. Node labels read the same date (`useStageDate`).
 */
export function StageDynamicValues({
  stage,
  children,
}: {
  /** Absent where no stage is shown, which leaves the interview attributes. */
  stage: Stage | undefined;
  children: ReactNode;
}) {
  const { intrinsics, sources } = useStageSources(stage);
  const showsValues = useMemo(
    () => stage !== undefined && showsDynamicValues(stage),
    [stage],
  );

  return (
    <StageDateContext.Provider value={intrinsics.now}>
      <StageShowsValuesContext.Provider value={showsValues}>
        <DynamicValueScopeContext.Provider value={sources}>
          {children}
        </DynamicValueScopeContext.Provider>
      </StageShowsValuesContext.Provider>
    </StageDateContext.Provider>
  );
}

/**
 * The dynamic values of `stage` (see `StageDynamicValues`), for words that
 * belong to a stage other than the one on screen: a Narrative Pedigree labels
 * people in the words of its source Family Pedigree stage, which are read
 * with that stage's own conditions and functions.
 */
export const useStageDynamicValueSources = (
  stage: Stage | undefined,
): DynamicValueSources => useStageSources(stage).sources;

/** A stage's dynamic values, and the interview attributes they include. */
function useStageSources(stage: Stage | undefined): Readonly<{
  intrinsics: InterviewIntrinsics;
  sources: DynamicValueSources;
}> {
  const intrinsics = useInterviewIntrinsics();
  const codebook = useSelector(getCodebook);
  const egoAttributes = useSelector(
    (state: RootState) =>
      state.session.network?.ego?.[entityAttributesProperty] ?? NO_ATTRIBUTES,
  );

  // Followed only by a stage whose text or logic asks about edges, or reads
  // the order or number of the nodes, directly or through the dynamic
  // attributes and node Labels it shows (`stageNetworkReads`), so that text
  // elsewhere is not read again each time the network changes.
  const reads = useMemo(
    () =>
      stage === undefined
        ? NO_NETWORK_READS
        : stageNetworkReads(stage, codebook),
    [stage, codebook],
  );
  const connectivity = useSelector((state: RootState) =>
    reads.edges ? getConnectivityIndex(state) : EMPTY_CONNECTIVITY,
  );
  const network = useSelector((state: RootState) =>
    reads.nodes ? getNetworkIndex(state) : undefined,
  );

  // Text reads an encrypted answer only once it is decrypted, so it is read
  // again when an outcome is recorded; what it shows without plaintext is
  // decrypted (`DecryptLockedAnswers`). The nodes are read when an encrypted
  // answer is, rather than followed, since that is rare.
  const scope = useDecryptionScope();
  const store = useStore<RootState>();
  const onLocked = useOnLockedAnswer();
  const readStoredAttribute = useMemo(
    () =>
      storedAttributeReader(
        () => store.getState().session.network?.nodes ?? NO_NODES,
        scope,
        onLocked,
      ),
    [store, scope, onLocked],
  );

  const sources = useMemo((): DynamicValueSources => {
    if (stage === undefined) return interviewSources(intrinsics);
    // What every reader of the stage's logic reads (`stageLogicSources`),
    // with the codebook, whose entity types' dynamic attributes text shows.
    return withStoredAttributes({
      ...stageLogicSources(stage, {
        codebook,
        egoAttributes,
        intrinsics,
        network,
        connectivity,
      }),
      codebook,
      readStoredAttribute,
    });
  }, [
    codebook,
    stage,
    egoAttributes,
    intrinsics,
    connectivity,
    network,
    readStoredAttribute,
  ]);
  return useMemo(() => ({ intrinsics, sources }), [intrinsics, sources]);
}

/**
 * Everything text inside a stage reads about its dynamic values: the values
 * themselves, whether the stage shows any, the date the stage reads as today
 * (`useStageDate`), and where it tells of the encrypted answers that it shows
 * without plaintext (`DecryptLockedAnswers`).
 */
export type DynamicValueScope = Readonly<{
  sources: DynamicValueSources | null;
  showsValues: boolean;
  date?: Date;
  onLocked?: OnLockedAnswer;
}>;

const IGNORE_LOCKED_ANSWER: OnLockedAnswer = () => undefined;

/**
 * The dynamic values where it is called, to supply again with
 * `RestoreDynamicValueScope` where content written here is rendered elsewhere
 * in the tree, as a stage's controls in the navigation.
 */
export const useDynamicValueScope = (): DynamicValueScope => {
  const sources = useContext(DynamicValueScopeContext);
  const showsValues = useContext(StageShowsValuesContext);
  const date = useStageDate();
  const onLocked = useOnLockedAnswer();
  return useMemo(
    () => ({ sources, showsValues, date, onLocked }),
    [sources, showsValues, date, onLocked],
  );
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
    <StageDateContext.Provider value={scope.date}>
      <LockedAnswerContext.Provider
        value={scope.onLocked ?? IGNORE_LOCKED_ANSWER}
      >
        <StageShowsValuesContext.Provider value={scope.showsValues}>
          <DynamicValueScopeContext.Provider value={scope.sources}>
            {children}
          </DynamicValueScopeContext.Provider>
        </StageShowsValuesContext.Provider>
      </LockedAnswerContext.Provider>
    </StageDateContext.Provider>
  );
}

type RoleValues<T> = Readonly<Partial<Record<DynamicValueRole, T | undefined>>>;

type CensusStage = Extract<
  Stage,
  { type: 'DyadCensus' | 'TieStrengthCensus' | 'OneToManyDyadCensus' }
>;

/**
 * The entities on screen for text, as `DynamicValueEntity` puts them there:
 * each role's attributes, entity type and id, and each node role's label.
 */
export type DynamicValueEntities = Readonly<{
  attributes?: RoleValues<Readonly<Record<string, unknown>>>;
  /**
   * The label each node on screen shows (`useNodeLabel`), which the
   * stage's own text shows as its Label, so that the text names a node as
   * the node shows itself, decrypted where the node is. A node an interface
   * shows by a label of its own (the Family Pedigree's person form) is given
   * that. Codebook text (a node type's dynamic attributes) never reads it,
   * and shows the node type's own Label on every stage.
   */
  labels?: RoleValues<string>;
  /**
   * The id of each entity that is saved in the network, which a condition
   * that asks about a node's edges finds them by. One not saved yet (a node
   * a form is adding) has none, and so no edges.
   */
  ids?: RoleValues<string>;
  /**
   * The entity type of each node and edge on screen, whose dynamic
   * attributes text shows for it.
   */
  types?: RoleValues<string>;
  /**
   * The Node number of each node on screen that is not in the network yet
   * (a node a form is adding).
   */
  nodeNumbers?: RoleValues<number>;
  /**
   * Whether each node that may be the participant is. Only the stage's own
   * text and logic read it; codebook text never does.
   */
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

/**
 * `sources` with `entities` on screen, for text resolved outside the React
 * tree below a `DynamicValueEntity` (a dialog opened from an event), and for
 * every judgement of a form's logic, which reads what its text reads
 * (`withLogicEntities`).
 */
export const withDynamicValueEntities = (
  sources: DynamicValueSources,
  entities: DynamicValueEntities,
): DynamicValueSources =>
  withStoredAttributes(withLogicEntities(sources, entities, sources.codebook));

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
  types,
  nodeNumbers,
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
            types,
            nodeNumbers,
            participants,
            node,
            labelOnlyRoles,
          }),
    [
      parent,
      attributes,
      labels,
      ids,
      types,
      nodeNumbers,
      participants,
      node,
      labelOnlyRoles,
    ],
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
