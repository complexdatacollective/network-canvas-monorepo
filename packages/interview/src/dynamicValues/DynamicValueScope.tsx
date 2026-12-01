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
  conditionReads,
  EMPTY_CONNECTIVITY,
} from '@codaco/network-query';
import type {
  Codebook,
  Conditions,
  DynamicValueRole,
  Functions,
  IntrinsicDynamicValue,
  Stage,
  Variable,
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
import { useOnLockedAnswer } from './lockedAnswers';
import {
  type DynamicValueSources,
  showsDynamicValues,
} from './resolveDynamicText';
import { StageDateContext } from './stageDate';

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

type EntityVariables = Readonly<Record<string, Variable>> | undefined;

const subjectVariables = (
  codebook: Codebook | undefined,
  stage: Stage,
): Readonly<Record<'node' | 'edge', EntityVariables>> => {
  const subject = 'subject' in stage ? stage.subject : undefined;
  if (subject === undefined) {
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

/** What of an owner of definitions text can read: its conditions and functions. */
type DefinitionOwner = Readonly<{
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/**
 * The codebook entity types whose dynamic attributes text can show. A
 * type's Label is shown as each node on screen shows it (its label is
 * given), so only its other dynamic attributes are read here.
 */
const ownersWithDynamicAttributes = (
  codebook: Codebook | undefined,
): DefinitionOwner[] =>
  [
    codebook?.ego,
    ...Object.values(codebook?.node ?? {}),
    ...Object.values(codebook?.edge ?? {}),
  ].filter(
    (owner): owner is NonNullable<typeof owner> =>
      owner !== undefined &&
      Object.keys(owner.dynamicAttributes ?? {}).length > 0,
  );

/**
 * What the text of `stage` reads of the network besides its entities'
 * answers: the edges that its conditions ask about, and the order and
 * number of the nodes that its functions read, directly or through the
 * codebook's dynamic attributes.
 */
const networkReadBy = (
  stage: Stage | undefined,
  codebook: Codebook | undefined,
): Readonly<{ edges: boolean; nodes: boolean }> => {
  const owners: DefinitionOwner[] = [
    ...(stage === undefined ? [] : [stage]),
    ...ownersWithDynamicAttributes(codebook),
  ];
  let edges = false;
  let nodes = false;
  for (const { conditions, functions } of owners) {
    for (const condition of Object.values(conditions ?? {})) {
      const reads = conditionReads(condition, functions ?? {});
      edges ||= reads.edges;
    }
    nodes ||= Object.values(functions ?? {}).some(
      (use) =>
        use.function === 'nodeNumber' || use.function === 'numberOfNodes',
    );
  }
  return { edges, nodes };
};

/**
 * How text reads an attribute of an entity on screen that may be stored
 * encrypted: the plaintext of one that the interview's key has decrypted,
 * and an encrypted answer without plaintext otherwise, which text shows as
 * the lock. Reading never decrypts anything: it tells `onLocked` of each
 * stored answer that it read without plaintext, which the interview then
 * decrypts (`DecryptLockedAnswers`), as what shows a node decrypts what its
 * label shows (`useNodeLabel`). A node type's dynamic attributes may show
 * its encrypted answers wherever the node is on screen, so this is how they
 * are decrypted there.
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
    if (stored.status === 'unreadable') {
      onLocked(stored);
      return { kind: 'encrypted' };
    }
    const outcome = scope ? readCachedOutcome(scope, stored.value) : undefined;
    if (outcome === undefined) onLocked(stored);
    return {
      kind: 'encrypted',
      plaintext: outcome?.readable === true ? outcome.plaintext : undefined,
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
  /** Absent where no stage is shown, which leaves text without values. */
  stage: Stage | undefined;
  children: ReactNode;
}) {
  const [now] = useState(() => new Date());
  const codebook = useSelector(getCodebook);
  const protocolName = useSelector(
    (state: RootState): string | undefined => state.protocol.name,
  );
  const interviewId = useSelector(
    (state: RootState): string | undefined => state.session.id,
  );
  const interviewLanguage = useFieldValueFormat().locale;
  const egoAttributes = useSelector(
    (state: RootState) =>
      state.session.network?.ego?.[entityAttributesProperty] ?? NO_ATTRIBUTES,
  );

  // Followed only by a stage whose text asks about edges, or reads the order
  // or number of the nodes, so that text elsewhere is not read again each
  // time the network changes.
  const reads = useMemo(
    () => networkReadBy(stage, codebook),
    [stage, codebook],
  );
  const connectivity = useSelector((state: RootState) =>
    reads.edges ? getConnectivityIndex(state) : EMPTY_CONNECTIVITY,
  );
  const network = useSelector((state: RootState) =>
    reads.nodes ? getNetworkIndex(state) : undefined,
  );

  // Text reads an encrypted answer only once it is decrypted, so it is read
  // again when an outcome is recorded; what it reads without plaintext is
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

  const sources = useMemo((): DynamicValueSources | null => {
    if (stage === undefined) return null;
    const variables = subjectVariables(codebook, stage);
    const intrinsics: Record<IntrinsicDynamicValue, unknown> = {
      now,
      protocolName,
      interviewLanguage,
      interviewId,
    };
    const subject = 'subject' in stage ? stage.subject : undefined;
    return withStoredAttributes({
      intrinsics,
      attributes: { ego: egoAttributes },
      conditions: stage.conditions,
      functions: stage.functions,
      codebook,
      network,
      types: subject === undefined ? {} : { [subject.entity]: subject.type },
      nodeType: subject?.entity === 'node' ? subject.type : undefined,
      connectivity,
      variablesFor: (role) => {
        if (role === 'ego') return codebook?.ego?.variables ?? {};
        if (role === 'edge') return variables.edge;
        // An edge's ends are nodes of any type: what shows them gives their
        // types (`withDynamicValueEntities`).
        if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
        return variables.node;
      },
      readStoredAttribute,
    });
  }, [
    codebook,
    stage,
    egoAttributes,
    now,
    protocolName,
    interviewLanguage,
    interviewId,
    connectivity,
    network,
    readStoredAttribute,
  ]);
  const showsValues = useMemo(
    () => stage !== undefined && showsDynamicValues(stage),
    [stage],
  );

  return (
    <StageDateContext.Provider value={now}>
      <StageShowsValuesContext.Provider value={showsValues}>
        <DynamicValueScopeContext.Provider value={sources}>
          {children}
        </DynamicValueScopeContext.Provider>
      </StageShowsValuesContext.Provider>
    </StageDateContext.Provider>
  );
}

type RoleValues<T> = Readonly<Partial<Record<DynamicValueRole, T | undefined>>>;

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

/**
 * `sources` with `entities` on screen, for text resolved outside the React
 * tree below a `DynamicValueEntity` (a dialog opened from an event). The
 * ends of an edge (`edgeFrom`, `edgeTo`) are nodes of any type, so their
 * attributes are described by the codebook's node type that `types` gives
 * each.
 */
export const withDynamicValueEntities = (
  sources: DynamicValueSources,
  {
    attributes,
    labels,
    ids,
    types,
    nodeNumbers,
    participants,
  }: DynamicValueEntities,
): DynamicValueSources => {
  const typesOnScreen = withRoles(sources.types ?? {}, types);
  const { codebook, variablesFor } = sources;
  return withStoredAttributes({
    ...sources,
    attributes: withRoles(sources.attributes, attributes),
    labelOverrides: withRoles(sources.labelOverrides ?? {}, labels),
    entityIds: withRoles(sources.entityIds ?? {}, ids),
    types: typesOnScreen,
    nodeNumbers: withRoles(sources.nodeNumbers ?? {}, nodeNumbers),
    participants: withRoles(sources.participants ?? {}, participants),
    variablesFor: (role) => {
      const known = variablesFor(role);
      if (known !== undefined || (role !== 'edgeFrom' && role !== 'edgeTo')) {
        return known;
      }
      const type = typesOnScreen[role];
      if (type === undefined || codebook?.node === undefined) return undefined;
      return readOwnProperty(codebook.node, type)?.variables;
    },
  });
};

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
          }),
    [parent, attributes, labels, ids, types, nodeNumbers, participants],
  );

  return (
    <DynamicValueScopeContext.Provider value={sources}>
      {children}
    </DynamicValueScopeContext.Provider>
  );
}
